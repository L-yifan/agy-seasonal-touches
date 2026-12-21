#!/usr/bin/env node
/**
 * AGY Seasonal Touches — Clean Uninstaller & Daemon Stopper (Node 22+)
 * Stops the background watcher daemon (if running), cleanly destroys all injected
 * seasonal canvases, styles, listeners, and restores official winter snow visibility.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const PID_FILE = path.join(__dirname, '.daemon.pid');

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
      const port = Number(fs.readFileSync(fp, 'utf8').split(/\r?\n/)[0]?.trim());
      if (Number.isFinite(port) && port > 0) return port;
    }
  }
  return null;
}

function stopDaemon() {
  if (!fs.existsSync(PID_FILE)) return false;
  const pid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
  let stopped = false;
  if (Number.isFinite(pid) && pid > 0) {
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
    const timer = setTimeout(() => {
      try { ws.close(); } catch {}
      reject(new Error('CDP evaluation timed out'));
    }, 6000);

    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({
        id,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true },
      }));
    });
    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.id === id) {
          clearTimeout(timer);
          ws.close();
          resolve(msg.result?.result?.value);
        }
      } catch (err) {
        clearTimeout(timer);
        ws.close();
        reject(err);
      }
    });
    ws.addEventListener('error', (err) => {
      clearTimeout(timer);
      reject(new Error(err?.message || 'WebSocket error'));
    });
  });
}

async function main() {
  const daemonStopped = stopDaemon();
  if (daemonStopped) {
    console.log('[OK] 已停止后台守护进程。');
  }

  const portArg = process.argv.slice(2).find((a) => a.startsWith('--port='));
  const port = resolveDevToolsPort(portArg ? Number(portArg.slice(7)) : null);
  if (!port) {
    console.log(daemonStopped ? '卸载完成。' : '未找到运行中的 Antigravity CDP 端口。');
    return;
  }

  let targets = [];
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`);
    targets = await res.json();
  } catch {
    console.log(daemonStopped ? '后台守护已停止（Antigravity 当前未运行）。' : '无法连接到 Antigravity CDP 端口。');
    return;
  }

  const pages = targets.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);

  const script = `
    (function () {
      if (window.__agySeasonalTouchesController?.destroy) {
        window.__agySeasonalTouchesController.destroy();
        return true;
      }
      return false;
    })();
  `;

  let removed = 0;
  for (const page of pages) {
    try {
      const ok = await cdpEval(page.webSocketDebuggerUrl, script);
      if (ok) {
        removed++;
        console.log(`[OK] 已从页面卸载: "${page.title || page.url}"`);
      }
    } catch {}
  }
  console.log(removed > 0 ? `卸载完成，共清理 ${removed} 个页面。` : '当前没有运行中的四季彩蛋页面实例。');
}

main().catch((err) => {
  console.error('卸载失败:', err.message);
  process.exit(1);
});
