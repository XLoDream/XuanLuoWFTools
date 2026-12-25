const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getDataDir } = require('./constants');

// WFCD 上游数据，走 GitHub 镜像代理（与图标、软件更新同源镜像）
const RAW_BASE = 'https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/';
const MIRRORS = [
  'https://ghfast.top/',
  'https://cdn.gh-proxy.com/',
  'https://gh.ddlc.top/',
  'https://gh-proxy.com/',
  'https://ghproxy.felicity.land/',
  'https://gh.llkk.cc/',
];
const FETCH_TIMEOUT = 15000;
const CONCURRENCY = 3;
const VERSION_FILE = 'i18n/zh.json';

let checking = false;
let checkedThisRun = false;
const updatedListeners = new Set();

function builtinJsonDir() {
  return path.join(path.dirname(require.resolve('@wfcd/items')), 'data', 'json');
}

function fallbackJsonDir() {
  return path.join(getDataDir(), 'wfcd-catalog');
}

function isWritableDir(dir) {
  try {
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

// 直接增量更新到应用目录的对应文件夹；安装目录只读时回退到 userdata
function getCatalogDir() {
  const appDir = builtinJsonDir();
  if (isWritableDir(appDir)) return appDir;
  return fallbackJsonDir();
}

function isAppDirWritable() {
  return isWritableDir(builtinJsonDir());
}

function getMetaPath() {
  return path.join(getDataDir(), 'catalog-meta.json');
}

function readMeta() {
  try {
    const meta = JSON.parse(fs.readFileSync(getMetaPath(), 'utf8'));
    return meta && typeof meta === 'object' ? meta : null;
  } catch {
    return null;
  }
}

function writeMeta(meta) {
  fs.mkdirSync(getDataDir(), { recursive: true });
  fs.writeFileSync(getMetaPath(), JSON.stringify(meta, null, 2), 'utf8');
}

function catalogFileList() {
  const files = fs.readdirSync(builtinJsonDir())
    .filter((name) => name.endsWith('.json') && name !== 'All.json' && name !== 'meta.json')
    .sort();
  return [VERSION_FILE, ...files.filter((f) => f !== VERSION_FILE)];
}

function onUpdated(fn) {
  if (typeof fn === 'function') updatedListeners.add(fn);
  return () => updatedListeners.delete(fn);
}

function urlsFor(rel) {
  const direct = `${RAW_BASE}${rel}`;
  return [...MIRRORS.map((m) => `${m}${direct}`), direct];
}

async function fetchJson(rel, validate) {
  for (const url of urlsFor(rel)) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json, text/plain, */*',
          'User-Agent': 'XuanLuoWFTools/1.0.0',
          'Cache-Control': 'no-cache',
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
      });
      if (!res.ok) continue;
      const text = await res.text();
      const parsed = JSON.parse(text);
      if (validate && !validate(parsed)) continue;
      return { parsed, text };
    } catch {
      // try next mirror
    }
  }
  return null;
}

function validateCatalogFile(rel, parsed) {
  if (rel === VERSION_FILE) {
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Object.keys(parsed).length > 1000;
  }
  if (rel === 'Components.json') {
    return Array.isArray(parsed) && parsed.length > 100;
  }
  return Array.isArray(parsed);
}

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function localVersionSha(dir) {
  try {
    return sha256(fs.readFileSync(path.join(dir, VERSION_FILE), 'utf8')).slice(0, 16);
  } catch {
    return '';
  }
}

// 只覆盖内容确实变化的 JSON 文件，原子写入，不动其它文件
function writeIncremental(dir, results, prevFiles) {
  fs.mkdirSync(dir, { recursive: true });
  const fileHashes = { ...(prevFiles || {}) };
  let changed = 0;
  for (const [rel, got] of results) {
    const hash = sha256(got.text);
    if (fileHashes[rel] === hash) continue;
    const target = path.join(dir, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, got.text, 'utf8');
    try {
      fs.renameSync(tmp, target);
    } catch (err) {
      try { fs.unlinkSync(tmp); } catch { /* ignore */ }
      throw err;
    }
    fileHashes[rel] = hash;
    changed += 1;
  }
  return { changed, fileHashes };
}

function catalogStatus() {
  const meta = readMeta();
  const targetDir = getCatalogDir();
  const active = (!meta || localVersionSha(targetDir) !== meta.sha)
    ? 'builtin'
    : (isAppDirWritable() ? 'app' : 'fallback');
  return {
    active,
    targetDir,
    sha: meta?.sha || '',
    checkedAt: meta?.checkedAt || 0,
    updatedAt: meta?.updatedAt || 0,
    files: meta?.files || 0,
    checking,
    checkedThisRun,
  };
}

async function checkCatalogUpdate({ force = false, onProgress = null } = {}) {
  if (checking) return { ok: false, checking: true, updated: false };
  const now = Date.now();
  const meta = readMeta();
  if (!force && checkedThisRun) {
    return { ok: true, updated: false, skipped: true, status: catalogStatus() };
  }
  checking = true;
  checkedThisRun = true;
  try {
    // 先用中文名表做版本指纹，内容未变则跳过其余文件下载
    const probe = await fetchJson(VERSION_FILE, (data) => validateCatalogFile(VERSION_FILE, data));
    if (!probe) throw new Error('镜像均不可用，无法获取中文名表');
    const sha = sha256(probe.text).slice(0, 16);
    const targetDir = getCatalogDir();
    // 同时校验目标目录里的实际版本文件，避免残留 meta 导致本地旧文件被误判为已同步
    if (!force && meta?.sha === sha && localVersionSha(targetDir) === sha) {
      writeMeta({ ...meta, checkedAt: now });
      return { ok: true, updated: false, status: catalogStatus() };
    }

    fs.mkdirSync(targetDir, { recursive: true });
    if (!isWritableDir(targetDir)) throw new Error(`更新目录不可写：${targetDir}`);

    const files = catalogFileList();
    const results = new Map([[VERSION_FILE, probe]]);
    const rest = files.filter((f) => f !== VERSION_FILE);
    let cursor = 0;
    let done = 1;
    const workers = Array.from({ length: Math.min(CONCURRENCY, rest.length) }, async () => {
      while (cursor < rest.length) {
        const rel = rest[cursor++];
        const got = await fetchJson(rel, (data) => validateCatalogFile(rel, data));
        if (!got) throw new Error(`下载失败：${rel}`);
        results.set(rel, got);
        done += 1;
        if (onProgress) onProgress(done, files.length, rel);
      }
    });
    await Promise.all(workers);
    const { changed, fileHashes } = writeIncremental(targetDir, results, meta?.fileHashes);
    const nextMeta = {
      sha,
      checkedAt: now,
      updatedAt: now,
      files: files.length,
      changed,
      targetDir,
      fileHashes,
      version: '2',
    };
    writeMeta(nextMeta);
    for (const fn of updatedListeners) {
      try { fn(nextMeta); } catch (err) { console.error('[catalog] 更新回调失败：', err); }
    }
    return { ok: true, updated: changed > 0, changed, status: catalogStatus() };
  } catch (err) {
    console.warn('[catalog] 在线数据检查失败，继续使用本地数据：', err?.message || err);
    return { ok: false, updated: false, error: err?.message || String(err), status: catalogStatus() };
  } finally {
    checking = false;
  }
}

module.exports = {
  getCatalogDir,
  builtinJsonDir,
  catalogStatus,
  checkCatalogUpdate,
  onUpdated,
};
