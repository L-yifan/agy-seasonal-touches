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

function resolveDevToolsPort(overridePort) {
  if (Number.isFinite(overridePort) && overridePort > 0) return overridePort;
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
      if (Number.isFinite(port) && port > 0) return port;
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
  if (pid && isPidAlive(pid)) {
    try { process.kill(pid); } catch {}
  }
  try { fs.unlinkSync(PID_FILE); } catch {}
}

function cdpEval(wsUrl, expression) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const id = 1;
    const timer = setTimeout(() => {
      try { ws.close(); } catch {}
      reject(new Error('CDP evaluation timed out'));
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
          clearTimeout(timer);
          ws.close();
          if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
          else if (msg.result?.exceptionDetails) {
            reject(new Error(msg.result.exceptionDetails.text || 'Runtime exception'));
          } else {
            resolve(msg.result?.result?.value);
          }
        }
      } catch (err) {
        clearTimeout(timer);
        ws.close();
        reject(err);
      }
    });

    ws.addEventListener('error', (err) => {
      clearTimeout(timer);
      reject(new Error(err?.message || 'WebSocket connection failed'));
    });
  });
}

function buildPayload(preset) {
  const engineSrc = fs.readFileSync(path.join(__dirname, 'src', 'seasonal-engine.js'), 'utf8');
  const adapterSrc = fs.readFileSync(path.join(__dirname, 'src', 'agy-adapter.js'), 'utf8');
  const presetBoot = preset
    ? `ctl && ctl.setState({ enabled: true, mode: 'manual', presetId: ${JSON.stringify(preset)} });`
    : '';
  return `
    (function () {
      ${engineSrc}
      ${adapterSrc}
      const ctl = window.startAgySeasonalAdapter();
      ${presetBoot}
      return ctl ? ctl.getState() : null;
    })();
  `;
}

async function listTargetPages(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const targets = await res.json();
  return targets.filter(
    (t) =>
      t.type === 'page' &&
      t.webSocketDebuggerUrl &&
      !String(t.url || '').startsWith('devtools://') &&
      !String(t.url || '').startsWith('chrome-extension://') &&
      !String(t.url || '').startsWith('data:') &&
      !String(t.url || '').startsWith('about:')
  );
}

async function injectOnce(args, { skipIfMounted = false, quiet = false } = {}) {
  const port = resolveDevToolsPort(args.port);
  if (!port) {
    if (!quiet) {
      console.error('未找到 Antigravity 的 DevToolsActivePort。请确认 Antigravity 已开启远程调试端口（--remote-debugging-port=9222），或使用 --port=<端口> 指定。');
    }
    return { port: null, injected: 0 };
  }

  let pages = [];
  try {
    pages = await listTargetPages(port);
  } catch (err) {
    if (!quiet) console.error(`无法访问 CDP 端口 ${port}: ${err.message}`);
    return { port, injected: 0 };
  }

  if (pages.length === 0) {
    if (!quiet) console.error(`端口 ${port} 上未找到可注入的 Antigravity 页面。`);
    return { port, injected: 0 };
  }

  const payload = buildPayload(args.preset);
  let injected = 0;

  for (const page of pages) {
    try {
      if (skipIfMounted) {
        const alive = await cdpEval(page.webSocketDebuggerUrl, 'Boolean(window.__agySeasonalTouchesController)');
        if (alive) continue;
      }
      const st = await cdpEval(page.webSocketDebuggerUrl, payload);
      if (st) {
        injected++;
        if (!quiet) {
          console.log(`[OK] 已注入 "${page.title || page.url}" -> 输入框: ${st.mountedCards}，当前变体: ${st.effectivePresetId}`);
        }
      }
    } catch (err) {
      if (!quiet) console.warn(`[WARN] 跳过页面 "${page.title || page.url}": ${err.message}`);
    }
  }
  return { port, injected };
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
  await injectOnce(args, { skipIfMounted: false, quiet });
  const timer = setInterval(() => {
    injectOnce(args, { skipIfMounted: true, quiet: true }).catch(() => {});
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
  resolveDevToolsPort,
  listTargetPages,
  cdpEval,
  injectOnce,
};
