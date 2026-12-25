const fs = require('fs');
const path = require('path');
const { getDataDir } = require('./constants');

// WFCD 图标源（与内置 assets/item-icons 同源）
const RAW_BASE = 'https://raw.githubusercontent.com/WFCD/warframe-items/master/data/img/';
const MIRRORS = [
  'https://ghfast.top/',
  'https://cdn.gh-proxy.com/',
  'https://gh.ddlc.top/',
  'https://gh-proxy.com/',
  'https://ghproxy.felicity.land/',
  'https://gh.llkk.cc/',
];
const ICON_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const FAIL_TTL = 24 * 60 * 60 * 1000;
const REQUEST_GAP = 280;

const failedIcons = new Map();
const queuedIcons = new Set();
const queue = [];
let running = false;
let lastRequestAt = 0;
let readyListener = null;

function setIconReadyListener(fn) {
  readyListener = fn;
}

function getBuiltinIconDir() {
  return path.join(__dirname, '..', '..', 'assets', 'item-icons');
}

function isBuiltinWritable() {
  try {
    fs.accessSync(getBuiltinIconDir(), fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

// 直接增量写回应用目录的 assets/item-icons；安装目录只读时回退到 userdata/icons
function getUserIconDir() {
  return isBuiltinWritable() ? getBuiltinIconDir() : path.join(getDataDir(), 'icons');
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
  return findIconInDir(getBuiltinIconDir(), name) || findIconInDir(getUserIconDir(), name);
}

function userIconFile(name) {
  return isValidName(name) ? findIconInDir(getUserIconDir(), name) : null;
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

function isImageBuffer(buf) {
  if (!buf || buf.length < 12) return false;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return true;
  return false;
}

function sourceUrls(name) {
  const ext = path.extname(name).toLowerCase();
  const fileNames = ICON_MIME[ext] ? [name] : [`${name}.png`, `${name}.jpg`, `${name}.jpeg`, `${name}.webp`];
  const urls = [];
  for (const file of fileNames) {
    const direct = `${RAW_BASE}${file}`;
    urls.push(...MIRRORS.map((m) => `${m}${direct}`), direct);
  }
  return urls;
}

async function downloadIcon(name) {
  for (const url of sourceUrls(name)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (!isImageBuffer(buf)) continue;
      const sourceExt = path.extname(new URL(url).pathname).toLowerCase();
      const saveExt = ICON_MIME[sourceExt] ? sourceExt : '.png';
      const saveName = `${stemOf(name)}${saveExt}`;
      const dir = getUserIconDir();
      fs.mkdirSync(dir, { recursive: true });
      const target = path.join(dir, saveName);
      const tmp = `${target}.tmp`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, target);
      return `data:${ICON_MIME[saveExt]};base64,${buf.toString('base64')}`;
    } catch {
      // try next source
    }
  }
  return '';
}

async function runQueue() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const { name, force, onReady } = queue.shift();
      queuedIcons.delete(name);
      if (!force && localIconFile(name)) continue;
      const wait = REQUEST_GAP - (Date.now() - lastRequestAt);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastRequestAt = Date.now();
      const url = await downloadIcon(name);
      if (url) {
        failedIcons.delete(name);
        if (readyListener) readyListener(name, url);
        if (onReady) onReady(name, url);
      } else {
        failedIcons.set(name, Date.now());
      }
    }
  } finally {
    running = false;
  }
}

function enqueueIcon(name, { force = false, onReady = null } = {}) {
  if (!isValidName(name)) return false;
  const failAt = failedIcons.get(name);
  if (!force && failAt && Date.now() - failAt < FAIL_TTL) return false;
  if (queuedIcons.has(name)) return false;
  queuedIcons.add(name);
  queue.push({ name, force, onReady });
  setImmediate(runQueue);
  return true;
}

function syncMissingIcons(names, { force = false, onReady = null } = {}) {
  const unique = [...new Set((names || []).filter(isValidName))];
  const overwriteExisting = force && !isBuiltinWritable();
  let queued = 0;
  for (const name of unique) {
    const needDownload = overwriteExisting
      ? Boolean(userIconFile(name)) || !localIconFile(name)
      : !localIconFile(name);
    if (!needDownload) continue;
    if (enqueueIcon(name, { force: overwriteExisting, onReady })) queued += 1;
  }
  return { total: unique.length, queued };
}

function iconStatus() {
  return {
    builtinDir: getBuiltinIconDir(),
    userDir: getUserIconDir(),
    builtinWritable: isBuiltinWritable(),
    pending: queuedIcons.size,
    failed: failedIcons.size,
    running,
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
