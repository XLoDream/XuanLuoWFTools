const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');

const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4));

function waitSync(ms) {
  Atomics.wait(SLEEP_BUFFER, 0, 0, ms);
}

// 更新或静默安装刚替换文件时，个别模块可能暂时还没写完；先短暂重试再启动
function requireAppModule(request, attempts = 40, waitMs = 250) {
  let lastError = null;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return require(request);
    } catch (err) {
      const notFound = err?.code === 'MODULE_NOT_FOUND'
        && String(err?.message || '').includes(`'${request}'`);
      if (!notFound) throw err;
      lastError = err;
      if (i < attempts - 1) waitSync(waitMs);
    }
  }
  throw lastError;
}

function loadMainModules() {
  return {
    constants: requireAppModule('./src/main/constants'),
    ipc: requireAppModule('./src/main/ipc'),
    updater: requireAppModule('./src/main/updater'),
    launcher: requireAppModule('./src/main/launcher'),
    inventory: requireAppModule('./src/main/inventory'),
  };
}

function start() {
  let mods;
  try {
    mods = loadMainModules();
  } catch (err) {
    dialog.showErrorBox(
      'XuanLuo WF Tools 启动失败',
      `应用文件不完整或正在被更新/安全软件占用。\n请彻底退出应用后重新启动，或重新运行安装包进行覆盖安装。\n\n错误信息：${err?.message || err}`,
    );
    app.quit();
    return;
  }

  const { APP_DIR_NAME } = mods.constants;
  const { registerIpc } = mods.ipc;
  const { registerUpdateIpc } = mods.updater;
  const { launch, isLaunching } = mods.launcher;
  const { scheduleCatalogCheck } = mods.inventory;

  // 应用数据根目录：%APPDATA%\XuanLuo WF Tools\userdata
  app.setPath('userData', path.join(app.getPath('appData'), APP_DIR_NAME));

  app.whenReady().then(() => {
    registerIpc();
    registerUpdateIpc();
    launch();
    scheduleCatalogCheck();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) launch();
    });
  });

  app.on('window-all-closed', () => {
    if (isLaunching()) return;
    if (process.platform !== 'darwin') app.quit();
  });
}

start();
