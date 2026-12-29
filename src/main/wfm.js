const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const WebSocket = require('ws');
const { getDataDir } = require('./constants');
const referencePrices = require('./referencePrices');

const API_BASE = 'https://api.warframe.market/v2';
const API_V1_BASE = 'https://api.warframe.market/v1';
const ASSET_BASE = 'https://warframe.market/static/assets/';
const APP_UA = 'XuanLuoWFTools/1.0.0 (+mailto:2501926835@qq.com)';
const LANGUAGE = 'zh-hans';
const PLATFORMS = ['pc', 'ps4', 'xbox', 'switch', 'mobile'];
const ITEM_CACHE_TTL = 12 * 60 * 60 * 1000;
// Warframe Market 限制 3 次/秒，本软件统一压到最多 2 次/秒（含重试与所有模块）
const WM_API_MIN_INTERVAL = 520;

let itemCache = null;
let itemCacheLoadedFromDisk = false;
let requestQueue = Promise.resolve();
let lastRequestAt = 0;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizePlatform(platform) {
  return PLATFORMS.includes(platform) ? platform : 'pc';
}

function assetUrl(value) {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  return ASSET_BASE + String(value).replace(/^\/+/, '');
}

function apiErrorMessage(status, error) {
  if (typeof error === 'string' && error.trim()) return error.trim();
  const codes = [];
  if (Array.isArray(error?.request)) codes.push(...error.request);
  if (error?.inputs && typeof error.inputs === 'object') codes.push(...Object.values(error.inputs));
  if (error && typeof error === 'object' && !error.request && !error.inputs) {
    Object.values(error).forEach((value) => {
      if (Array.isArray(value)) codes.push(...value);
      else if (typeof value === 'string') codes.push(value);
    });
  }
  const text = codes.filter(Boolean).join(', ');
  if (text.includes('unauthorized')) return '未登录或访问令牌已失效';
  if (text.includes('forbidden')) return '没有权限执行此操作';
  if (text.includes('rateLimit') || status === 429) return '请求过于频繁，请稍后再试';
  if (text.includes('notFound') || status === 404) return '未找到对应数据';
  if (text) return text;
  return `请求失败（HTTP ${status}）`;
}

function requestUrl(url, options = {}, unwrap) {
  const {
    method = 'GET',
    body,
    token,
    cookieToken,
    platform = 'pc',
    crossplay = true,
  } = options;

  const run = async () => {
    const wait = Math.max(0, WM_API_MIN_INTERVAL - (Date.now() - lastRequestAt));
    if (wait > 0) await delay(wait);
    lastRequestAt = Date.now();

    const headers = {
      Accept: 'application/json, text/plain, */*',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      'User-Agent': APP_UA,
      Origin: 'https://warframe.market',
      Referer: 'https://warframe.market/',
      'Sec-Fetch-Dest': 'empty',
      'Sec-Fetch-Mode': 'cors',
      'Sec-Fetch-Site': 'same-site',
      // 拍卖搜索接口缺少该头时会返回空列表
      'sentry-trace': Buffer.from(crypto.randomBytes(10).toString('hex')).toString('base64'),
      Language: LANGUAGE,
      Platform: normalizePlatform(platform),
    };
    if (crossplay && normalizePlatform(platform) !== 'switch') {
      headers.Crossplay = 'true';
    }
    if (token) headers.Authorization = `Bearer ${token}`;
    // v1 裂罅拍卖搜索依据登录 JWT Cookie 放开数量上限（未登录约 100 条，登录后可达数百条）
    if (cookieToken) headers.Cookie = `JWT=${cookieToken}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });

    const text = await response.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      throw new Error(`Warframe Market 返回异常（HTTP ${response.status}）`);
    }
    if (!response.ok || payload?.error) {
      throw new Error(apiErrorMessage(response.status, payload?.error));
    }
    return unwrap(payload);
  };

  const task = requestQueue.then(run);
  requestQueue = task.catch(() => {});
  return task;
}

function request(pathname, options = {}) {
  return requestUrl(API_BASE + pathname, options, (payload) => payload?.data);
}

function requestV1(pathname, options = {}) {
  return requestUrl(API_V1_BASE + pathname, options, (payload) => payload?.payload);
}

function compactItem(item) {
  const i18n = item?.i18n || {};
  const zh = i18n['zh-hans'] || i18n.en || {};
  const en = i18n.en || {};
  const name = zh.name || en.name || item?.slug || '';
  return {
    id: item?.id || '',
    slug: item?.slug || '',
    name,
    nameEn: en.name || '',
    icon: assetUrl(zh.icon || en.icon || ''),
    thumb: assetUrl(zh.thumb || en.thumb || zh.icon || en.icon || ''),
    tags: Array.isArray(item?.tags) ? item.tags : [],
    rarity: item?.rarity || '',
    maxRank: item?.maxRank ?? null,
    maxCharges: item?.maxCharges ?? null,
    maxAmberStars: item?.maxAmberStars ?? null,
    maxCyanStars: item?.maxCyanStars ?? null,
    bulkTradable: Boolean(item?.bulkTradable),
    subtypes: Array.isArray(item?.subtypes) ? item.subtypes : [],
    setRoot: Boolean(item?.setRoot),
    tradable: item?.tradable !== false,
  };
}

function getItemCacheFile() {
  return path.join(getDataDir(), 'wfm-items-zh.json');
}

function loadItemCacheFromDisk() {
  if (itemCacheLoadedFromDisk) return itemCache;
  itemCacheLoadedFromDisk = true;
  try {
    const raw = JSON.parse(fs.readFileSync(getItemCacheFile(), 'utf8'));
    if (raw && Array.isArray(raw.items)) {
      itemCache = { fetchedAt: Number(raw.fetchedAt) || 0, items: raw.items };
    }
  } catch {
    // 无缓存时忽略
  }
  return itemCache;
}

function saveItemCacheToDisk(cache) {
  try {
    fs.mkdirSync(getDataDir(), { recursive: true });
    fs.writeFileSync(getItemCacheFile(), JSON.stringify(cache), 'utf8');
  } catch {
    // 缓存写入失败不影响使用
  }
}

async function fetchItems() {
  const data = await request('/items');
  return (Array.isArray(data) ? data : [])
    .map(compactItem)
    .filter((item) => item.id && item.slug && item.tradable);
}

async function getItems(force = false) {
  const cached = loadItemCacheFromDisk();
  if (!force && cached && Date.now() - cached.fetchedAt < ITEM_CACHE_TTL) {
    return cached.items;
  }
  try {
    const items = await fetchItems();
    itemCache = { fetchedAt: Date.now(), items };
    saveItemCacheToDisk(itemCache);
    return items;
  } catch (err) {
    if (cached?.items?.length) return cached.items;
    try {
      const refItems = await referencePrices.ensureReferenceItems();
      if (Array.isArray(refItems) && refItems.length) return refItems;
    } catch {
      // 忽略参考目录回退异常
    }
    throw err;
  }
}

function buildOrderQuery(options = {}) {
  const params = new URLSearchParams();
  const keys = [
    'rank', 'rankLt', 'charges', 'chargesLt',
    'amberStars', 'amberStarsLt', 'cyanStars', 'cyanStarsLt', 'subtype',
  ];
  for (const key of keys) {
    const value = options[key];
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

function orderOptions(options = {}) {
  return {
    platform: normalizePlatform(options.platform),
    crossplay: options.crossplay !== false,
  };
}

async function getTopOrders(slug, options = {}) {
  const data = await request(
    `/orders/item/${encodeURIComponent(slug)}/top${buildOrderQuery(options)}`,
    orderOptions(options),
  );
  return {
    sell: Array.isArray(data?.sell) ? data.sell : [],
    buy: Array.isArray(data?.buy) ? data.buy : [],
  };
}

async function getItemOrders(slug, options = {}) {
  const data = await request(
    `/orders/item/${encodeURIComponent(slug)}`,
    orderOptions(options),
  );
  return Array.isArray(data) ? data : [];
}

async function getRecentOrders(options = {}) {
  const data = await request('/orders/recent', orderOptions(options));
  return Array.isArray(data) ? data : [];
}

async function getMyOrders(token, options = {}) {
  if (!token) throw new Error('缺少访问令牌');
  const data = await request('/orders/my', { ...orderOptions(options), token });
  return Array.isArray(data) ? data : [];
}

async function createOrder(data, token, options = {}) {
  if (!token) throw new Error('缺少访问令牌');
  return request('/order', {
    ...orderOptions(options),
    method: 'POST',
    token,
    body: data || {},
  });
}

async function updateOrder(id, patch, token, options = {}) {
  if (!token) throw new Error('缺少访问令牌');
  return request(`/order/${encodeURIComponent(id)}`, {
    ...orderOptions(options),
    method: 'PATCH',
    token,
    body: patch || {},
  });
}

async function deleteOrder(id, token, options = {}) {
  if (!token) throw new Error('缺少访问令牌');
  return request(`/order/${encodeURIComponent(id)}`, {
    ...orderOptions(options),
    method: 'DELETE',
    token,
  });
}

async function closeOrder(id, quantity, token, options = {}) {
  if (!token) throw new Error('缺少访问令牌');
  return request(`/order/${encodeURIComponent(id)}/close`, {
    ...orderOptions(options),
    method: 'POST',
    token,
    body: { quantity: Number(quantity) },
  });
}

async function getMe(token) {
  if (!token) throw new Error('缺少访问令牌');
  return request('/me', { token });
}

async function getMyAuctions(token, options = {}) {
  if (!token) throw new Error('缺少访问令牌');
  const data = await requestV1('/profile/auctions', {
    ...orderOptions(options),
    token,
    cookieToken: token,
  });
  return Array.isArray(data?.auctions) ? data.auctions : [];
}

async function updateAuction(id, data, token, options = {}) {
  if (!token) throw new Error('缺少访问令牌');
  return requestV1(`/auctions/entry/${encodeURIComponent(id)}`, {
    ...orderOptions(options),
    method: 'PUT',
    token,
    cookieToken: token,
    body: data || {},
  });
}

async function closeAuction(id, token, options = {}) {
  if (!token) throw new Error('缺少访问令牌');
  return requestV1(`/auctions/entry/${encodeURIComponent(id)}/close`, {
    ...orderOptions(options),
    method: 'PUT',
    token,
    cookieToken: token,
    body: {},
  });
}

let rivenWeaponsCache = null;
let rivenAttributesCache = null;

function compactRivenWeapon(item) {
  const i18n = item?.i18n || {};
  const zh = i18n['zh-hans'] || i18n.en || {};
  const en = i18n.en || {};
  return {
    id: item?.id || '',
    slug: item?.slug || '',
    gameRef: item?.gameRef || '',
    name: zh.name || en.name || item?.slug || '',
    nameEn: en.name || '',
    rivenType: item?.rivenType || '',
    group: item?.group || '',
    disposition: item?.disposition ?? null,
    reqMasteryRank: item?.reqMasteryRank ?? null,
    icon: assetUrl(zh.icon || en.icon || ''),
  };
}

function compactRivenAttribute(item) {
  const i18n = item?.i18n || {};
  const zh = i18n['zh-hans'] || i18n.en || {};
  const en = i18n.en || {};
  return {
    slug: item?.slug || '',
    gameRef: item?.gameRef || '',
    name: zh.name || en.name || item?.slug || '',
    nameEn: en.name || '',
    unit: item?.unit || '',
    prefix: item?.prefix || '',
    suffix: item?.suffix || '',
    exclusiveTo: Array.isArray(item?.exclusiveTo) ? item.exclusiveTo : [],
    positiveOnly: Boolean(item?.positiveOnly),
    negativeOnly: Boolean(item?.negativeOnly),
    positiveIsNegative: Boolean(item?.positiveIsNegative),
  };
}

async function getRivenWeapons() {
  if (rivenWeaponsCache) return rivenWeaponsCache;
  const url = `${API_BASE}/riven/weapons`;
  console.log('[WM 裂罅] 武器列表:', url);
  const data = await request('/riven/weapons');
  rivenWeaponsCache = (Array.isArray(data) ? data : []).map(compactRivenWeapon);
  return rivenWeaponsCache;
}

async function getRivenAttributes() {
  if (rivenAttributesCache) return rivenAttributesCache;
  const url = `${API_BASE}/riven/attributes`;
  console.log('[WM 裂罅] 词条列表:', url);
  const data = await request('/riven/attributes');
  rivenAttributesCache = (Array.isArray(data) ? data : []).map(compactRivenAttribute);
  return rivenAttributesCache;
}

// 拍卖搜索限流：滑动窗口按分钟计数（紫卡 10 次/分钟，赤毒/姐妹/信条 3 次/分钟）
const RATE_WINDOW_MS = 60 * 1000;
const auctionRateWindows = new Map();

function checkAuctionRateLimit(key, limit) {
  const now = Date.now();
  const window = (auctionRateWindows.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (window.length >= limit) {
    const waitMs = RATE_WINDOW_MS - (now - window[0]);
    const waitSec = Math.max(1, Math.ceil(waitMs / 1000));
    throw new Error(`查询过于频繁（${limit} 次/分钟），请 ${waitSec} 秒后再试`);
  }
  window.push(now);
  auctionRateWindows.set(key, window);
}

async function searchRivenAuctions(options = {}) {
  checkAuctionRateLimit('riven', 10);
  const opts = orderOptions(options);
  if (options.token) opts.cookieToken = options.token;
  const params = new URLSearchParams();
  params.set('type', 'riven');
  params.set('sort_by', options.sortBy === 'price_desc' ? 'price_desc' : 'price_asc');
  const weaponSlug = String(options.weaponUrlName || '').trim();
  if (weaponSlug) params.set('weapon_url_name', weaponSlug);
  const url = `${API_V1_BASE}/auctions/search?${params.toString()}`;
  console.log('[WM 裂罅] 拍卖搜索:', url);
  const data = await requestV1(`/auctions/search?${params.toString()}`, opts);
  const auctions = Array.isArray(data?.auctions) ? data.auctions : [];
  console.log(`[WM 裂罅] 拍卖搜索返回 ${auctions.length} 条`);
  return auctions;
}

async function createRivenAuction(data, token, options = {}) {
  if (!token) throw new Error('缺少访问令牌');
  return requestV1('/auctions/create', {
    ...orderOptions(options),
    method: 'POST',
    token,
    cookieToken: token,
    body: data || {},
  });
}

async function getRivenMarket(options = {}) {
  const [weapons, attributes] = await Promise.all([
    getRivenWeapons(),
    getRivenAttributes(),
  ]);
  return { weapons, attributes, auctions: [] };
}

const lichMarketCache = new Map();

function compactLichWeapon(item) {
  const i18n = item?.i18n || {};
  const zh = i18n['zh-hans'] || i18n.en || {};
  const en = i18n.en || {};
  return {
    id: item?.id || '',
    slug: item?.slug || '',
    gameRef: item?.gameRef || '',
    name: zh.name || en.name || item?.slug || '',
    nameEn: en.name || '',
    reqMasteryRank: item?.reqMasteryRank ?? null,
    icon: assetUrl(zh.icon || en.icon || ''),
    thumb: assetUrl(zh.thumb || en.thumb || zh.icon || en.icon || ''),
  };
}

function compactLichEphemera(item) {
  const i18n = item?.i18n || {};
  const zh = i18n['zh-hans'] || i18n.en || {};
  const en = i18n.en || {};
  return {
    id: item?.id || '',
    slug: item?.slug || '',
    animation: item?.animation || '',
    element: item?.element || '',
    name: zh.name || en.name || item?.slug || '',
    nameEn: en.name || '',
    icon: assetUrl(zh.icon || en.icon || ''),
  };
}

function compactLichQuirk(item) {
  const i18n = item?.i18n || {};
  const zh = i18n['zh-hans'] || i18n.en || {};
  const en = i18n.en || {};
  return {
    id: item?.id || '',
    slug: item?.slug || '',
    group: item?.group || '',
    name: zh.name || en.name || item?.slug || '',
    nameEn: en.name || '',
    icon: assetUrl(zh.icon || en.icon || ''),
  };
}

async function getLichMarket(kind) {
  const type = kind === 'sister' ? 'sister' : 'lich';
  if (lichMarketCache.has(type)) return lichMarketCache.get(type);
  const [weapons, ephemeras, quirks] = await Promise.all([
    request(`/${type}/weapons`),
    request(`/${type}/ephemeras`),
    request(`/${type}/quirks`),
  ]);
  const data = {
    type,
    weapons: (Array.isArray(weapons) ? weapons : []).map(compactLichWeapon),
    ephemeras: (Array.isArray(ephemeras) ? ephemeras : []).map(compactLichEphemera),
    quirks: (Array.isArray(quirks) ? quirks : []).map(compactLichQuirk),
  };
  lichMarketCache.set(type, data);
  return data;
}

async function searchLichAuctions(options = {}) {
  checkAuctionRateLimit('lich', 3);
  const type = options.type === 'sister' ? 'sister' : 'lich';
  const opts = orderOptions(options);
  if (options.token) opts.cookieToken = options.token;
  const params = new URLSearchParams();
  params.set('type', type);
  params.set('sort_by', options.sortBy === 'price_desc' ? 'price_desc' : 'price_asc');
  const weaponSlug = String(options.weaponUrlName || '').trim();
  if (weaponSlug) params.set('weapon_url_name', weaponSlug);
  console.log('[WM 赤毒/姐妹] 拍卖搜索:', `${API_V1_BASE}/auctions/search?${params.toString()}`);
  const data = await requestV1(`/auctions/search?${params.toString()}`, opts);
  return Array.isArray(data?.auctions) ? data.auctions : [];
}

let presenceSocket = null;
let presenceSender = null;
let presenceSeq = 0;

function presenceEmit(payload) {
  try {
    if (presenceSender && !presenceSender.isDestroyed()) {
      presenceSender.send('wfm:presenceEvent', payload);
    }
  } catch {
    // 渲染进程已关闭时忽略
  }
}

function destroyPresenceSocket() {
  const socket = presenceSocket;
  presenceSocket = null;
  if (!socket) return;
  try { socket.removeAllListeners(); } catch {}
  try { socket.close(); } catch {}
  try { socket.terminate(); } catch {}
}

function openPresence(token, sender) {
  if (!token) throw new Error('缺少访问令牌');
  presenceSender = sender;
  if (presenceSocket && (
    presenceSocket.readyState === WebSocket.OPEN
    || presenceSocket.readyState === WebSocket.CONNECTING
  )) {
    return { ok: true, reused: true };
  }
  destroyPresenceSocket();
  const socket = new WebSocket('wss://ws.warframe.market/socket', 'wfm', {
    headers: {
      Origin: 'https://warframe.market',
      Referer: 'https://warframe.market/',
      'User-Agent': APP_UA,
    },
  });
  presenceSocket = socket;

  socket.on('open', () => {
    if (presenceSocket !== socket) return;
    presenceEmit({ type: 'open' });
    socket.send(JSON.stringify({
      route: '@wfm|cmd/auth/signIn',
      id: `auth-${++presenceSeq}`,
      payload: { token },
    }));
  });

  socket.on('message', (data) => {
    if (presenceSocket !== socket) return;
    let message = null;
    try {
      message = JSON.parse(String(data));
    } catch {
      return;
    }
    presenceEmit({ type: 'message', message });
  });

  socket.on('close', (code, reason) => {
    if (presenceSocket !== socket) return;
    presenceSocket = null;
    presenceEmit({ type: 'close', code, reason: String(reason || '') });
  });

  socket.on('error', (err) => {
    if (presenceSocket !== socket) return;
    presenceEmit({ type: 'error', message: err?.message || 'WebSocket 连接失败' });
  });

  return { ok: true, reused: false };
}

function sendPresence(message, sender) {
  if (sender) presenceSender = sender;
  if (!presenceSocket || presenceSocket.readyState !== WebSocket.OPEN) return false;
  presenceSocket.send(JSON.stringify(message));
  return true;
}

function closePresence(sender) {
  if (sender) presenceSender = sender;
  destroyPresenceSocket();
  return true;
}

const PIC_FETCH_INTERVAL = 300;
const PIC_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};
let picFetchQueue = Promise.resolve();
let lastPicFetchAt = 0;
const picPending = new Map();

function getPicDir() {
  const dir = path.join(getDataDir(), 'pic');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function normalizeImageUrl(src) {
  const value = String(src || '').trim();
  if (!value) throw new Error('缺少图片地址');
  if (/^https?:\/\//i.test(value)) {
    const parsed = new URL(value);
    if (parsed.hostname !== 'warframe.market' && parsed.hostname !== 'www.warframe.market') {
      throw new Error('不支持的图片地址');
    }
    return parsed.href;
  }
  return ASSET_BASE + value.replace(/^\/+/, '');
}

function getPicCacheFile(directUrl) {
  const parsed = new URL(directUrl);
  const ext = path.extname(parsed.pathname).toLowerCase();
  const safeExt = PIC_MIME[ext] ? ext : '.png';
  const hash = crypto.createHash('sha1').update(directUrl).digest('hex');
  return {
    file: path.join(getPicDir(), `${hash}${safeExt}`),
    mime: PIC_MIME[safeExt] || 'image/png',
  };
}

function readPicCache(file, mime) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size <= 0) return '';
    return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  } catch {
    return '';
  }
}

function getImage(src) {
  const directUrl = normalizeImageUrl(src);
  const { file, mime } = getPicCacheFile(directUrl);
  const cached = readPicCache(file, mime);
  if (cached) return cached;
  if (picPending.has(directUrl)) return picPending.get(directUrl);

  const task = picFetchQueue.then(async () => {
    const again = readPicCache(file, mime);
    if (again) return again;
    const wait = Math.max(0, PIC_FETCH_INTERVAL - (Date.now() - lastPicFetchAt));
    if (wait > 0) await delay(wait);
    lastPicFetchAt = Date.now();

    const parsed = new URL(directUrl);
    const assetPath = parsed.pathname.replace(/^\/static\/assets\//, '') + parsed.search;
    const proxyUrl = `https://wsrv.nl/?url=${encodeURIComponent(`warframe.market/static/assets/${assetPath}`)}`;
    const response = await fetch(proxyUrl, {
      headers: {
        Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        'User-Agent': APP_UA,
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`图片加载失败（HTTP ${response.status}）`);
    const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('image/')) throw new Error('返回内容不是图片');
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length > 8 * 1024 * 1024) throw new Error('图片数据异常');
    fs.writeFileSync(file, buffer);
    return `data:${contentType};base64,${buffer.toString('base64')}`;
  });
  picFetchQueue = task.catch(() => {});
  const wrapped = task.finally(() => {
    picPending.delete(directUrl);
  });
  picPending.set(directUrl, wrapped);
  return wrapped;
}

module.exports = {
  getItems,
  getTopOrders,
  getItemOrders,
  getRecentOrders,
  getMyOrders,
  getMyAuctions,
  updateAuction,
  closeAuction,
  createOrder,
  updateOrder,
  deleteOrder,
  closeOrder,
  getMe,
  getRivenMarket,
  searchRivenAuctions,
  createRivenAuction,
  getLichMarket,
  searchLichAuctions,
  getImage,
  getItemCacheFile,
  openPresence,
  sendPresence,
  closePresence,
  assetUrl,
};
