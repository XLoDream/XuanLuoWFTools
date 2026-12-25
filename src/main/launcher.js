const fs = require('fs');
const { getDataDir } = require('./constants');
const { syncWorldState } = require('./worldState');
const { createMainWindow, createErrorWindow } = require('./windows');
const { setupAutoUpdate } = require('./updater');

// 启动流程：世界状态同步完成后再打开主页面，失败则显示错误页
let launching = false;

async function launch() {
  if (launching) return;
  launching = true;
  fs.mkdirSync(getDataDir(), { recursive: true });

  try {
    await syncWorldState();
    const win = createMainWindow();
    setupAutoUpdate(win);
  } catch (err) {
    console.error('[worldState] 同步失败：', err);
    createErrorWindow(err?.message || String(err));
  } finally {
    launching = false;
  }
}

function isLaunching() {
  return launching;
}

module.exports = { launch, isLaunching };
