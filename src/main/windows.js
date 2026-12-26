const fs = require('fs');
const path = require('path');
const { BrowserWindow, screen } = require('electron');
const { ROOT_DIR, toUnpackedTarget, getDataDir } = require('./constants');

const PRELOAD_PATH = path.join(ROOT_DIR, 'preload.js');
const ICON_PATH = toUnpackedTarget(path.join(ROOT_DIR, 'icon', 'app.ico'));

const BASE_WEB_PREFERENCES = {
  preload: PRELOAD_PATH,
  contextIsolation: true,
  nodeIntegration: false,
};

function windowStatePath() {
  return path.join(getDataDir(), 'window-state.json');
}

function readWindowState() {
  try {
    return JSON.parse(fs.readFileSync(windowStatePath(), 'utf8')) || {};
  } catch {
    return {};
  }
}

function writeWindowState(state) {
  try {
    fs.mkdirSync(getDataDir(), { recursive: true });
    fs.writeFileSync(windowStatePath(), JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // 忽略写入异常
  }
}

function normalizeWindowState(saved) {
  const width = Math.max(960, Math.min(3840, Math.round(Number(saved?.width) || 1750)));
  const height = Math.max(640, Math.min(2160, Math.round(Number(saved?.height) || 920)));
  let x;
  let y;
  if (Number.isFinite(Number(saved?.x)) && Number.isFinite(Number(saved?.y))) {
    const sx = Math.round(Number(saved.x));
    const sy = Math.round(Number(saved.y));
    const visible = screen.getAllDisplays().some((display) => {
      const area = display.workArea;
      return sx + width > area.x + 40
        && sx + 40 < area.x + area.width
        && sy + height > area.y + 40
        && sy + 20 < area.y + area.height;
    });
    if (visible) {
      x = sx;
      y = sy;
    }
  }
  return { x, y, width, height, maximized: Boolean(saved?.maximized) };
}

function attachWindowStatePersistence(win) {
  let timer = null;
  const save = () => {
    if (win.isDestroyed() || win.isMinimized()) return;
    const maximized = win.isMaximized();
    const bounds = maximized || win.isFullScreen() ? win.getNormalBounds() : win.getBounds();
    writeWindowState({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      maximized,
    });
  };
  const scheduleSave = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(save, 400);
  };
  win.on('resize', scheduleSave);
  win.on('move', scheduleSave);
  win.on('maximize', scheduleSave);
  win.on('unmaximize', scheduleSave);
  win.on('close', () => {
    if (timer) clearTimeout(timer);
    save();
  });

  const sendMaxState = () => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send('win:max-change', win.isMaximized());
    }
  };
  win.on('maximize', sendMaxState);
  win.on('unmaximize', sendMaxState);
}

function createMainWindow() {
  const state = normalizeWindowState(readWindowState());
  const win = new BrowserWindow({
    width: state.width,
    height: state.height,
    ...(state.x !== undefined && state.y !== undefined ? { x: state.x, y: state.y } : {}),
    minWidth: 960,
    minHeight: 640,
    frame: false,
    icon: ICON_PATH,
    backgroundColor: '#0c0e13',
    webPreferences: { ...BASE_WEB_PREFERENCES, webviewTag: true },
  });

  attachWindowStatePersistence(win);
  win.once('ready-to-show', () => {
    if (!win.isDestroyed() && state.maximized) win.maximize();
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
