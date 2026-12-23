#!/usr/bin/env node
/**
 * AGY Seasonal Touches — Zero-dependency CDP Injector & Daemon (Node 22+)
 * Auto-discovers Antigravity's DevToolsActivePort across Windows / macOS / Linux
 * and injects the 4-season (12-preset) Canvas 2D composer effects.
 *
 * Usage:
 *   node inject.js                         # One-shot inject
 *   node inject.js --preset=spring-sakura  # One-shot inject with specific preset
 *   node inject.js --watch                 # Foreground auto-reinject watcher
 *   node inject.js --daemon                # Detached background watcher (persists across restarts)
 *   node inject.js --status                # Show background daemon status
 *   node inject.js --port=9222             # Override CDP port
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const PID_FILE = path.join(__dirname, '.daemon.pid');
const ENGINE_PATH = path.join(__dirname, 'src', 'seasonal-engine.js');
const ADAPTER_PATH = path.join(__dirname, 'src', 'agy-adapter.js');
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
let sourceCache = null;
let tmpSeq = 0;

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

function getStateFilePath() {
  if (process.env.AGY_SEASONAL_STATE_FILE) {
    return process.env.AGY_SEASONAL_STATE_FILE;
  }
  return path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'agy-seasonal-touches', 'state.json');
}

function normalizePersistedState(raw, fallback = null) {
  if (!raw || typeof raw !== 'object') return null;
  const base = fallback || { enabled: true, mode: 'auto', presetId: 'spring-sakura', updatedAt: 0 };
  const enabled = raw.enabled !== undefined ? raw.enabled !== false : base.enabled;
  const mode = raw.mode === 'manual' ? 'manual' : raw.mode === 'auto' ? 'auto' : base.mode;
  const candidatePreset = typeof raw.presetId === 'string' ? raw.presetId : base.presetId;
  const isValidPreset = PRESET_IDS.includes(candidatePreset);
  if (mode === 'manual' && !isValidPreset) return null;
  const presetId = isValidPreset ? candidatePreset : 'spring-sakura';
  const updatedAt = Number.isFinite(raw.updatedAt) && raw.updatedAt > 0 ? raw.updatedAt : 0;
  return { enabled, mode, presetId, updatedAt };
}

function readPersistedState() {
  const fp = getStateFilePath();
  if (!fs.existsSync(fp)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
    return normalizePersistedState(raw);
  } catch {
    return null;
  }
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function writePersistedState(patch, { baseState, keepUpdatedAt = false } = {}) {
  const base = baseState !== undefined ? baseState : readPersistedState();
  const normalized = normalizePersistedState({ ...(base || {}), ...(patch || {}) }, base);
  if (!normalized) return null;
  const prevTs = Math.max(Number(base?.updatedAt) || 0, 0);
  if (keepUpdatedAt && normalized.updatedAt > 0) {
    // Keep incoming timestamp when persisting a page-originated update
  } else {
    normalized.updatedAt = Math.max(Date.now(), prevTs + 1);
  }
  const fp = getStateFilePath();
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  const tmp = `${fp}.${process.pid}.${++tmpSeq}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(normalized, null, 2), 'utf8');
    // Retry renameSync up to 3 times on Windows EPERM/EBUSY
    let lastErr = null;
    for (let attempt = 0; attempt <= 3; attempt++) {
      try {
        fs.renameSync(tmp, fp);
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        const code = err?.code;
        if ((code !== 'EPERM' && code !== 'EBUSY') || attempt === 3) {
          throw err;
        }
        sleepSync(15 * (attempt + 1));
      }
    }
    if (lastErr) throw lastErr;
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch {}
    throw err;
  }
  return normalized;
}

function isSameState(a, b) {
  if (!a || !b) return false;
  return a.enabled === b.enabled && a.mode === b.mode && a.presetId === b.presetId && a.updatedAt === b.updatedAt;
}

function isCustomLegacyState(st) {
  return Boolean(st && (st.mode === 'manual' || st.enabled === false));
}

function reconcileStates(diskState, pageStates) {
  const validPages = pageStates
    .map((item) => ({ id: item.id, state: normalizePersistedState(item.state) }))
    .filter((item) => item.state);

  if (!diskState) {
    const candidates = validPages.filter((p) => p.state.updatedAt > 0 || isCustomLegacyState(p.state));
    if (candidates.length === 0) {
      return { targetState: null, stateToPersist: null, updates: [] };
    }
    candidates.sort((a, b) => (b.state.updatedAt - a.state.updatedAt));
    const chosen = candidates[0].state;
    const targetState = {
      ...chosen,
      updatedAt: Math.max(Date.now(), chosen.updatedAt || 0),
    };
    const updates = validPages
      .filter((p) => !isSameState(p.state, targetState))
      .map((p) => ({ id: p.id, state: targetState }));
    return { targetState, stateToPersist: targetState, updates };
  }

  let newestPage = null;
  for (const p of validPages) {
    if (p.state.updatedAt > diskState.updatedAt) {
      if (!newestPage || p.state.updatedAt > newestPage.updatedAt) {
        newestPage = p.state;
      }
    }
  }

  const targetState = newestPage || diskState;
  const stateToPersist = newestPage || null;
  const updates = validPages
    .filter((p) => p.state.updatedAt < targetState.updatedAt || (p.state.updatedAt === targetState.updatedAt && !isSameState(p.state, targetState)))
    .map((p) => ({ id: p.id, state: targetState }));

  return { targetState, stateToPersist, updates };
}

function parseArgs(argv) {
  const out = { watch: false, daemon: false, status: false, interval: 4000 };
  for (const arg of argv.slice(2)) {
    if (arg.startsWith('--port=')) out.port = Number(arg.slice(7));
    else if (arg.startsWith('--preset=')) out.preset = arg.slice(9);
    else if (arg.startsWith('--interval=')) {
      const ms = Number(arg.slice(11));
      if (Number.isFinite(ms) && ms >= 1000) out.interval = ms;
    } else if (arg === '--watch' || arg === '-w') out.watch = true;
    else if (arg === '--daemon' || arg === '-d') out.daemon = true;
    else if (arg === '--status') out.status = true;
  }
  return out;
}

function isValidPort(port) {
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function resolveDevToolsPort(overridePort) {
  if (overridePort !== undefined && overridePort !== null) {
    return isValidPort(overridePort) ? overridePort : null;
  }
  const candidates = [];
  if (process.platform === 'win32' && process.env.APPDATA) {
    candidates.push(path.join(process.env.APPDATA, 'Antigravity', 'DevToolsActivePort'));
  } else if (process.platform === 'darwin') {
    candidates.push(path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'));
  } else {
    candidates.push(path.join(os.homedir(), '.config', 'Antigravity', 'DevToolsActivePort'));
  }

  for (const fp of candidates) {
    if (fs.existsSync(fp)) {
      const firstLine = fs.readFileSync(fp, 'utf8').split(/\r?\n/)[0]?.trim();
      const port = Number(firstLine);
      if (isValidPort(port)) return port;
    }
  }
  return null;
}

function isPidAlive(pid) {
  if (!Number.isFinite(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function readDaemonPid() {
  if (!fs.existsSync(PID_FILE)) return null;
  const pid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
  return Number.isFinite(pid) && pid > 0 ? pid : null;
}

function stopExistingDaemon() {
  const pid = readDaemonPid();
  let stopped = false;
  if (pid && isPidAlive(pid)) {
    try {
      process.kill(pid);
      stopped = true;
    } catch {}
  }
  try { fs.unlinkSync(PID_FILE); } catch {}
  return stopped;
}

function cdpEval(wsUrl, expression) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const id = 1;
    let settled = false;
    const finish = (fn, value, closeWs = false) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (closeWs) {
        try { ws.close(); } catch {}
      }
      fn(value);
    };
    const timer = setTimeout(() => {
      finish(reject, new Error('CDP evaluation timed out'), true);
    }, 8000);

    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({
        id,
        method: 'Runtime.evaluate',
        params: {
          expression,
          returnByValue: true,
          awaitPromise: false,
        },
      }));
    });

    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.id === id) {
          if (msg.error) finish(reject, new Error(msg.error.message || 'CDP error'), true);
          else if (msg.result?.exceptionDetails) {
            finish(reject, new Error(msg.result.exceptionDetails.text || 'Runtime exception'), true);
          } else {
            finish(resolve, msg.result?.result?.value, true);
          }
        }
      } catch (err) {
        finish(reject, err, true);
      }
    });

    ws.addEventListener('error', (err) => {
      finish(reject, new Error(err?.message || 'WebSocket connection failed'));
    });

    ws.addEventListener('close', (ev) => {
      const reason = ev?.reason ? `: ${ev.reason}` : '';
      finish(reject, new Error(`WebSocket closed before CDP response${ev?.code ? ` (code ${ev.code})` : ''}${reason}`));
    });
  });
}

function loadSourceBundle() {
  const engineStat = fs.statSync(ENGINE_PATH);
  const adapterStat = fs.statSync(ADAPTER_PATH);
  const key = `${engineStat.mtimeMs}:${engineStat.size}|${adapterStat.mtimeMs}:${adapterStat.size}`;
  if (!sourceCache || sourceCache.key !== key) {
    sourceCache = {
      key,
      engineSrc: fs.readFileSync(ENGINE_PATH, 'utf8'),
      adapterSrc: fs.readFileSync(ADAPTER_PATH, 'utf8'),
    };
  }
  return sourceCache;
}

function buildPayload(preset, initialState = null) {
  const { engineSrc, adapterSrc } = loadSourceBundle();
  let bootArg = '';
  if (preset && PRESET_IDS.includes(preset)) {
    const bootState = initialState && typeof initialState === 'object'
      ? initialState
      : { enabled: true, mode: 'manual', presetId: preset, updatedAt: Date.now() };
    bootArg = JSON.stringify(bootState);
  } else if (initialState && typeof initialState === 'object') {
    bootArg = JSON.stringify(initialState);
  }
  return `
    (function () {
      ${engineSrc}
      ${adapterSrc}
      const ctl = window.startAgySeasonalAdapter(${bootArg});
      return ctl ? ctl.getState() : null;
    })();
  `;
}

function isAllowedWebSocketUrl(wsUrl, expectedPort) {
  if (typeof wsUrl !== 'string' || !wsUrl) return false;
  try {
    const u = new URL(wsUrl);
    return (
      u.protocol === 'ws:' &&
      LOOPBACK_HOSTS.has(u.hostname) &&
      Number(u.port) === expectedPort
    );
  } catch {
    return false;
  }
}

async function listTargetPages(port) {
  if (!isValidPort(port)) throw new Error(`Invalid CDP port: ${port}`);
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const targets = await res.json();
  if (!Array.isArray(targets)) return [];
  return targets.filter(
    (t) =>
      t &&
      t.type === 'page' &&
      isAllowedWebSocketUrl(t.webSocketDebuggerUrl, port) &&
      !String(t.url || '').startsWith('devtools://') &&
      !String(t.url || '').startsWith('chrome-extension://') &&
      !String(t.url || '').startsWith('data:') &&
      !String(t.url || '').startsWith('about:')
  );
}

async function injectOnce(args, { skipIfMounted = false, quiet = false, syncExisting = false } = {}) {
  const port = resolveDevToolsPort(args.port);
  if (!port) {
    if (!quiet) {
      console.error('未找到 Antigravity 的 DevToolsActivePort。请确认 Antigravity 已开启远程调试端口（--remote-debugging-port=9222），或使用 --port=<端口> 指定。');
    }
    return { port: null, injected: 0, totalPages: 0, mountedCount: 0, unmountedCount: 0, errors: 0, pages: [] };
  }

  let pages = [];
  try {
    pages = await listTargetPages(port);
  } catch (err) {
    if (!quiet) console.error(`无法访问 CDP 端口 ${port}: ${err.message}`);
    return { port, injected: 0, totalPages: 0, mountedCount: 0, unmountedCount: 0, errors: 1, pages: [] };
  }

  if (pages.length === 0) {
    if (!quiet) console.error(`端口 ${port} 上未找到可注入的 Antigravity 页面。`);
    return { port, injected: 0, totalPages: 0, mountedCount: 0, unmountedCount: 0, errors: 0, pages: [] };
  }

  let diskState = readPersistedState();
  if (args.preset && PRESET_IDS.includes(args.preset)) {
    diskState = writePersistedState({ enabled: true, mode: 'manual', presetId: args.preset }, { baseState: diskState });
  }
  let payload = null;
  let injected = 0;
  let mountedCount = 0;
  let unmountedCount = 0;
  let errors = 0;
  const mountedStates = [];

  for (const page of pages) {
    try {
      if (skipIfMounted) {
        const curState = await cdpEval(
          page.webSocketDebuggerUrl,
          'window.__agySeasonalTouchesController ? window.__agySeasonalTouchesController.getState() : null'
        );
        if (curState) {
          mountedCount++;
          if (syncExisting) mountedStates.push({ id: page.webSocketDebuggerUrl, state: curState });
          continue;
        }
        unmountedCount++;
      }
      if (payload === null) {
        payload = buildPayload(null, diskState);
      }
      const st = await cdpEval(page.webSocketDebuggerUrl, payload);
      if (st) {
        injected++;
        mountedCount++;
        if (syncExisting) mountedStates.push({ id: page.webSocketDebuggerUrl, state: st });
        if (!quiet) {
          console.log(`[OK] 已注入 "${page.title || page.url}" -> 输入框: ${st.mountedCards}，当前变体: ${st.effectivePresetId}`);
        }
      } else {
        unmountedCount++;
      }
    } catch (err) {
      errors++;
      if (!quiet) console.warn(`[WARN] 跳过页面 "${page.title || page.url}": ${err.message}`);
    }
  }

  if (syncExisting && mountedStates.length > 0) {
    const { stateToPersist, updates } = reconcileStates(diskState, mountedStates);
    if (stateToPersist) {
      writePersistedState(stateToPersist, { baseState: diskState, keepUpdatedAt: true });
    }
    for (const upd of updates) {
      try {
        await cdpEval(
          upd.id,
          `(() => {
            const ctl = window.__agySeasonalTouchesController;
            if (ctl) ctl.setState(${JSON.stringify(upd.state)});
          })()`
        );
      } catch {}
    }
  }

  return { port, injected, totalPages: pages.length, mountedCount, unmountedCount, errors, pages };
}

function startDaemon(args) {
  stopExistingDaemon();
  const childArgs = [__filename, '--watch', `--interval=${args.interval}`];
  if (args.port) childArgs.push(`--port=${args.port}`);
  if (args.preset) childArgs.push(`--preset=${args.preset}`);

  const child = spawn(process.execPath, childArgs, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  fs.writeFileSync(PID_FILE, String(child.pid), 'utf8');
  console.log(`[OK] AGY 四季彩蛋后台守护已启动 (PID: ${child.pid})。打开或重启 Antigravity 将自动生效；运行 node remove.js 可一键停止并卸载。`);
}

async function runWatchLoop(args) {
  const quiet = !process.stdout.isTTY;
  if (!quiet) {
    console.log(`[WATCH] 正在守护 Antigravity 四季彩蛋（每 ${args.interval}ms 检测新窗口，按 Ctrl+C 停止）...`);
  }
  await injectOnce(args, { skipIfMounted: false, syncExisting: true, quiet });
  // Only apply explicit --preset on initial inject so subsequent UI changes aren't overwritten
  const watchArgs = { ...args, preset: undefined };
  let inFlight = false;
  const timer = setInterval(() => {
    if (inFlight) return;
    inFlight = true;
    injectOnce(watchArgs, { skipIfMounted: true, syncExisting: true, quiet: true })
      .catch(() => {})
      .finally(() => { inFlight = false; });
  }, args.interval);
  const onExit = () => {
    clearInterval(timer);
    process.exit(0);
  };
  process.on('SIGINT', onExit);
  process.on('SIGTERM', onExit);
}

async function main() {
  const args = parseArgs(process.argv);

  if (args.status) {
    const pid = readDaemonPid();
    if (pid && isPidAlive(pid)) {
      console.log(`[RUNNING] 后台守护运行中 (PID: ${pid})`);
    } else {
      console.log('[STOPPED] 后台守护未运行');
    }
    return;
  }

  if (args.daemon) {
    startDaemon(args);
    return;
  }

  if (args.watch) {
    await runWatchLoop(args);
    return;
  }

  const res = await injectOnce(args, { skipIfMounted: false, quiet: false });
  if (res.injected === 0) process.exit(1);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('注入失败:', err.message);
    process.exit(1);
  });
}

module.exports = {
  PID_FILE,
  PRESET_IDS,
  getStateFilePath,
  normalizePersistedState,
  readPersistedState,
  writePersistedState,
  reconcileStates,
  buildPayload,
  resolveDevToolsPort,
  stopExistingDaemon,
  listTargetPages,
  cdpEval,
  injectOnce,
};
