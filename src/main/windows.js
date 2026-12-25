const path = require('path');
const { BrowserWindow } = require('electron');
const { ROOT_DIR, toUnpackedTarget } = require('./constants');

const PRELOAD_PATH = path.join(ROOT_DIR, 'preload.js');
const ICON_PATH = toUnpackedTarget(path.join(ROOT_DIR, 'icon', 'app.ico'));

const BASE_WEB_PREFERENCES = {
  preload: PRELOAD_PATH,
  contextIsolation: true,
  nodeIntegration: false,
};

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1750,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    icon: ICON_PATH,
    backgroundColor: '#0c0e13',
    webPreferences: { ...BASE_WEB_PREFERENCES, webviewTag: true },
  });

  win.loadFile(path.join(ROOT_DIR, 'index.html'));
  return win;
}

function createErrorWindow(message) {
  const win = new BrowserWindow({
    width: 720,
    height: 440,
    resizable: false,
    frame: false,
    icon: ICON_PATH,
    backgroundColor: '#0c0e13',
    webPreferences: BASE_WEB_PREFERENCES,
  });

  win.loadFile(path.join(ROOT_DIR, 'error.html'), { query: { msg: message } });
}

module.exports = { createMainWindow, createErrorWindow };
