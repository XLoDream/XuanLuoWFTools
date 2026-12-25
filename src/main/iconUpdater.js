const fs = require('fs');
const path = require('path');

const ICON_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

// 图标已随应用打包进 app.asar，运行时不再联网下载或写入
function getBuiltinIconDir() {
  return path.join(__dirname, '..', '..', 'assets', 'item-icons');
}

function getUserIconDir() {
  return getBuiltinIconDir();
}

function isValidName(name) {
  return typeof name === 'string' && /^[A-Za-z0-9_.-]+$/.test(name) && !name.includes('..');
}

function stemOf(name) {
  return name.replace(/\.[a-z0-9]+$/i, '');
}

function findIconInDir(dir, name) {
  const stem = stemOf(name);
  const candidates = [...new Set([`${stem}.webp`, name, `${stem}.png`, `${stem}.jpg`, `${stem}.jpeg`])];
  for (const file of candidates) {
    const ext = path.extname(file).toLowerCase();
    if (!ICON_MIME[ext]) continue;
    const full = path.join(dir, file);
    try {
      if (fs.existsSync(full)) return full;
    } catch {
      // ignore
    }
  }
  return null;
}

function localIconFile(name) {
  if (!isValidName(name)) return null;
  return findIconInDir(getBuiltinIconDir(), name);
}

function userIconFile(name) {
  return localIconFile(name);
}

function dataUrlOf(file) {
  const ext = path.extname(file).toLowerCase();
  if (!ICON_MIME[ext]) return '';
  try {
    return `data:${ICON_MIME[ext]};base64,${fs.readFileSync(file).toString('base64')}`;
  } catch {
    return '';
  }
}

function setIconReadyListener() {}

function enqueueIcon() {
  return false;
}

function syncMissingIcons(names) {
  const total = new Set((names || []).filter(isValidName)).size;
  return { total, queued: 0 };
}

function iconStatus() {
  return {
    builtinDir: getBuiltinIconDir(),
    userDir: getUserIconDir(),
    builtinWritable: false,
    pending: 0,
    failed: 0,
    running: false,
    disabled: true,
  };
}

module.exports = {
  getBuiltinIconDir,
  getUserIconDir,
  isValidName,
  localIconFile,
  userIconFile,
  dataUrlOf,
  setIconReadyListener,
  enqueueIcon,
  syncMissingIcons,
  iconStatus,
};
