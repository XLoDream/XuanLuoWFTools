const fs = require('fs');
const path = require('path');
const { getDataDir } = require('./constants');

// wm-reference-prices 每 4 小时由 GitHub Actions 更新全量物品列表与全量参考价格
const REPO = 'XLoDream/wm-reference-prices';
const RAW_BASE = `https://raw.githubusercontent.com/${REPO}/main`;
const JSDELIVR_BASES = [
  `https://cdn.jsdelivr.net/gh/${REPO}@main`,
  `https://fastly.jsdelivr.net/gh/${REPO}@main`,
];
// 镜像优先于 jsDelivr：jsDelivr 的分支缓存可能长时间不更新，导致拉到旧快照
const PROXY_MIRRORS = [
  'https://ghproxy.net/',
  'https://ghfast.top/',
  'https://gh-proxy.com/',
];

const ITEMS_FILE = 'wm-reference-items.json';
const PRICES_FILE = 'wm-reference-prices.json';
const WEAPON_STORES_FILE = 'wm-reference-weapon-stores.json';
const META_FILE = 'wm-reference-meta.json';

// 本地检查远端更新的最短间隔；上游每 4 小时更新一次
const SYNC_MIN_INTERVAL = 10 * 60 * 1000;
// 参考快照超过 5 小时未更新视为过期提醒（上游 4 小时一更，留出构建时间）
const REFERENCE_STALE_AFTER = 5 * 60 * 60 * 1000;
const FETCH_TIMEOUT = 15000;

let state = {
  loaded: false,
  items: null,
  prices: null,
  weaponStores: null,
  meta: null,
};
let syncPromise = null;
let weaponStoresPromise = null;

function cachePath(fileName) {
  return path.join(getDataDir(), fileName);
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function writeJsonSafe(filePath, data) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf8');
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch (err) {
    console.error('[reference] 写入缓存失败：', err.message);
    return false;
  }
}

function ensureLoaded() {
  if (state.loaded) return;
  state.loaded = true;
  const items = readJsonSafe(cachePath(ITEMS_FILE));
  if (items && Array.isArray(items.items)) state.items = items;
  const prices = readJsonSafe(cachePath(PRICES_FILE));
  if (prices && prices.items && typeof prices.items === 'object') state.prices = prices;
  const weaponStores = readJsonSafe(cachePath(WEAPON_STORES_FILE));
  if (weaponStores && weaponStores.data && typeof weaponStores.data === 'object') {
    state.weaponStores = weaponStores;
  }
  const meta = readJsonSafe(cachePath(META_FILE));
  if (meta && typeof meta === 'object') state.meta = meta;
}

function jsonTimestamp(data) {
  if (!data || typeof data !== 'object') return 0;
  const numeric = Number(data.fetchedAt);
  if (Number.isFinite(numeric) && numeric > 0) return numeric;
  const updated = Date.parse(data.updatedAt || '');
  if (Number.isFinite(updated) && updated > 0) return updated;
  const metaFetched = Number(data.meta?.fetchedAtMs) || Date.parse(data.meta?.fetchedAt || '');
  if (Number.isFinite(metaFetched) && metaFetched > 0) return metaFetched;
  return 0;
}

function remoteUrls(remoteFile) {
  const direct = `${RAW_BASE}/${remoteFile}`;
  return [
    ...PROXY_MIRRORS.map((mirror) => `${mirror}${direct}`),
    ...JSDELIVR_BASES.map((base) => `${base}/${remoteFile}`),
    direct,
  ];
}

async function fetchRemoteJson(remoteFile, minFetchedAt = 0) {
  let best = null;
  for (const url of remoteUrls(remoteFile)) {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'XuanLuoWFTools/1.0.0 (+https://github.com/XLoDream/XuanLuoWFTools)',
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
      });
      if (!response.ok) continue;
      const data = await response.json();
      if (!data || typeof data !== 'object') continue;
      const fetchedAt = jsonTimestamp(data);
      if (!best || fetchedAt > jsonTimestamp(best.data)) {
        best = { data, url };
      }
      // 拿到比本地缓存更新的数据即可结束，避免继续请求其他来源
      if (fetchedAt > minFetchedAt) return best;
    } catch {
      // 尝试下一个来源
    }
  }
  return best;
}

function getStatus() {
  ensureLoaded();
  const prices = state.prices;
  const items = state.items;
  const fetchedAt = Number(prices?.fetchedAt) || 0;
  const now = Date.now();
  const ageMs = fetchedAt ? Math.max(0, now - fetchedAt) : null;
  const count = prices?.items ? Object.keys(prices.items).length : 0;
  return {
    available: Boolean(count > 0),
    count,
    fetchedAt,
    syncedAt: Number(state.meta?.syncedAt) || 0,
    lastAttemptAt: Number(state.meta?.lastAttemptAt) || 0,
    ageMs,
    stale: ageMs !== null ? ageMs > REFERENCE_STALE_AFTER : false,
    itemsAvailable: Boolean(Array.isArray(items?.items) && items.items.length),
    itemsCount: Array.isArray(items?.items) ? items.items.length : 0,
    itemsFetchedAt: Number(items?.fetchedAt) || 0,
    source: state.meta?.pricesSource || '',
  };
}

async function syncReferenceData({ force = false } = {}) {
  ensureLoaded();
  if (syncPromise) return syncPromise;

  const now = Date.now();
  const lastAttempt = Number(state.meta?.lastAttemptAt) || 0;
  if (!force && lastAttempt && now - lastAttempt < SYNC_MIN_INTERVAL) {
    return { ok: true, updated: false, skipped: true, status: getStatus() };
  }

  syncPromise = (async () => {
    const attemptedAt = Date.now();
    const [itemsResult, pricesResult] = await Promise.all([
      fetchRemoteJson('items.json', Number(state.items?.fetchedAt) || 0),
      fetchRemoteJson('prices.json', Number(state.prices?.fetchedAt) || 0),
    ]);

    let updated = false;
    const meta = {
      ...(state.meta || {}),
      lastAttemptAt: attemptedAt,
    };

    if (itemsResult?.data && Array.isArray(itemsResult.data.items)) {
      const prevFetchedAt = Number(state.items?.fetchedAt) || 0;
      const nextFetchedAt = Number(itemsResult.data.fetchedAt) || 0;
      if (!state.items || nextFetchedAt > prevFetchedAt) {
        state.items = itemsResult.data;
        writeJsonSafe(cachePath(ITEMS_FILE), itemsResult.data);
        meta.itemsFetchedAt = nextFetchedAt;
        meta.itemsSource = itemsResult.url;
      }
    }

    if (pricesResult?.data && pricesResult.data.items && typeof pricesResult.data.items === 'object') {
      const prevFetchedAt = Number(state.prices?.fetchedAt) || 0;
      const nextFetchedAt = Number(pricesResult.data.fetchedAt) || 0;
      if (!state.prices || nextFetchedAt > prevFetchedAt) {
        state.prices = pricesResult.data;
        writeJsonSafe(cachePath(PRICES_FILE), pricesResult.data);
        meta.pricesFetchedAt = nextFetchedAt;
        meta.pricesSource = pricesResult.url;
        updated = true;
      }
    }

    const ok = Boolean(itemsResult?.data || pricesResult?.data || state.prices);
    if (itemsResult?.data || pricesResult?.data) {
      meta.syncedAt = attemptedAt;
    }
    state.meta = meta;
    writeJsonSafe(cachePath(META_FILE), meta);
    return { ok, updated, status: getStatus() };
  })().finally(() => {
    syncPromise = null;
  });

  return syncPromise;
}

function getReferencePrices() {
  ensureLoaded();
  return state.prices;
}

function getReferenceItems() {
  ensureLoaded();
  return Array.isArray(state.items?.items) ? state.items.items : null;
}

async function ensureReferenceItems() {
  ensureLoaded();
  if (Array.isArray(state.items?.items) && state.items.items.length) return state.items.items;
  await syncReferenceData();
  return Array.isArray(state.items?.items) ? state.items.items : null;
}

function getWeaponStores() {
  ensureLoaded();
  return state.weaponStores;
}

// 同步 wm-reference-prices 的 weapon-stores.json（每周一/周二更新）
async function syncWeaponStores({ force = false } = {}) {
  ensureLoaded();
  if (weaponStoresPromise) return weaponStoresPromise;
  const now = Date.now();
  const lastAttempt = Number(state.meta?.weaponStoresLastAttemptAt) || 0;
  if (!force && lastAttempt && now - lastAttempt < SYNC_MIN_INTERVAL) {
    return { ok: true, updated: false, skipped: true, data: state.weaponStores };
  }

  weaponStoresPromise = (async () => {
    const attemptedAt = Date.now();
    const prevStamp = jsonTimestamp(state.weaponStores);
    const result = await fetchRemoteJson('weapon-stores.json', prevStamp);
    let updated = false;
    const meta = {
      ...(state.meta || {}),
      weaponStoresLastAttemptAt: attemptedAt,
    };
    if (result?.data?.data && (result.data.data.tenet || result.data.data.coda)) {
      const nextStamp = jsonTimestamp(result.data);
      if (!state.weaponStores || nextStamp > prevStamp) {
        state.weaponStores = result.data;
        writeJsonSafe(cachePath(WEAPON_STORES_FILE), result.data);
        meta.weaponStoresUpdatedAt = nextStamp;
        meta.weaponStoresSource = result.url;
        updated = true;
      }
      meta.weaponStoresSyncedAt = attemptedAt;
    }
    state.meta = meta;
    writeJsonSafe(cachePath(META_FILE), meta);
    return {
      ok: Boolean(result?.data || state.weaponStores),
      updated,
      data: state.weaponStores,
      source: meta.weaponStoresSource || '',
    };
  })().finally(() => {
    weaponStoresPromise = null;
  });

  return weaponStoresPromise;
}

module.exports = {
  syncReferenceData,
  getStatus,
  getReferencePrices,
  getReferenceItems,
  ensureReferenceItems,
  syncWeaponStores,
  getWeaponStores,
  REFERENCE_STALE_AFTER,
};
