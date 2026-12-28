const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { BrowserWindow, dialog, ipcMain, session, shell } = require('electron');
const { getDataDir, toUnpackedPath } = require('./constants');
const referencePrices = require('./referencePrices');
const { readParsedWorldState, syncWorldState } = require('./worldState');
const { launch } = require('./launcher');
const { translateItemNames } = require('./translator');
const { inventoryStatus, loadInventory, refreshInventory, importInventory, toggleFavorite, inventoryIcon, syncInventoryIcons, getCachedTradePrices, fetchTradePrices, syncReferencePrices, catalogStatus, checkCatalogUpdate, getRelicInfo } = require('./inventory');
const iconUpdater = require('./iconUpdater');
const wfm = require('./wfm');

let wfmLoginWindow = null;

function openWfmLoginWindow() {
  return new Promise((resolve) => {
    if (wfmLoginWindow && !wfmLoginWindow.isDestroyed()) {
      wfmLoginWindow.focus();
      return;
    }
    const parent = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0] || null;
    const win = new BrowserWindow({
      width: 560,
      height: 760,
      minWidth: 420,
      minHeight: 560,
      title: '登录 Warframe Market',
      autoHideMenuBar: true,
      parent: parent || undefined,
      backgroundColor: '#0c0e13',
      webPreferences: {
        partition: 'persist:wfm',
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    wfmLoginWindow = win;
    let settled = false;
    let checking = false;
    let lastToken = '';
    let timer = null;

    const cleanup = () => {
      if (timer) clearInterval(timer);
      timer = null;
      if (wfmLoginWindow === win) wfmLoginWindow = null;
    };
    const finish = (result) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (!win.isDestroyed()) win.close();
      resolve(result);
    };

    timer = setInterval(async () => {
      if (checking || settled || win.isDestroyed()) return;
      checking = true;
      try {
        const cookies = await win.webContents.session.cookies.get({
          url: 'https://warframe.market/',
          name: 'JWT',
        });
        const token = cookies.map((cookie) => cookie.value).find(Boolean) || '';
        if (token && token !== lastToken) {
          lastToken = token;
          try {
            const user = await wfm.getMe(token);
            finish({ token, user });
          } catch {
            // 匿名会话 JWT 无法通过 /v2/me 验证，等待用户完成登录
          }
        }
      } catch {
        // 忽略读取 Cookie 异常
      } finally {
        checking = false;
      }
    }, 800);

    win.on('closed', () => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve(null);
      }
    });
    win.loadURL('https://warframe.market/');
  });
}

// 自动登录：把应用当前登录 JWT 写入内置网页共用的持久化会话 Cookie
async function prepareWfmAuctionSession(token) {
  if (typeof token !== 'string' || !token) return false;
  try {
    await session.fromPartition('persist:wfm').cookies.set({
      url: 'https://warframe.market/',
      name: 'JWT',
      value: token,
      domain: '.warframe.market',
      path: '/',
      secure: true,
      httpOnly: true,
      sameSite: 'lax',
    });
    return true;
  } catch {
    return false;
  }
}

let cachedTerms = null;

function readTerms() {
  if (cachedTerms) return cachedTerms;
  try {
    cachedTerms = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', '..', 'json', 'terms.zh.json'), 'utf8'),
    );
  } catch {
    cachedTerms = {};
  }
  return cachedTerms;
}

let cachedMissionTypes = null;

function readMissionTypes() {
  if (cachedMissionTypes) return cachedMissionTypes;
  try {
    const raw = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', '..', 'json', 'mission-types.zh.json'), 'utf8'),
    );
    cachedMissionTypes = Array.isArray(raw?.mission_types) ? raw.mission_types : [];
  } catch {
    cachedMissionTypes = [];
  }
  return cachedMissionTypes;
}

let arbitrationTierIndex = null;
let arbitrationTierRules = [];

function loadArbitrationTiers() {
  if (arbitrationTierIndex) return arbitrationTierIndex;
  const index = new Map();
  try {
    const raw = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', '..', 'json', 'arbitration-tiers.json'), 'utf8'),
    );
    arbitrationTierRules = raw?.rating_rules || [];
    const rules = new Map();
    for (const rule of arbitrationTierRules) {
      if (rule?.grade) rules.set(String(rule.grade).toLowerCase(), rule);
    }
    const termsNodes = readTerms()?.nodes || {};
    for (const node of raw?.nodes || []) {
      if (!node) continue;
      const grade = node.grade ? String(node.grade) : '';
      const rule = rules.get(grade.toLowerCase()) || {};
      const entry = {
        id: node.id || '',
        name: node.name || '',
        planet: node.planet || '',
        type: node.type || '',
        faction: node.faction || '',
        grade,
        label: rule.label || '',
        color: rule.color || '',
        min: rule.min ?? null,
        max: rule.max ?? null,
        efficiency: node.efficiency ?? null,
        notes: node.notes || '',
      };
      const keys = new Set();
      if (node.name) {
        keys.add(node.name);
        const zh = termsNodes[String(node.name).toLowerCase()];
        if (zh) keys.add(zh);
      }
      if (node.id) keys.add(node.id);
      for (const k of keys) {
        const key = String(k).trim().toLowerCase();
        if (key && !index.has(key)) index.set(key, entry);
      }
    }
  } catch (err) {
    console.error('[arbitration] 加载仲裁评级表失败：', err);
  }
  arbitrationTierIndex = index;
  return index;
}

function getArbitrationTier(record) {
  if (!record) return null;
  const index = loadArbitrationTiers();
  const candidates = new Set();
  if (record.node) candidates.add(String(record.node).trim().toLowerCase());
  if (record.name) {
    candidates.add(String(record.name).trim().toLowerCase());
    const nodes = readTerms()?.nodes || {};
    const zh = nodes[String(record.name).toLowerCase()];
    if (zh) candidates.add(String(zh).trim().toLowerCase());
  }
  for (const key of candidates) {
    if (key && index.has(key)) return index.get(key);
  }
  return null;
}

const ARBITRATION_GRADE_RANK = { S: 0, SP: 1, A: 2, 'A-': 3, B: 4 };

function getArbitrationTierList(rangeHours) {
  loadArbitrationTiers();
  const items = [];
  const { byStart, starts } = loadArbitrationTable();
  if (starts.length) {
    const nowSec = Math.floor(Date.now() / 1000);
    let lo = 0;
    let hi = starts.length - 1;
    let idx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (starts[mid] <= nowSec) {
        idx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    const hours = Number(rangeHours);
    const limit = Number.isFinite(hours) && hours > 0
      ? Math.min(starts.length - 1, idx + Math.ceil(hours))
      : starts.length - 1;
    for (let i = idx + 1; i <= limit; i++) {
      const record = byStart.get(starts[i]);
      const tier = getArbitrationTier(record);
      items.push({
        start: record.start,
        type: record.missionType,
        name: record.name,
        planet: record.planet,
        enemy: record.enemy,
        grade: tier?.grade || '',
        label: tier?.label || '未评级',
        color: tier?.color || '',
        efficiency: tier ? tier.efficiency : null,
        notes: tier?.notes || '',
      });
    }
  }
  return { rules: arbitrationTierRules, items };
}

let arbitrationTable = null;

function loadArbitrationTable() {
  if (arbitrationTable) return arbitrationTable;
  const byStart = new Map();
  const starts = [];
  try {
    const list = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', '..', 'json', 'zhongcaibiao.json'), 'utf8'),
    );
    for (const item of Array.isArray(list) ? list : []) {
      if (!item || typeof item.start !== 'number') continue;
      byStart.set(item.start, item);
      starts.push(item.start);
    }
    starts.sort((a, b) => a - b);
  } catch (err) {
    console.error('[arbitration] 加载仲裁表失败：', err);
  }
  arbitrationTable = { byStart, starts };
  return arbitrationTable;
}

function getCurrentArbitration(rangeHours) {
  const { byStart, starts } = loadArbitrationTable();
  if (!starts.length) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  let lo = 0;
  let hi = starts.length - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (starts[mid] <= nowSec) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (idx < 0) return null;
  const cur = byStart.get(starts[idx]);
  const nextStart = idx + 1 < starts.length ? starts[idx + 1] : cur.start + 3600;
  if (nowSec >= nextStart) return null;

  const formatRecord = (record, expiryStart) => ({
    ...record,
    activation: new Date(record.start * 1000).toISOString(),
    expiry: new Date(expiryStart * 1000).toISOString(),
    type: record.missionType,
    typeKey: record.missionType,
    enemy: record.enemy,
    info: record,
    expired: false,
    tier: getArbitrationTier(record),
  });

  const result = formatRecord(cur, nextStart);
  if (idx + 1 < starts.length) {
    const nextRecord = byStart.get(starts[idx + 1]);
    const nextEnd = idx + 2 < starts.length ? starts[idx + 2] : nextRecord.start + 3600;
    result.next = formatRecord(nextRecord, nextEnd);
  } else {
    result.next = null;
  }

  const tierRank = ARBITRATION_GRADE_RANK;
  const candidates = [];
  const hours = Number(rangeHours);
  const lookaheadEnd = Number.isFinite(hours) && hours > 0
    ? Math.min(starts.length - 1, idx + Math.ceil(hours))
    : starts.length - 1;
  for (let i = idx + 1; i <= lookaheadEnd; i++) {
    const record = byStart.get(starts[i]);
    const tier = getArbitrationTier(record);
    if (!tier) continue;
    candidates.push({
      record,
      tier,
      rank: tier.grade in tierRank ? tierRank[tier.grade] : 9,
      start: starts[i],
    });
  }
  candidates.sort((a, b) => a.rank - b.rank || a.start - b.start);
  result.upcoming = candidates
    .slice(0, 5)
    .sort((a, b) => a.start - b.start)
    .map(({ record, tier }) => ({
      start: record.start,
      activation: new Date(record.start * 1000).toISOString(),
      type: record.missionType,
      typeKey: record.missionType,
      enemy: record.enemy,
      info: record,
      tier,
    }));

  return result;
}

function getPrefsPath() {
  return path.join(getDataDir(), 'config.json');
}

function readPrefs() {
  try {
    return JSON.parse(fs.readFileSync(getPrefsPath(), 'utf8')) || {};
  } catch {
    return {};
  }
}

function writePrefs(data) {
  try {
    fs.mkdirSync(getDataDir(), { recursive: true });
    fs.writeFileSync(getPrefsPath(), JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // 忽略写入异常
  }
}

function registerIpc() {
  // ---------- 窗口控制 ----------
  ipcMain.on('win:min', (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
  ipcMain.on('win:max', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  ipcMain.handle('win:isMax', (e) => BrowserWindow.fromWebContents(e.sender)?.isMaximized() || false);
  ipcMain.on('win:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close());
  ipcMain.on('app:retry', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const task = launch();
    win?.close();
    task;
  });

  // ---------- 数据目录与偏好 ----------
  ipcMain.handle('app:dataDir', () => getDataDir());
  ipcMain.handle('shell:openDataDir', () => shell.openPath(getDataDir()));
  ipcMain.on('app:getPrefs', (e) => {
    e.returnValue = readPrefs();
  });
  ipcMain.on('app:setPrefs', (_e, data) => {
    if (data && typeof data === 'object') writePrefs(data);
  });

  // ---------- 世界状态数据 ----------
  ipcMain.handle('app:worldState', () => readParsedWorldState() || {});
  ipcMain.handle('app:refresh', async () => {
    await syncWorldState();
    return readParsedWorldState() || {};
  });
  ipcMain.handle('app:news', () => readParsedWorldState()?.news || []);
  ipcMain.handle('app:events', () => readParsedWorldState()?.events || []);
  ipcMain.handle('app:alerts', () => readParsedWorldState()?.alerts || []);
  ipcMain.handle('app:sortie', () => readParsedWorldState()?.sortie || null);
  ipcMain.handle('app:archonHunt', () => readParsedWorldState()?.archonHunt || null);
  ipcMain.handle('app:voidTrader', () => {
    const ws = readParsedWorldState() || {};
    return ws.voidTrader || (Array.isArray(ws.voidTraders) ? ws.voidTraders[0] : null) || null;
  });
  ipcMain.handle('app:vaultTrader', () => readParsedWorldState()?.vaultTrader || null);
  ipcMain.handle('app:weaponStores', async (_e, force) => {
    try {
      await referencePrices.syncWeaponStores({ force: Boolean(force) });
    } catch (err) {
      console.error('[weaponStores] 同步失败：', err?.message || err);
    }
    return referencePrices.getWeaponStores();
  });
  ipcMain.handle('app:arbitration', (_e, rangeHours) => getCurrentArbitration(rangeHours));
  ipcMain.handle('app:arbitrationTiers', (_e, rangeHours) => getArbitrationTierList(rangeHours));
  ipcMain.handle('app:translateItems', (_e, names) => translateItemNames(names));
  ipcMain.handle('app:missionTypes', () => readMissionTypes());
  ipcMain.handle('app:steelIncursions', async () => {
    try {
      const mod = await import(
        pathToFileURL(toUnpackedPath(path.join(__dirname, 'steel-path-incursions.mjs'))).href
      );
      return mod.resolveSteelPathIncursions(new Date());
    } catch (err) {
      console.error('[steelPath] 每日钢铁入侵读取失败：', err);
      return null;
    }
  });
  ipcMain.handle('app:terms', () => readTerms());

  // ---------- 我的库存（AlecaFrame lastData.dat） ----------
  ipcMain.handle('inventory:status', () => inventoryStatus());
  ipcMain.handle('inventory:load', () => loadInventory());
  ipcMain.handle('inventory:refresh', () => refreshInventory());
  ipcMain.handle('inventory:import', async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    const options = {
      title: '选择 AlecaFrame 库存文件',
      filters: [{ name: 'AlecaFrame 库存文件', extensions: ['dat'] }],
      properties: ['openFile'],
    };
    const selection = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);
    if (selection.canceled || !selection.filePaths.length) return { canceled: true };
    return importInventory(selection.filePaths[0]);
  });
  ipcMain.handle('inventory:favorite', (_e, itemType) => toggleFavorite(itemType));
  ipcMain.handle('inventory:icon', (_e, imageName) => inventoryIcon(imageName));
  iconUpdater.setIconReadyListener((imageName, dataUrl) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send('inventory:iconUpdated', { imageName, dataUrl });
    }
  });
  ipcMain.handle('inventory:updateIcons', (_e, force) => syncInventoryIcons(null, { force: Boolean(force) }));
  ipcMain.handle('inventory:priceCache', () => getCachedTradePrices());
  ipcMain.handle('inventory:referenceSync', (_e, force) => syncReferencePrices(Boolean(force)));
  ipcMain.handle('inventory:prices', (e, slugs, force) => fetchTradePrices(slugs, Boolean(force), e));
  ipcMain.handle('inventory:relicInfo', (_e, itemType) => getRelicInfo(itemType));
  ipcMain.handle('inventory:catalogStatus', () => catalogStatus());
  ipcMain.handle('inventory:checkCatalog', (_e, force) => checkCatalogUpdate({ force: Boolean(force) }));

  // ---------- Warframe Market ----------
  ipcMain.handle('wfm:items', (_e, force) => wfm.getItems(Boolean(force)));
  ipcMain.handle('wfm:topOrders', (_e, slug, options) => wfm.getTopOrders(slug, options));
  ipcMain.handle('wfm:itemOrders', (_e, slug, options) => wfm.getItemOrders(slug, options));
  ipcMain.handle('wfm:recentOrders', (_e, options) => wfm.getRecentOrders(options));
  ipcMain.handle('wfm:myOrders', (_e, token, options) => wfm.getMyOrders(token, options));
  ipcMain.handle('wfm:myAuctions', (_e, token, options) => wfm.getMyAuctions(token, options));
  ipcMain.handle('wfm:updateAuction', (_e, id, data, token, options) => wfm.updateAuction(id, data, token, options));
  ipcMain.handle('wfm:closeAuction', (_e, id, token, options) => wfm.closeAuction(id, token, options));
  ipcMain.handle('wfm:createOrder', (_e, data, token, options) => wfm.createOrder(data, token, options));
  ipcMain.handle('wfm:updateOrder', (_e, id, patch, token, options) => wfm.updateOrder(id, patch, token, options));
  ipcMain.handle('wfm:deleteOrder', (_e, id, token, options) => wfm.deleteOrder(id, token, options));
  ipcMain.handle('wfm:closeOrder', (_e, id, quantity, token, options) => wfm.closeOrder(id, quantity, token, options));
  ipcMain.handle('wfm:rivenMarket', (_e, options) => wfm.getRivenMarket(options));
  ipcMain.handle('wfm:rivenAuctionSearch', (_e, options) => wfm.searchRivenAuctions(options));
  ipcMain.handle('wfm:createRivenAuction', (_e, data, token, options) => wfm.createRivenAuction(data, token, options));
  ipcMain.handle('wfm:lichMarket', (_e, kind) => wfm.getLichMarket(kind));
  ipcMain.handle('wfm:lichAuctionSearch', (_e, options) => wfm.searchLichAuctions(options));
  ipcMain.handle('wfm:me', (_e, token) => wfm.getMe(token));
  ipcMain.handle('wfm:image', (_e, src) => wfm.getImage(src));
  ipcMain.handle('wfm:login', () => openWfmLoginWindow());
  ipcMain.handle('wfm:prepareAuctionSession', (_e, token) => prepareWfmAuctionSession(token));
  ipcMain.handle('wfm:presenceOpen', (e, token) => wfm.openPresence(token, e.sender));
  ipcMain.handle('wfm:presenceSend', (e, message) => wfm.sendPresence(message, e.sender));
  ipcMain.handle('wfm:presenceClose', (e) => wfm.closePresence(e.sender));

  ipcMain.handle('shell:openExternal', (_e, url) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) return shell.openExternal(url);
  });
}

module.exports = { registerIpc };
