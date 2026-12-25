const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const OpenCC = require('opencc-js/t2cn');
const { WORLD_STATE_URL, getDataDir } = require('./constants');

const toSimplified = OpenCC.Converter({ from: 't', to: 'cn' });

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
      pathToFileURL(path.join(__dirname, 'bounty', 'bounty.mjs')).href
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
  const res = await fetch(WORLD_STATE_URL);
  if (!res.ok) throw new Error(`世界状态请求失败：HTTP ${res.status}`);
  const raw = await res.text();
  JSON.parse(raw); // 校验是否为合法 JSON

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
