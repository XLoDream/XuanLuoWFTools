const { app, BrowserWindow } = require('electron');
const path = require('path');
const { APP_DIR_NAME } = require('./src/main/constants');
const { registerIpc } = require('./src/main/ipc');
const { registerUpdateIpc } = require('./src/main/updater');
const { launch, isLaunching } = require('./src/main/launcher');
const { scheduleCatalogCheck } = require('./src/main/inventory');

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
