const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { net } = require('electron');
const OpenCC = require('opencc-js/t2cn');
const { WORLD_STATE_URL, getDataDir, toUnpackedPath } = require('./constants');

const toSimplified = OpenCC.Converter({ from: 't', to: 'cn' });
const WORLD_STATE_TIMEOUT_MS = 20000;
const WORLD_STATE_ATTEMPTS = 3;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// 单次下载：优先走 Electron 网络栈（沿用系统代理设置），失败后回退到 Node fetch
async function downloadWorldStateOnce(url) {
  if (net && typeof net.fetch === 'function') {
    try {
      const res = await net.fetch(url, { signal: AbortSignal.timeout(WORLD_STATE_TIMEOUT_MS) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      JSON.parse(text);
      return text;
    } catch (err) {
      console.error('[worldState] Electron 网络请求失败，尝试备用通道：', err?.message || err);
    }
  }
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': 'XuanLuoWFTools',
    },
    signal: AbortSignal.timeout(WORLD_STATE_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`世界状态请求失败：HTTP ${res.status}`);
  const text = await res.text();
  JSON.parse(text);
  return text;
}

async function downloadWorldState(url) {
  let lastErr;
  for (let attempt = 1; attempt <= WORLD_STATE_ATTEMPTS; attempt += 1) {
    try {
      return await downloadWorldStateOnce(url);
    } catch (err) {
      lastErr = err;
      if (attempt < WORLD_STATE_ATTEMPTS) {
        console.error(`[worldState] 第 ${attempt} 次同步失败，稍后重试：`, err?.message || err);
        await delay(1000 * attempt);
      }
    }
  }
  throw lastErr;
}

// 递归将对象中的字符串从繁体转为简体
function convertToSimplified(value) {
  if (typeof value === 'string') return toSimplified(value);
  if (Array.isArray(value)) return value.map(convertToSimplified);
  if (value && typeof value === 'object') {
    // 保留 Date 等自带序列化逻辑的对象（如激活/过期时间）
    if (typeof value.toJSON === 'function') return convertToSimplified(value.toJSON());
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = convertToSimplified(v);
    return out;
  }
  return value;
}

// 参考 essapi：用世界状态种子推算扎里曼 / 解剖圣所 / 霍瓦尼亚的赏金任务并合并到 syndicateMissions
async function mergeSyndicateBounties(raw, worldState) {
  try {
    const { computeBountyData } = await import(
      pathToFileURL(toUnpackedPath(path.join(__dirname, 'bounty', 'bounty.mjs'))).href
    );
    const regions = computeBountyData(JSON.parse(raw));
    const missions = worldState.syndicateMissions || [];
    for (const region of regions) {
      const mission = missions.find((m) => m.id && m.id.endsWith(region.tag));
      if (!mission) continue;
      mission.seed = region.seed;
      mission.bounties = region.bounties;
      if (region.faction) mission.faction = region.faction;
    }
  } catch (err) {
    console.error('[bounty] 赏金推算失败：', err);
  }
}

// 启动时下载官方世界状态：原始 JSON 与解析结果均写入数据目录
async function syncWorldState() {
  const raw = await downloadWorldState(WORLD_STATE_URL);

  const dataDir = getDataDir();
  fs.writeFileSync(path.join(dataDir, 'worldState.json'), raw);

  // 解析器使用装饰器，必须先加载 reflect-metadata
  await import('reflect-metadata');
  const { default: WorldState } = await import('warframe-worldstate-parser');

  // 禁止解析器额外请求 api.warframestat.us 补全赏金奖励池，直接返回 403 触发其回退逻辑
  const realFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (url.startsWith('https://api.warframestat.us')) {
      return Promise.resolve(new Response('', { status: 403 }));
    }
    return realFetch(input, init);
  };
  let worldState;
  try {
    worldState = await WorldState.build(raw, {
      locale: 'zh',
      logger: { debug: () => {} },
    });
  } finally {
    globalThis.fetch = realFetch;
  }

  await mergeSyndicateBounties(raw, worldState);
  fs.writeFileSync(
    path.join(dataDir, 'worldState.parsed.json'),
    JSON.stringify(convertToSimplified(worldState), null, 2)
  );
}

// 读取解析后的世界状态，失败时返回 null
function readParsedWorldState() {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(getDataDir(), 'worldState.parsed.json'), 'utf8')
    );
  } catch {
    return null;
  }
}

module.exports = { syncWorldState, readParsedWorldState };
