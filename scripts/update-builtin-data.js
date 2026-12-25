#!/usr/bin/env node
'use strict';

/**
 * 一键更新内置数据（用于发版前维护）
 *
 * 默认更新：
 * 1. WFCD 目录数据（@wfcd/items）：物品、中文名表 i18n/zh.json、遗物奖励 Relics.json 等
 * 2. 物品图标：根据最新目录补齐缺失图标，统一压缩为 96px WebP 后写入 assets/item-icons
 * 3. 官方中文词表（json/terms.zh.json）：从 warframe-nexus 下载最新官方词表，
 *    合并 internalNames（物品内部资源名→中文名，虚空商人/宝库商品汉化依赖）与 strings 等
 * 4. 赏金挑战池与钢铁入侵排期：从 data-updates/ 或参数指定目录读取最新导出文件
 *
 * 用法：
 *   npm run update-data
 *   npm run update-data -- --force-icons        # 全量重新下载并压缩所有图标
 *   npm run update-data -- --compress-only      # 不联网，只把已有图标规范压缩为 96px WebP
 *   npm run update-data -- --no-compress        # 跳过压缩，保留上游原始图片（不推荐）
 *   npm run update-data -- --skip-icons         # 只更新目录和本地数据
 *   npm run update-data -- --skip-catalog       # 不更新 @wfcd/items
 *   npm run update-data -- --skip-terms         # 不更新官方中文词表
 *   npm run update-data -- --terms <文件>       # 指定本地 terms.zh.json 词表文件进行合并
 *   npm run update-data -- --bounty-dir <目录>  # 指定 bounty-data.json / fornax-bounty-data.json 所在目录
 *   npm run update-data -- --steel <文件>       # 指定新的 steel-path-incursions.mjs
 *
 * 图标压缩：
 *   - 使用 sharp 将新下载、尺寸超标或格式非 WebP 的图标压成 96×96 内接 WebP（不放大）
 *   - 已是 ≤96px 的 WebP 直接跳过，避免重复有损重编码；统一命名为 <stem>.webp
 *   - 缺少 sharp 时自动以 --no-save 临时安装，不污染 package.json / package-lock.json
 *
 * 说明：赏金挑战池和钢铁入侵排期没有稳定的公开在线接口，需要把最新导出的文件放入
 * data-updates/（或通过参数指定），脚本会自动校验并覆盖对应内置文件。
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const ICON_DIR = path.join(ROOT, 'assets', 'item-icons');
const BOUNTY_DIR = path.join(ROOT, 'src', 'main', 'bounty', 'json');
const STEEL_FILE = path.join(ROOT, 'src', 'main', 'steel-path-incursions.mjs');
const TERMS_FILE = path.join(ROOT, 'json', 'terms.zh.json');
const INCOMING_DIR = path.join(ROOT, 'data-updates');

const WFCD_ICON_BASE = 'https://raw.githubusercontent.com/WFCD/warframe-items/master/data/img/';
const NEXUS_TERMS_URL = 'https://raw.githubusercontent.com/zjm960929/warframe-nexus/main/public/data/terms.zh.json';
const MIRRORS = [
  'https://ghfast.top/',
  'https://cdn.gh-proxy.com/',
  'https://gh.ddlc.top/',
  'https://gh-proxy.com/',
  'https://ghproxy.felicity.land/',
  'https://gh.llkk.cc/',
];
const ICON_EXTS = ['.webp', '.png', '.jpg', '.jpeg'];
const ICON_CONCURRENCY = 8;
const ICON_SIZE = 96;
const WEBP_QUALITY = 80;
const WEBP_EFFORT = 4;
const COMPRESS_CONCURRENCY = 4;
const TARGET_EXT = '.webp';
const BOUNTY_FILES = ['bounty-data.json', 'fornax-bounty-data.json'];

const args = process.argv.slice(2);

function hasFlag(name) {
  return args.includes(name);
}

function getOption(name, fallback = '') {
  const index = args.indexOf(name);
  if (index === -1) return fallback;
  const value = args[index + 1];
  return value && !value.startsWith('--') ? value : fallback;
}

function resolveInputPath(value, fallback) {
  const target = value || fallback;
  if (!target) return '';
  return path.isAbsolute(target) ? target : path.resolve(process.cwd(), target);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isImageBuffer(buf) {
  if (!buf || buf.length < 12) return false;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return true;
  return false;
}

function isWebpBuffer(buf) {
  return Boolean(buf && buf.length >= 16
    && buf.toString('ascii', 0, 4) === 'RIFF'
    && buf.toString('ascii', 8, 12) === 'WEBP');
}

// 解析 WebP 头，用于判断是否需要重压（已是 ≤96px 的 WebP 直接复用）
function webpInfo(buf) {
  if (!isWebpBuffer(buf) || buf.length < 30) return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return {
      width: 1 + buf.readUIntLE(24, 3),
      height: 1 + buf.readUIntLE(27, 3),
      alpha: Boolean(buf[20] & 0x10),
    };
  }
  if (chunk === 'VP8 ') {
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff, alpha: false };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, alpha: Boolean((bits >> 28) & 1) };
  }
  return null;
}

let sharpLib = null;
function ensureSharp() {
  if (sharpLib) return sharpLib;
  try {
    sharpLib = require('sharp');
    return sharpLib;
  } catch {
    // 发版维护脚本按需临时安装，避免把 sharp 写进应用运行依赖
    console.log('  未检测到 sharp，正在临时安装（--no-save，不改 package.json / lock）...');
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const result = spawnSync(npm, ['install', '--no-save', '--no-package-lock', 'sharp'], {
      cwd: ROOT,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`sharp 安装失败，退出码 ${result.status}`);
    sharpLib = require('sharp');
    return sharpLib;
  }
}

async function compressIcon(buf, sharp) {
  const out = await sharp(buf, { failOn: 'error', limitInputPixels: 40_000_000 })
    .rotate()
    .resize(ICON_SIZE, ICON_SIZE, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY, effort: WEBP_EFFORT, smartSubsample: true })
    .toBuffer();
  if (!isWebpBuffer(out)) throw new Error('压缩结果不是有效 WebP');
  return out;
}

function writeIconAtomic(target, buf) {
  const tmp = `${target}.tmp`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, target);
}

function removeOtherExts(stem, keepFile) {
  for (const ext of ICON_EXTS) {
    const file = `${stem}${ext}`;
    if (file === keepFile) continue;
    try { fs.unlinkSync(path.join(ICON_DIR, file)); } catch { /* ignore */ }
  }
}

function wfcdJsonDir() {
  const pkgPath = require.resolve('@wfcd/items/package.json', { paths: [ROOT] });
  return { pkgPath, jsonDir: path.join(path.dirname(pkgPath), 'data', 'json') };
}

// ---------- 1. 更新 WFCD 目录数据 ----------
function updateCatalog() {
  console.log('\n[1/4] 更新 WFCD 目录数据（@wfcd/items，含中文名表与 Relics.json）...');
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(npm, ['install', '@wfcd/items@latest'], {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`npm install @wfcd/items@latest 失败，退出码 ${result.status}`);

  const { pkgPath, jsonDir } = wfcdJsonDir();
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const need = ['Relics.json', 'Components.json', 'Warframes.json', 'Mods.json', 'Arcanes.json'];
  for (const file of need) {
    if (!fs.existsSync(path.join(jsonDir, file))) {
      throw new Error(`@wfcd/items 缺少必要文件：${file}`);
    }
  }
  if (!fs.existsSync(path.join(jsonDir, 'i18n', 'zh.json'))) {
    throw new Error('@wfcd/items 缺少中文名称表 i18n/zh.json');
  }
  console.log(`@wfcd/items 已更新至 ${pkg.version}`);
}

// ---------- 2. 同步物品图标 ----------
function collectImageStems(jsonDir) {
  const stems = new Set();
  const add = (value) => {
    if (typeof value !== 'string') return;
    const name = value.trim();
    if (!name) return;
    const stem = name.replace(/\.[a-z0-9]+$/i, '');
    if (!/^[A-Za-z0-9_.-]+$/.test(stem) || stem.includes('..')) return;
    stems.add(stem);
  };
  const files = fs.readdirSync(jsonDir)
    .filter((name) => name.endsWith('.json') && name !== 'All.json' && name !== 'meta.json');
  for (const file of files) {
    let data;
    try {
      data = JSON.parse(fs.readFileSync(path.join(jsonDir, file), 'utf8'));
    } catch {
      continue;
    }
    const walk = (node, depth) => {
      if (!node || depth > 6) return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item, depth + 1);
        return;
      }
      if (typeof node !== 'object') return;
      if (typeof node.imageName === 'string') add(node.imageName);
      for (const [key, value] of Object.entries(node)) {
        if (key === 'imageName') continue;
        if (value && typeof value === 'object') walk(value, depth + 1);
      }
    };
    walk(data, 0);
  }
  return stems;
}

async function fetchIconFile(fileName) {
  const direct = WFCD_ICON_BASE + fileName;
  const urls = [...MIRRORS.map((mirror) => `${mirror}${direct}`), direct];
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'XuanLuoWFTools-DataUpdater' },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length && isImageBuffer(buf)) return buf;
    } catch {
      // 尝试下一个镜像
    }
  }
  return null;
}

async function downloadIcon(stem) {
  for (const ext of ICON_EXTS) {
    const buf = await fetchIconFile(`${stem}${ext}`);
    if (buf) return { buf, ext };
    await wait(40);
  }
  return null;
}

async function runPool(items, concurrency, worker) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      await worker(items[index], index);
    }
  });
  await Promise.all(workers);
}

async function updateIcons({ force = false, compressOnly = false, compress = true } = {}) {
  console.log('\n[2/4] 同步物品图标（assets/item-icons）...');
  const { jsonDir } = wfcdJsonDir();
  const stems = collectImageStems(jsonDir);
  fs.mkdirSync(ICON_DIR, { recursive: true });

  // 同一 stem 优先保留 .webp，避免重复格式残留
  const existing = new Map();
  for (const file of fs.readdirSync(ICON_DIR)) {
    const ext = path.extname(file).toLowerCase();
    if (!ICON_EXTS.includes(ext)) continue;
    const stem = file.slice(0, -ext.length);
    const prev = existing.get(stem);
    if (!prev || (ext === TARGET_EXT && prev.ext !== TARGET_EXT)) {
      existing.set(stem, { file, ext, size: fs.statSync(path.join(ICON_DIR, file)).size });
    }
  }

  const todoDownload = compressOnly ? [] : [...stems].filter((stem) => force || !existing.has(stem));
  const downloadSet = new Set(todoDownload);
  const todoConvert = compress ? [...existing.keys()].filter((stem) => {
    if (downloadSet.has(stem)) return false;
    const cur = existing.get(stem);
    if (cur.ext !== TARGET_EXT) return true;
    try {
      const info = webpInfo(fs.readFileSync(path.join(ICON_DIR, cur.file)));
      return !info || info.width > ICON_SIZE || info.height > ICON_SIZE;
    } catch {
      return false;
    }
  }) : [];

  console.log(`目录引用图标 ${stems.size} 个，本地已有 ${existing.size} 个，`
    + `待下载 ${todoDownload.length} 个，待压缩转换 ${todoConvert.length} 个`
    + (compress ? `（目标 ${ICON_SIZE}px WebP，质量 ${WEBP_QUALITY}）` : '（不压缩）'));
  if (!todoDownload.length && !todoConvert.length) return;

  const sharp = (compress && (todoDownload.length || todoConvert.length)) ? ensureSharp() : null;
  const stats = { written: 0, skipped: 0, failed: 0, beforeBytes: 0, afterBytes: 0 };
  const failed = [];

  await runPool(todoDownload, ICON_CONCURRENCY, async (stem) => {
    const got = await downloadIcon(stem);
    if (!got) {
      failed.push(stem);
      stats.failed += 1;
      return;
    }
    try {
      let out = got.buf;
      if (compress) {
        stats.beforeBytes += got.buf.length;
        const info = got.ext === TARGET_EXT ? webpInfo(got.buf) : null;
        if (info && info.width <= ICON_SIZE && info.height <= ICON_SIZE) {
          stats.skipped += 1;
        } else {
          out = await compressIcon(got.buf, sharp);
        }
        stats.afterBytes += out.length;
      }
      const fileName = `${stem}${compress ? TARGET_EXT : got.ext}`;
      writeIconAtomic(path.join(ICON_DIR, fileName), out);
      removeOtherExts(stem, fileName);
      stats.written += 1;
    } catch (err) {
      failed.push(stem);
      stats.failed += 1;
      console.warn(`  [${stem}] 压缩失败：${err.message}`);
    }
    if (stats.written % 100 === 0 && stats.written > 0) {
      console.log(`  图标进度：${stats.written}/${todoDownload.length + todoConvert.length}`);
    }
  });

  await runPool(todoConvert, COMPRESS_CONCURRENCY, async (stem) => {
    const cur = existing.get(stem);
    try {
      const buf = fs.readFileSync(path.join(ICON_DIR, cur.file));
      stats.beforeBytes += buf.length;
      const out = await compressIcon(buf, sharp);
      const fileName = `${stem}${TARGET_EXT}`;
      writeIconAtomic(path.join(ICON_DIR, fileName), out);
      removeOtherExts(stem, fileName);
      stats.afterBytes += out.length;
      stats.written += 1;
    } catch (err) {
      failed.push(stem);
      stats.failed += 1;
      console.warn(`  [${stem}] 转换失败：${err.message}`);
    }
    if (stats.written % 100 === 0 && stats.written > 0) {
      console.log(`  图标进度：${stats.written}/${todoDownload.length + todoConvert.length}`);
    }
  });

  const saved = stats.beforeBytes - stats.afterBytes;
  const ratio = stats.beforeBytes ? (saved / stats.beforeBytes * 100).toFixed(1) : '0.0';
  console.log(`图标处理完成：写入 ${stats.written} 个，跳过重压 ${stats.skipped} 个，失败 ${stats.failed} 个`
    + (stats.beforeBytes ? `，体积 ${(stats.beforeBytes / 1024 / 1024).toFixed(2)}MB → `
      + `${(stats.afterBytes / 1024 / 1024).toFixed(2)}MB（节省 ${ratio}%）` : ''));
  if (failed.length) {
    console.warn(`下载/压缩失败的图标（前 20 个）：${failed.slice(0, 20).join(', ')}`);
  }
}

// ---------- 3. 更新官方中文词表 ----------
async function fetchNexusTerms() {
  const urls = [...MIRRORS.map((mirror) => `${mirror}${NEXUS_TERMS_URL}`), NEXUS_TERMS_URL];
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'XuanLuoWFTools-DataUpdater' },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) continue;
      const parsed = await res.json();
      if (parsed && typeof parsed === 'object' && parsed.strings && parsed.internalNames) {
        return parsed;
      }
    } catch {
      // 尝试下一个镜像
    }
  }
  return null;
}

// 合并官方词表：保留本地已有条目（避免上游个别词条回退成英文），补充上游新增条目
function mergeTerms(upstream, ours) {
  const merged = { ...ours };
  merged.strings = { ...(upstream.strings || {}), ...(ours.strings || {}) };
  merged.internalNames = { ...(upstream.internalNames || {}), ...(ours.internalNames || {}) };
  merged.meta = {
    ...(ours.meta || {}),
    generatedAt: upstream.meta?.generatedAt || ours.meta?.generatedAt,
    version: upstream.meta?.version || ours.meta?.version,
    note: upstream.meta?.note || ours.meta?.note,
  };
  return merged;
}

async function updateTerms(file) {
  console.log('\n[3/4] 更新官方中文词表（json/terms.zh.json，含 internalNames 内部资源名映射）...');
  let upstream = null;
  if (file) {
    if (!fs.existsSync(file)) throw new Error(`指定的词表文件不存在：${file}`);
    upstream = JSON.parse(fs.readFileSync(file, 'utf8'));
  } else {
    console.log('  - 从 warframe-nexus 获取最新官方词表...');
    upstream = await fetchNexusTerms();
  }
  if (!upstream || typeof upstream !== 'object' || !upstream.strings || !upstream.internalNames) {
    throw new Error('官方词表获取失败或格式异常（缺少 strings / internalNames），可使用 --terms 指定本地文件');
  }
  const ours = JSON.parse(fs.readFileSync(TERMS_FILE, 'utf8'));
  const merged = mergeTerms(upstream, ours);
  fs.writeFileSync(TERMS_FILE, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
  console.log(`  - strings ${Object.keys(merged.strings).length} 条，internalNames ${Object.keys(merged.internalNames).length} 条`
    + `（版本 ${merged.meta?.version || '未知'}）`);
}

// ---------- 4. 更新赏金挑战池与钢铁入侵排期 ----------
function updateBountyData(dir) {
  if (!dir) {
    console.log('  - 未指定赏金数据目录，保留现有赏金挑战池数据');
    return 0;
  }
  let count = 0;
  for (const name of BOUNTY_FILES) {
    const source = path.join(dir, name);
    if (!fs.existsSync(source)) {
      console.log(`  - 未找到 ${source}，保留现有 ${name}`);
      continue;
    }
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(source, 'utf8'));
    } catch (err) {
      throw new Error(`${source} 不是有效 JSON：${err.message}`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Object.keys(parsed).length) {
      throw new Error(`${source} 内容为空或格式异常`);
    }
    const target = path.join(BOUNTY_DIR, name);
    fs.mkdirSync(BOUNTY_DIR, { recursive: true });
    fs.writeFileSync(target, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
    console.log(`  - 已更新赏金数据：${name}`);
    count += 1;
  }
  return count;
}

function updateSteelData(file) {
  if (!file) {
    console.log('  - 未指定钢铁入侵排期文件，保留现有 steel-path-incursions.mjs');
    return false;
  }
  if (!fs.existsSync(file)) {
    throw new Error(`钢铁入侵排期文件不存在：${file}`);
  }
  const content = fs.readFileSync(file, 'utf8');
  if (!content.includes('STEEL_PATH_INCURSION_DAYS') || !content.includes('resolveSteelPathIncursions')) {
    throw new Error('钢铁入侵排期文件缺少 STEEL_PATH_INCURSION_DAYS 或 resolveSteelPathIncursions');
  }
  fs.writeFileSync(STEEL_FILE, content, 'utf8');
  console.log('  - 已更新钢铁入侵排期：src/main/steel-path-incursions.mjs');
  return true;
}

function updateLocalGameData() {
  console.log('\n[4/4] 更新赏金挑战池与钢铁入侵排期...');
  const bountyDir = resolveInputPath(getOption('--bounty-dir', ''), INCOMING_DIR);
  const steelFile = resolveInputPath(
    getOption('--steel', ''),
    path.join(INCOMING_DIR, 'steel-path-incursions.mjs'),
  );
  updateBountyData(fs.existsSync(bountyDir) ? bountyDir : (getOption('--bounty-dir', '') ? bountyDir : ''));
  updateSteelData(fs.existsSync(steelFile) ? steelFile : (getOption('--steel', '') ? steelFile : ''));
}

async function main() {
  const skipCatalog = hasFlag('--skip-catalog');
  const skipIcons = hasFlag('--skip-icons');
  const skipTerms = hasFlag('--skip-terms');
  const forceIcons = hasFlag('--force-icons');
  const compressOnly = hasFlag('--compress-only');
  const compress = !hasFlag('--no-compress');
  const termsFile = resolveInputPath(getOption('--terms', ''), '');

  if (!skipCatalog) updateCatalog();
  else console.log('\n[1/4] 已跳过 WFCD 目录更新');

  if (!skipIcons) await updateIcons({ force: forceIcons, compressOnly, compress });
  else console.log('\n[2/4] 已跳过物品图标更新');

  if (!skipTerms) await updateTerms(termsFile);
  else console.log('\n[3/4] 已跳过官方中文词表更新');

  updateLocalGameData();

  console.log('\n全部处理完成。');
  console.log('请检查 git diff 后提交 package.json、package-lock.json、assets/item-icons、json/terms.zh.json 以及内置数据修改，再打包发布新版本。');
}

main().catch((err) => {
  console.error('\n更新失败：', err?.message || err);
  process.exitCode = 1;
});
