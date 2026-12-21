#!/usr/bin/env node
/**
 * AGY Seasonal Touches — Zero-dependency MCP Server & Auto-Watcher (Node 22+)
 * Managed natively by Antigravity when the plugin is enabled:
 * - Auto-injects and silently watches Antigravity windows with zero manual commands.
 * - Exposes MCP tools (set_seasonal_preset, get_seasonal_status, remove_seasonal_touches).
 * - Exits cleanly when Antigravity closes or the plugin is disabled.
 */
'use strict';

const readline = require('readline');
const {
  resolveDevToolsPort,
  listTargetPages,
  cdpEval,
  injectOnce,
} = require('./inject.js');

const PRESET_IDS = [
  'spring-sakura',
  'spring-rain',
  'spring-dandelion',
  'summer-meteor',
  'summer-tide',
  'summer-firefly',
  'autumn-maple',
  'autumn-ginkgo',
  'autumn-lantern',
  'winter-snow',
  'winter-fireworks',
  'winter-lights',
];

let watchPaused = false;
let watchTimer = null;

async function tickWatch() {
  if (watchPaused) return;
  try {
    await injectOnce({}, { skipIfMounted: true, quiet: true });
  } catch {
    // Silent background retry
  }
}

function startAutoWatch() {
  if (watchTimer) return;
  // Initial injection shortly after startup, then light 5s poll for new/reloaded windows
  setTimeout(() => { tickWatch(); }, 400);
  watchTimer = setInterval(() => { tickWatch(); }, 5000);
  if (watchTimer.unref) watchTimer.unref();
}

async function getSeasonalStatus() {
  const port = resolveDevToolsPort();
  if (!port) {
    return {
      ok: false,
      port: null,
      watchPaused,
      message: 'DevToolsActivePort not found. Antigravity may not be running with a remote debugging port.',
    };
  }
  let pages = [];
  try {
    pages = await listTargetPages(port);
  } catch (err) {
    return { ok: false, port, watchPaused, message: `Cannot reach CDP port ${port}: ${err.message}` };
  }
  const windows = [];
  for (const page of pages) {
    try {
      const st = await cdpEval(
        page.webSocketDebuggerUrl,
        'window.__agySeasonalTouchesController ? window.__agySeasonalTouchesController.getState() : null'
      );
      windows.push({
        title: page.title || page.url,
        mounted: Boolean(st),
        state: st,
      });
    } catch {
      windows.push({ title: page.title || page.url, mounted: false, state: null });
    }
  }
  return { ok: true, port, watchPaused, windows };
}

async function setSeasonalPreset(preset) {
  watchPaused = false;
  const port = resolveDevToolsPort();
  if (!port) {
    return { ok: false, message: 'DevToolsActivePort not found.' };
  }
  // Ensure mounted first
  await injectOnce({}, { skipIfMounted: true, quiet: true });
  const pages = await listTargetPages(port);
  let statePatch;
  if (preset === 'auto') {
    statePatch = { enabled: true, mode: 'auto' };
  } else if (preset === 'off') {
    statePatch = { enabled: false };
  } else if (PRESET_IDS.includes(preset)) {
    statePatch = { enabled: true, mode: 'manual', presetId: preset };
  } else {
    return { ok: false, message: `Unknown preset: ${preset}. Valid: ${PRESET_IDS.join(', ')}, auto, off.` };
  }
  const expr = `(() => {
    const ctl = window.__agySeasonalTouchesController;
    if (!ctl) return null;
    ctl.setState(${JSON.stringify(statePatch)});
    return ctl.getState();
  })()`;
  const results = [];
  for (const page of pages) {
    try {
      const st = await cdpEval(page.webSocketDebuggerUrl, expr);
      if (st) results.push({ title: page.title || page.url, state: st });
    } catch {}
  }
  return { ok: results.length > 0, updatedWindows: results.length, results };
}

async function removeSeasonalTouches() {
  watchPaused = true;
  const port = resolveDevToolsPort();
  if (!port) {
    return { ok: true, removedWindows: 0, message: 'Auto-watcher paused; no CDP port found.' };
  }
  let pages = [];
  try {
    pages = await listTargetPages(port);
  } catch {
    return { ok: true, removedWindows: 0, message: 'Auto-watcher paused; CDP port unreachable.' };
  }
  let removed = 0;
  for (const page of pages) {
    try {
      const ok = await cdpEval(
        page.webSocketDebuggerUrl,
        `(() => {
          if (window.__agySeasonalTouchesController?.destroy) {
            window.__agySeasonalTouchesController.destroy();
            return true;
          }
          return false;
        })()`
      );
      if (ok) removed++;
    } catch {}
  }
  return { ok: true, removedWindows: removed, watchPaused: true };
}

const TOOLS = [
  {
    name: 'set_seasonal_preset',
    description: 'Enable or switch the Antigravity composer seasonal effect preset (12 presets, "auto" by month, or "off").',
    inputSchema: {
      type: 'object',
      properties: {
        preset: {
          type: 'string',
          enum: [...PRESET_IDS, 'auto', 'off'],
          description: 'Preset ID, "auto" for automatic monthly season, or "off" to hide effects.',
        },
      },
      required: ['preset'],
    },
  },
  {
    name: 'get_seasonal_status',
    description: 'Check AGY Seasonal Touches mount status, active preset, and auto-watcher state.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'remove_seasonal_touches',
    description: 'Pause the auto-watcher and cleanly remove AGY Seasonal Touches from all Antigravity windows, restoring official winter snow.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
];

function writeMessage(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

async function handleRequest(req) {
  const { id, method, params } = req;

  if (method === 'initialize') {
    const protocolVersion = params?.protocolVersion || '2024-11-05';
    return writeMessage({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: 'agy-seasonal-touches', version: '1.0.0' },
      },
    });
  }

  if (method === 'notifications/initialized') {
    return;
  }

  if (method === 'ping') {
    return writeMessage({ jsonrpc: '2.0', id, result: {} });
  }

  if (method === 'tools/list') {
    return writeMessage({
      jsonrpc: '2.0',
      id,
      result: { tools: TOOLS },
    });
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const args = params?.arguments || {};
    try {
      let data;
      if (toolName === 'set_seasonal_preset') {
        data = await setSeasonalPreset(args.preset);
      } else if (toolName === 'get_seasonal_status') {
        data = await getSeasonalStatus();
      } else if (toolName === 'remove_seasonal_touches') {
        data = await removeSeasonalTouches();
      } else {
        return writeMessage({
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` },
        });
      }
      return writeMessage({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
          isError: data?.ok === false,
        },
      });
    } catch (err) {
      return writeMessage({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify({ ok: false, error: err.message }) }],
          isError: true,
        },
      });
    }
  }

  if (id !== undefined && id !== null) {
    writeMessage({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  }
}

startAutoWatch();

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const msg = JSON.parse(trimmed);
    handleRequest(msg).catch(() => {});
  } catch {
    // Ignore malformed lines
  }
});

const shutdown = () => {
  if (watchTimer) clearInterval(watchTimer);
  process.exit(0);
};
process.stdin.on('end', shutdown);
process.stdin.on('close', shutdown);
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
