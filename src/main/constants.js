const fs = require('fs');
const path = require('path');
const { app } = require('electron');

// 应用数据根目录：%APPDATA%\XuanLuo WF Tools\userdata
const APP_DIR_NAME = 'XuanLuo WF Tools';
const WORLD_STATE_URL = 'https://api.warframe.com/cdn/worldState.php';
const ROOT_DIR = path.join(__dirname, '..', '..');

function getDataDir() {
  return path.join(app.getPath('userData'), 'userdata');
}

// 把 app.asar 内路径直接映射到 app.asar.unpacked 中对应的真实路径（不要求文件已存在）
function toUnpackedTarget(target) {
  if (typeof target !== 'string') return target;
  return target.replace(/([\\/])app\.asar(?=[\\/])/i, '$1app.asar.unpacked');
}

// asarUnpack 解包后的文件在 app.asar.unpacked 中，动态 import 或需要写入时使用真实路径
function toUnpackedPath(target) {
  if (typeof target !== 'string') return target;
  const unpacked = toUnpackedTarget(target);
  if (unpacked !== target && fs.existsSync(unpacked)) return unpacked;
  return target;
}

module.exports = { APP_DIR_NAME, WORLD_STATE_URL, ROOT_DIR, getDataDir, toUnpackedPath, toUnpackedTarget };
