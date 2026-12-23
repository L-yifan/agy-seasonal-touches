#!/usr/bin/env node
/**
 * AGY Seasonal Touches — Clean Uninstaller & Daemon Stopper (Node 22+)
 * Stops the background watcher daemon (if running), cleanly destroys all injected
 * seasonal canvases, styles, listeners, and restores official winter snow visibility.
 */
'use strict';

const {
  resolveDevToolsPort,
  listTargetPages,
  cdpEval,
  stopExistingDaemon,
} = require('./inject.js');

async function main() {
  const daemonStopped = stopExistingDaemon();
  if (daemonStopped) {
    console.log('[OK] 已停止后台守护进程。');
  }

  const portArg = process.argv.slice(2).find((a) => a.startsWith('--port='));
  const port = resolveDevToolsPort(portArg ? Number(portArg.slice(7)) : null);
  if (!port) {
    console.log(daemonStopped ? '卸载完成。' : '未找到运行中的 Antigravity CDP 端口。');
    return;
  }

  let pages = [];
  try {
    pages = await listTargetPages(port);
  } catch {
    console.log(daemonStopped ? '后台守护已停止（Antigravity 当前未运行）。' : '无法连接到 Antigravity CDP 端口。');
    return;
  }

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
