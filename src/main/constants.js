const path = require('path');
const { app } = require('electron');

// 应用数据根目录：%APPDATA%\XuanLuo WF Tools\userdata
const APP_DIR_NAME = 'XuanLuo WF Tools';
const WORLD_STATE_URL = 'https://api.warframe.com/cdn/worldState.php';
const ROOT_DIR = path.join(__dirname, '..', '..');

function getDataDir() {
  return path.join(app.getPath('userData'), 'userdata');
}

module.exports = { APP_DIR_NAME, WORLD_STATE_URL, ROOT_DIR, getDataDir };
