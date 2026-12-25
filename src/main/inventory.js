const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { getDataDir } = require('./constants');
const wfm = require('./wfm');
const iconUpdater = require('./iconUpdater');
const catalogUpdater = require('./catalogUpdater');

// AlecaFrame / warframe-api-helper 的 lastData.dat 使用固定 AES-128-CBC 密钥加密
const KEY = Buffer.from([76, 69, 79, 45, 65, 76, 69, 67, 9, 69, 79, 45, 65, 76, 69, 67]);
const IV = Buffer.from([49, 50, 70, 71, 66, 51, 54, 45, 76, 69, 51, 45, 113, 61, 57, 0]);

const SOURCE_FILE = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
  'AlecaFrame',
  'lastData.dat',
);

// 对应 AlecaFrame Inventory 顶部标签及扩展分类
const TAB_DEFS = [
  { key: 'all', label: '全部物品', en: 'All items' },
  { key: 'primeparts', label: 'Prime部件', en: 'Prime Parts' },
  { key: 'relics', label: '遗物', en: 'Relics' },
  { key: 'mods', label: 'MOD', en: 'Mods' },
  { key: 'arcanes', label: '赋能', en: 'Arcanes' },
  { key: 'misc', label: '杂项', en: 'Misc' },
  { key: 'sets', label: '套装', en: 'Sets' },
  { key: 'tradable', label: '可交易', en: 'Tradable' },
];

// 细分类别（用于次级筛选）
const CATEGORY_DEFS = [
  {
    key: 'warframes',
    label: '战甲与伙伴',
    fields: [
      'Suits', 'OperatorSuits', 'MechSuits', 'SpaceSuits', 'Sentinels', 'SentinelWeapons',
      'KubrowPets', 'KubrowPetPrints', 'MoaPets', 'Horses', 'Motorcycles', 'Drones',
      'CrewMembers', 'CrewShips', 'SpecialItems', 'Ships', 'Hoverboards', 'SpectreLoadouts',
    ],
  },
  {
    key: 'weapons',
    label: '武器',
    fields: [
      'LongGuns', 'Pistols', 'Melee', 'SpaceGuns', 'SpaceMelee', 'Scoops',
      'OperatorAmps', 'DataKnives', 'CrewShipWeapons', 'CrewShipSalvagedWeapons',
      'EvolutionProgress', 'DrifterMelee',
    ],
  },
  {
    key: 'mods',
    label: 'MOD 与赋能',
    fields: ['RawUpgrades', 'Upgrades', 'FocusUpgrades', 'RandomModBin'],
  },
  {
    key: 'resources',
    label: '资源与消耗品',
    fields: ['MiscItems', 'Consumables', 'Boosters', 'FusionTreasures', 'LevelKeys', 'KuvaKeys'],
  },
  {
    key: 'recipes',
    label: '蓝图与配方',
    fields: ['Recipes', 'PendingRecipes', 'QuestKeys', 'PersonalTechProjects'],
  },
  {
    key: 'cosmetics',
    label: '外观与收藏',
    fields: [
      'WeaponSkins', 'ShipDecorations', 'FlavourItems', 'EquippedEmotes', 'StepSequencers',
      'CrewShipWeaponSkins', 'CrewShipSalvagedWeaponSkins', 'CrewShipAmmo', 'CrewShipHarnesses',
      'CrewShipRawSalvage', 'Antiques', 'CollectibleSeries', 'PrimeAccess', 'EmailItems',
      'OneTimePurchases', 'QuickBuyList', 'FactionUpgrades', 'NewItems',
    ],
  },
];

const FIELD_CATEGORY = new Map();
for (const cat of CATEGORY_DEFS) {
  for (const field of cat.fields) FIELD_CATEGORY.set(field, cat.key);
}

// 常见 Prime 部件中文名（warframe-items 的 components 未提供中文名称）
const PART_ZH = {
  Blueprint: '蓝图',
  Chassis: '机体',
  Neuroptics: '头部神经光元',
  Systems: '系统',
  Barrel: '枪管',
  Receiver: '机匣',
  Stock: '枪托',
  Blade: '刀刃',
  Blades: '刀刃',
  Handle: '握柄',
  Grip: '握把',
  Link: '连接器',
  Carapace: '甲壳',
  Cerebrum: '大脑',
  String: '弓弦',
  'Upper Limb': '上肢',
  'Lower Limb': '下肢',
  Guard: '护手',
  Hilt: '剑柄',
  Pouch: '弹袋',
  Ornament: '饰件',
  Disc: '圆盘',
  Gauntlet: '护腕',
  Head: '头部',
  Wings: '翼',
  Boot: '靴',
  Harness: '背带',
  Chain: '链',
  Stars: '星',
  Band: '束带',
  Buckle: '扣环',
};

// 制作材料（非 Prime 部件）
const MATERIAL_PART = /Orokin Cell|Alloy Plate|Polymer Bundle|Nano Spores|Nitain Extract|Oxium|Credits|Rubedo|Salvage|Ferrite|Neural Sensor|Plastid|Tellurium|Argon Crystal|Morphics|Circuits|Control Module|Fieldron|Detonite Ampule|Mutagen Sample|Hyperalloy/i;

// Warframe 物品精通所需经验（估算阈值，用于「已精通」筛选）
const MASTERY_XP_THRESHOLD = 1000000;
const PRICE_CACHE_TTL = 30 * 60 * 1000;

let nameTables = null;

function activeCatalogDir() {
  const st = catalogUpdater.catalogStatus();
  const source = st.active === 'fallback' ? 'fallback' : (st.active === 'app' ? 'app' : 'builtin');
  return { dir: st.targetDir, source };
}

function invalidateNameTables() {
  nameTables = null;
}

function notifyCatalogUpdated(meta) {
  invalidateNameTables();
  try { iconDataCache.clear(); } catch { /* ignore */ }
  try { if (latestData) syncInventoryIcons(latestData); } catch { /* ignore */ }
  try {
    const { BrowserWindow } = require('electron');
    for (const win of (BrowserWindow?.getAllWindows() || [])) {
      if (win && !win.isDestroyed()) win.webContents.send('inventory:catalogUpdated', meta || {});
    }
  } catch {
    // ignore
  }
}

catalogUpdater.onUpdated(notifyCatalogUpdated);

let catalogCheckScheduled = false;

function scheduleCatalogCheck() {
  if (catalogCheckScheduled) return;
  catalogCheckScheduled = true;
  setImmediate(() => { catalogUpdater.checkCatalogUpdate().catch(() => {}); });
}

function loadNameTables() {
  if (nameTables) return nameTables;
  const zh = new Map();
  const en = new Map();
  const catalog = new Map();
  const components = new Map();
  const parentComponents = new Map();
  const wfmIndex = new Map();
  const { dir: jsonDir, source } = activeCatalogDir();
  try {
    const i18n = JSON.parse(fs.readFileSync(path.join(jsonDir, 'i18n', 'zh.json'), 'utf8'));
    for (const [uniqueName, entry] of Object.entries(i18n || {})) {
      if (entry?.name) zh.set(uniqueName, entry.name);
    }
    const compEntries = JSON.parse(fs.readFileSync(path.join(jsonDir, 'Components.json'), 'utf8'));
    const compMap = new Map();
    for (const c of compEntries || []) {
      if (c?.uniqueName) compMap.set(c.uniqueName, c);
    }
    const files = fs.readdirSync(jsonDir)
      .filter((name) => name.endsWith('.json') && name !== 'All.json' && name !== 'meta.json');
    for (const file of files) {
      let items;
      try {
        items = JSON.parse(fs.readFileSync(path.join(jsonDir, file), 'utf8'));
      } catch {
        continue;
      }
      if (!Array.isArray(items)) continue;
      for (const raw of items) {
        const uniqueName = raw?.uniqueName;
        if (!uniqueName || catalog.has(uniqueName)) continue;
        const item = { ...raw };
        if (Array.isArray(item.components)) {
          item.components = item.components.map((ref) => {
            if (!ref?.uniqueName || ref.name || ref.imageName || ref.drops) return ref;
            const hit = compMap.get(ref.uniqueName);
            return hit ? { ...hit, itemCount: typeof ref.itemCount === 'number' ? ref.itemCount : 1 } : ref;
          });
        }
        if (item.name && !en.has(uniqueName)) en.set(uniqueName, item.name);
        catalog.set(uniqueName, {
          name: item.name,
          zh: zh.get(uniqueName) || '',
          vaulted: item.vaulted === true,
          tradable: item.tradable !== false,
          masterable: item.masterable === true,
          ducats: Number(item.ducats) || 0,
          imageName: item.imageName || '',
        });
        const isPrime = /Prime/i.test(item?.name || '') || /Prime/i.test(zh.get(uniqueName) || '');
        const comps = (item?.components || []).filter((c) => c?.uniqueName && c?.name
          && !MATERIAL_PART.test(c.name)
          && !/\/Resources\/|\/MiscItems\//i.test(c.uniqueName)
          && !(Number(c.itemCount) > 2));
        if (isPrime && comps.length) {
          const parentEn = item.name;
          const parentZh = zh.get(uniqueName) || parentEn;
          const list = [];
          for (const c of comps) {
            if (c.name === parentEn) continue;
            if (!components.has(c.uniqueName)) {
              components.set(c.uniqueName, {
                parentEn,
                parentZh,
                parentType: uniqueName,
                partEn: c.name,
                ducats: Number(c.ducats || c.primeSellingPrice) || 0,
                count: Number(c.itemCount) || 1,
                imageName: c.imageName || '',
              });
            }
            list.push(c.uniqueName);
          }
          if (list.length) {
            parentComponents.set(uniqueName, {
              parentEn,
              parentZh,
              parts: list,
              vaulted: item.vaulted === true,
              tradable: item.tradable !== false,
            });
          }
        }
      }
    }
  } catch (err) {
    console.error('[inventory] 加载物品名称表失败：', err);
  }
  try {
    const cache = wfm.getItemCacheFile();
    if (fs.existsSync(cache)) {
      const parsed = JSON.parse(fs.readFileSync(cache, 'utf8'));
      const items = Array.isArray(parsed) ? parsed : (parsed?.items || []);
      for (const it of items) {
        if (!it?.slug) continue;
        const entry = { slug: it.slug, icon: it.icon || '', thumb: it.thumb || '', name: it.name, nameEn: it.nameEn };
        for (const key of [it.nameEn, it.name, it.slug?.replace(/_/g, ' ')]) {
          if (key) wfmIndex.set(String(key).trim().toLowerCase(), entry);
        }
      }
    }
  } catch (err) {
    console.error('[inventory] 加载 WFM 物品索引失败：', err);
  }
  nameTables = { zh, en, catalog, components, parentComponents, wfmIndex, source };
  return nameTables;
}

function humanizeItemType(itemType) {
  const raw = String(itemType || '').split('/').filter(Boolean).pop() || '未知物品';
  return raw
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function resolveComponent(itemType) {
  const { components, zh } = loadNameTables();
  const comp = components.get(itemType);
  if (!comp) return null;
  const partZh = PART_ZH[comp.partEn] || zh.get(itemType) || humanizeItemType(comp.partEn);
  return {
    name: `${comp.parentZh} ${partZh}`,
    enName: `${comp.parentEn} ${comp.partEn}`,
    ...comp,
  };
}

function resolveName(itemType) {
  const { zh, en, catalog } = loadNameTables();
  const comp = resolveComponent(itemType);
  if (comp) return { name: comp.name, enName: comp.enName };
  if (zh.has(itemType)) {
    return { name: zh.get(itemType), enName: en.get(itemType) || catalog.get(itemType)?.name || humanizeItemType(itemType) };
  }
  const enName = en.get(itemType) || catalog.get(itemType)?.name || humanizeItemType(itemType);
  return { name: enName, enName };
}

function resolveWfmItem(enName, name, comp) {
  const { wfmIndex } = loadNameTables();
  const candidates = [];
  if (comp) {
    candidates.push(`${comp.parentEn} ${comp.partEn}`);
    if (comp.partEn === 'Blueprint') candidates.push(comp.parentEn);
  }
  candidates.push(enName, name);
  for (const cand of candidates) {
    if (!cand) continue;
    const hit = wfmIndex.get(String(cand).trim().toLowerCase());
    if (hit) return hit;
  }
  return { slug: '', icon: '', thumb: '' };
}

function classifyTab(itemType, field) {
  if (/\/Lotus\/Types\/Game\/Projections\//i.test(itemType)) return 'relics';
  if (/\/Lotus\/Upgrades\/CosmeticEnhancers\//i.test(itemType) || /ArcaneUnlocker/i.test(itemType)) return 'arcanes';
  if (field === 'RawUpgrades' || field === 'Upgrades' || field === 'FocusUpgrades'
    || /\/Lotus\/Upgrades\/(Mods|Focus)\//i.test(itemType)) return 'mods';
  return 'misc';
}

function mongoDateToMs(value) {
  if (!value || typeof value !== 'object') return 0;
  const num = Number(value?.$date?.$numberLong);
  if (Number.isFinite(num) && num > 0) return num;
  const oid = String(value?.$oid || '');
  if (/^[0-9a-f]{8}/i.test(oid)) return parseInt(oid.slice(0, 8), 16) * 1000;
  return 0;
}

function decryptLastData(raw) {
  const decipher = crypto.createDecipheriv('aes-128-cbc', KEY, IV);
  const plaintext = Buffer.concat([decipher.update(raw), decipher.final()]).toString('utf8');
  const top = JSON.parse(plaintext);
  const inv = typeof top?.InventoryJson === 'string'
    ? JSON.parse(top.InventoryJson)
    : top?.InventoryJson;
  if (!inv || typeof inv !== 'object') throw new Error('lastData.dat 中未找到有效的 InventoryJson');
  return { top, inventory: inv };
}

function buildRecord(field, item, category, tab) {
  const itemType = typeof item?.ItemType === 'string' ? item.ItemType : '';
  if (!itemType) return null;
  const { catalog } = loadNameTables();
  const { name, enName } = resolveName(itemType);
  const comp = resolveComponent(itemType);
  const meta = catalog.get(itemType) || {};
  const count = Number.isFinite(Number(item.ItemCount)) ? Number(item.ItemCount) : 1;
  let rank = 0;
  if (field === 'Upgrades' || field === 'RawUpgrades') {
    try {
      const fp = typeof item.UpgradeFingerprint === 'string'
        ? JSON.parse(item.UpgradeFingerprint)
        : (item.UpgradeFingerprint || {});
      rank = Number(fp.lvl) || 0;
    } catch {
      rank = 0;
    }
  } else if (Number.isFinite(Number(item.UnlockLevel))) {
    rank = Number(item.UnlockLevel);
  }
  const extras = [];
  if (item.ItemName) extras.push(`名称：${item.ItemName}`);
  if (item.Details?.Name) extras.push(`名字：${item.Details.Name}`);
  if (Number(item.UpgradeVer) > 100) extras.push(`极化 ${Number(item.UpgradeVer) - 100} 次`);
  if (Number(item.XP) > 0) extras.push(`经验 ${Math.round(Number(item.XP)).toLocaleString('en-US')}`);
  if (item.ExpiryDate) {
    const expiry = Number(item.ExpiryDate) * 1000;
    if (Number.isFinite(expiry)) extras.push(`到期 ${new Date(expiry).toLocaleString('zh-CN')}`);
  }
  const wfmItem = resolveWfmItem(enName, name, comp);
  const parentType = comp?.parentType || itemType;
  const parentMeta = catalog.get(parentType) || {};
  const duck = Number(comp?.ducats || meta.ducats) || 0;
  return {
    category,
    tab,
    field,
    name,
    enName,
    itemType,
    count,
    rank,
    extra: extras.join(' · '),
    prime: Boolean(comp || /Prime/i.test(itemType) || /Prime/i.test(name)),
    isPart: Boolean(comp),
    parentType,
    ducats: duck,
    vaulted: comp ? Boolean(parentMeta.vaulted) : Boolean(meta.vaulted),
    tradable: meta.tradable !== false,
    needed: comp ? (comp.count || 1) : 0,
    surplus: comp ? Math.max(0, count - (comp.count || 1)) : 0,
    slug: wfmItem.slug,
    icon: wfmItem.thumb || wfmItem.icon || '',
    imageName: comp?.imageName || meta.imageName || '',
    favorite: false,
    resultOwned: false,
    resultMastered: false,
    setComplete: false,
    setName: '',
  };
}

function shortPartName(name) {
  const tokens = String(name || '').trim().split(/\s+/);
  if (tokens.length < 2) return name || '';
  const last = tokens[tokens.length - 1];
  if (/^Prime$/i.test(last) && tokens.length > 2) return tokens[tokens.length - 2];
  return last;
}

function buildSets(ownedByType) {
  const { parentComponents, components, catalog, wfmIndex } = loadNameTables();
  const sets = [];
  for (const [parentType, info] of parentComponents.entries()) {
    const parts = [];
    const allPartTypes = [];
    const seenNames = new Set();
    const partNeed = new Map();
    for (const partType of info.parts) {
      const comp = components.get(partType) || {};
      partNeed.set(partType, (partNeed.get(partType) || 0) + (Number(comp.count) || 1));
    }
    let ducats = 0;
    for (const partType of info.parts) {
      const resolved = resolveName(partType);
      const name = resolved.name;
      if (seenNames.has(name)) continue;
      seenNames.add(name);
      allPartTypes.push(partType);
      if (!ownedByType.has(partType)) continue;
      const comp = components.get(partType) || {};
      const count = ownedByType.get(partType);
      const need = partNeed.get(partType) || 1;
      const partDucats = Number(comp.ducats) || 0;
      ducats += partDucats;
      const wfmPart = resolveWfmItem(resolved.enName, name, comp);
      parts.push({
        itemType: partType,
        name,
        shortName: shortPartName(name),
        enName: comp.partEn || resolved.enName,
        count,
        need,
        ducats: partDucats,
        imageName: comp.imageName || catalog.get(partType)?.imageName || '',
        slug: wfmPart.slug,
      });
    }
    if (!parts.length) continue;
    const parentMeta = catalog.get(parentType) || {};
    const setEn = `${info.parentEn} Set`;
    const setZh = `${info.parentZh} 套装`;
    const wfmSet = wfmIndex.get(setEn.toLowerCase()) || wfmIndex.get(info.parentEn.toLowerCase());
    const completeCopies = allPartTypes.reduce((n, partType) => {
      const need = partNeed.get(partType) || 1;
      return Math.min(n, Math.floor((ownedByType.get(partType) || 0) / need));
    }, Infinity);
    const canCraft = Number.isFinite(completeCopies) && completeCopies > 0;
    sets.push({
      name: setZh,
      enName: setEn,
      itemType: parentType,
      prime: /Prime/i.test(info.parentEn) || /Prime/i.test(info.parentZh),
      owned: parts.length,
      total: allPartTypes.length,
      complete: canCraft && parts.length >= allPartTypes.length,
      completeCopies: Number.isFinite(completeCopies) ? completeCopies : 0,
      vaulted: Boolean(info.vaulted),
      ducats,
      imageName: parentMeta.imageName || parts.find((p) => p.imageName)?.imageName || '',
      slug: wfmSet?.slug || parts.find((p) => p.slug)?.slug || '',
      parts,
    });
  }
  sets.sort((a, b) => Number(b.complete) - Number(a.complete) || b.owned - a.owned || a.name.localeCompare(b.name, 'zh-CN'));
  return sets;
}

function getFavoritesPath() {
  return path.join(getDataDir(), 'inventory-favorites.json');
}

function readFavorites() {
  try {
    const parsed = JSON.parse(fs.readFileSync(getFavoritesPath(), 'utf8'));
    return new Set(Array.isArray(parsed) ? parsed : (parsed?.favorites || []));
  } catch {
    return new Set();
  }
}

function toggleFavorite(itemType) {
  if (!itemType || typeof itemType !== 'string') return { ok: false, error: '缺少物品标识' };
  const favorites = readFavorites();
  if (favorites.has(itemType)) favorites.delete(itemType);
  else favorites.add(itemType);
  try {
    fs.mkdirSync(getDataDir(), { recursive: true });
    fs.writeFileSync(getFavoritesPath(), JSON.stringify([...favorites], null, 2), 'utf8');
  } catch (err) {
    return { ok: false, error: `保存收藏失败：${err.message}` };
  }
  return { ok: true, favorite: favorites.has(itemType), favorites: [...favorites] };
}

function parseInventory(top, inventory, fileInfo = {}) {
  const records = [];
  const ownedByType = new Map();
  const categoryCounts = Object.fromEntries(CATEGORY_DEFS.map((c) => [c.key, 0]));
  const tabCounts = Object.fromEntries(TAB_DEFS
    .filter((t) => !['all', 'sets', 'primeparts', 'tradable'].includes(t.key))
    .map((t) => [t.key, 0]));

  // XPInfo / LoreFragmentScans 记录的是精通经验与扫描进度，不是实际持有的物品
  const NON_INVENTORY_FIELDS = new Set(['XPInfo', 'LoreFragmentScans']);
  for (const [field, list] of Object.entries(inventory)) {
    if (!Array.isArray(list) || NON_INVENTORY_FIELDS.has(field)) continue;
    const category = FIELD_CATEGORY.get(field) || 'other';
    for (const item of list) {
      const itemType = typeof item?.ItemType === 'string' ? item.ItemType : '';
      if (!itemType) continue;
      const tab = classifyTab(itemType, field);
      const record = buildRecord(field, item, category, tab);
      if (!record) continue;
      records.push(record);
      ownedByType.set(itemType, (ownedByType.get(itemType) || 0) + record.count);
      if (category in categoryCounts) categoryCounts[category] += 1;
      tabCounts[tab] += 1;
    }
  }

  const masteredTypes = new Set();
  for (const entry of (Array.isArray(inventory.XPInfo) ? inventory.XPInfo : [])) {
    if (entry?.ItemType && Number(entry.XP) >= MASTERY_XP_THRESHOLD) masteredTypes.add(entry.ItemType);
  }
  for (const [field, list] of Object.entries(inventory)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (item?.ItemType && Number(item.XP) >= MASTERY_XP_THRESHOLD) masteredTypes.add(item.ItemType);
    }
  }

  records.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  const sets = buildSets(ownedByType);
  const setByPart = new Map();
  for (const set of sets) {
    for (const part of set.parts) {
      if (!setByPart.has(part.itemType)) setByPart.set(part.itemType, set);
    }
  }
  const favorites = readFavorites();
  for (const r of records) {
    r.resultOwned = ownedByType.has(r.parentType);
    r.resultMastered = masteredTypes.has(r.parentType);
    r.favorite = favorites.has(r.itemType);
    const set = setByPart.get(r.itemType);
    if (set) {
      r.setName = set.name;
      r.setComplete = set.complete;
    }
  }

  const lastSyncMs = mongoDateToMs(inventory.LastInventorySync);
  const createdMs = mongoDateToMs(inventory.Created);
  const summary = {
    credits: Number(inventory.RegularCredits) || Number(top?.RegularCredits) || 0,
    platinum: Number(inventory.PremiumCredits) || 0,
    freePlatinum: Number(inventory.PremiumCreditsFree) || 0,
    primeTokens: Number(inventory.PrimeTokens) || 0,
    masteryRank: Number(inventory.PlayerLevel) || 0,
    fusionPoints: Number(inventory.FusionPoints) || 0,
    tradesRemaining: Number(inventory.TradesRemaining) || 0,
    giftsRemaining: Number(inventory.GiftsRemaining) || 0,
    lastRegionPlayed: String(inventory.LastRegionPlayed || ''),
    lastSyncMs,
    createdMs,
    totalRecords: records.length,
    totalItems: records.reduce((sum, r) => sum + r.count, 0),
    completeSets: sets.filter((s) => s.complete).length,
    totalDucats: records.reduce((sum, r) => sum + r.ducats * r.count, 0),
    safeToSell: records.reduce((sum, r) => sum + r.surplus, 0),
    categoryCounts,
  };

  return {
    ok: true,
    summary,
    records,
    sets,
    tabs: TAB_DEFS.map((t) => ({
      ...t,
      count: t.key === 'all' ? records.length
        : t.key === 'sets' ? sets.length
          : t.key === 'primeparts' ? records.reduce((n, r) => n + (r.prime && r.isPart && r.slug ? 1 : 0), 0)
            : t.key === 'tradable' ? records.reduce((n, r) => n + (r.slug ? 1 : 0), 0)
              : tabCounts[t.key],
    })),
    categories: CATEGORY_DEFS.map((c) => ({ key: c.key, label: c.label, count: categoryCounts[c.key] || 0 })),
    meta: fileInfo,
  };
}

const iconDataCache = new Map();

function inventoryIcon(imageName) {
  if (!iconUpdater.isValidName(imageName)) return '';
  if (iconDataCache.has(imageName)) return iconDataCache.get(imageName);
  const file = iconUpdater.localIconFile(imageName);
  if (file) {
    const url = iconUpdater.dataUrlOf(file);
    if (url) {
      if (iconDataCache.size > 3000) iconDataCache.clear();
      iconDataCache.set(imageName, url);
      return url;
    }
  }
  // 本地缺失时自动从 WFCD 源补齐，下载完成后通过回调通知前端刷新
  iconUpdater.enqueueIcon(imageName, {
    onReady: (name, url) => {
      if (iconDataCache.size > 3000) iconDataCache.clear();
      iconDataCache.set(name, url);
    },
  });
  return '';
}

let latestData = null;

function syncInventoryIcons(data = latestData, { force = false, onReady = null } = {}) {
  const names = new Set();
  for (const r of data?.records || []) if (r.imageName) names.add(r.imageName);
  for (const s of data?.sets || []) {
    if (s.imageName) names.add(s.imageName);
    for (const p of s.parts || []) if (p.imageName) names.add(p.imageName);
  }
  return iconUpdater.syncMissingIcons([...names], {
    force,
    onReady: (name, url) => {
      if (iconDataCache.size > 3000) iconDataCache.clear();
      iconDataCache.set(name, url);
      if (onReady) onReady(name, url);
    },
  });
}

function getCachePath() {
  return path.join(getDataDir(), 'lastData.dat');
}

function getDecryptedPath() {
  return path.join(getDataDir(), 'lastData.json');
}

function statInfo(filePath) {
  try {
    const st = fs.statSync(filePath);
    return { exists: true, size: st.size, mtimeMs: st.mtimeMs };
  } catch {
    return { exists: false, size: 0, mtimeMs: 0 };
  }
}

function inventoryStatus() {
  const source = statInfo(SOURCE_FILE);
  const cache = statInfo(getCachePath());
  const decrypted = statInfo(getDecryptedPath());
  return {
    sourcePath: SOURCE_FILE,
    sourceExists: source.exists,
    sourceSize: source.size,
    sourceMtimeMs: source.mtimeMs,
    cachePath: getCachePath(),
    cacheExists: cache.exists,
    cacheSize: cache.size,
    cacheMtimeMs: cache.mtimeMs,
    decryptedExists: decrypted.exists,
    catalog: catalogUpdater.catalogStatus(),
    catalogSource: loadNameTables().source,
  };
}

function loadInventory() {
  scheduleCatalogCheck();
  const cachePath = getCachePath();
  const decryptedPath = getDecryptedPath();
  const cache = statInfo(cachePath);
  const decrypted = statInfo(decryptedPath);
  let top;
  let inventory;
  let from = '';

  if (decrypted.exists && (!cache.exists || decrypted.mtimeMs >= cache.mtimeMs)) {
    try {
      const json = JSON.parse(fs.readFileSync(decryptedPath, 'utf8'));
      top = json;
      inventory = typeof json?.InventoryJson === 'string' ? JSON.parse(json.InventoryJson) : json?.InventoryJson;
      from = decryptedPath;
    } catch (err) {
      console.error('[inventory] 读取解密缓存失败，尝试解密原始文件：', err);
    }
  }

  if (!inventory && cache.exists) {
    try {
      const parsed = decryptLastData(fs.readFileSync(cachePath));
      top = parsed.top;
      inventory = parsed.inventory;
      from = cachePath;
    } catch (err) {
      return { ok: false, error: `库存数据解析失败：${err.message}`, needRefresh: true };
    }
  }

  if (!inventory) {
    return { ok: false, error: '尚未导入库存数据，请点击「刷新库存」', needRefresh: true };
  }

  const result = parseInventory(top, inventory, {
    from,
    copiedAtMs: cache.mtimeMs,
    sourcePath: SOURCE_FILE,
    cachePath,
  });
  latestData = result;
  syncInventoryIcons(result);
  return result;
}

function refreshInventory() {
  scheduleCatalogCheck();
  const source = statInfo(SOURCE_FILE);
  if (!source.exists) {
    return {
      ok: false,
      needRefresh: true,
      sourcePath: SOURCE_FILE,
      error: '未找到 AlecaFrame 的 lastData.dat，请先启动 AlecaFrame 并等待游戏同步',
    };
  }
  const cachePath = getCachePath();
  const decryptedPath = getDecryptedPath();
  try {
    fs.mkdirSync(getDataDir(), { recursive: true });
    fs.copyFileSync(SOURCE_FILE, cachePath);
    const { top, inventory } = decryptLastData(fs.readFileSync(cachePath));
    fs.writeFileSync(decryptedPath, JSON.stringify(top), 'utf8');
    const result = parseInventory(top, inventory, {
      from: cachePath,
      copiedAtMs: Date.now(),
      sourcePath: SOURCE_FILE,
      cachePath,
      decryptedPath,
    });
    result.sourceMtimeMs = source.mtimeMs;
    result.sourceSize = source.size;
    latestData = result;
    syncInventoryIcons(result);
    return result;
  } catch (err) {
    console.error('[inventory] 刷新库存失败：', err);
    return {
      ok: false,
      needRefresh: true,
      sourcePath: SOURCE_FILE,
      error: `刷新库存失败：${err.message}`,
    };
  }
}

function getPriceCachePath() {
  return path.join(getDataDir(), 'inventory-prices.json');
}

function readPriceCache() {
  try {
    const parsed = JSON.parse(fs.readFileSync(getPriceCachePath(), 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.items) return parsed;
  } catch {
    // ignore
  }
  return { fetchedAt: 0, items: {} };
}

function writePriceCache(cache) {
  try {
    fs.mkdirSync(getDataDir(), { recursive: true });
    fs.writeFileSync(getPriceCachePath(), JSON.stringify(cache), 'utf8');
  } catch (err) {
    console.error('[inventory] 保存交易价格缓存失败：', err);
  }
}

function getCachedTradePrices() {
  const cache = readPriceCache();
  return { ok: true, fetchedAt: cache.fetchedAt, items: cache.items };
}

// 每取到一个 slug 就推送进度，前端「获取几个显示几个」；全部请求经 wfm.js 全局限流（≤2 次/秒）
async function fetchTradePrices(slugs = [], force = false, event = null) {
  const list = [...new Set((Array.isArray(slugs) ? slugs : []).filter((s) => typeof s === 'string' && s))];
  const cache = readPriceCache();
  const now = Date.now();
  const stale = (entry) => !entry || (now - (entry.updatedAt || 0) > PRICE_CACHE_TTL);
  const missing = force ? list : list.filter((slug) => stale(cache.items[slug]));
  let fetched = 0;
  let failed = 0;
  for (const slug of missing) {
    try {
      const orders = await wfm.getTopOrders(slug);
      const sell = (orders?.sell || []).filter((o) => o?.type === 'sell' && o.visible !== false && Number(o.platinum) > 0);
      const online = sell.filter((o) => o.user?.status !== 'offline');
      const pool = online.length ? online : sell;
      const prices = pool.map((o) => Number(o.platinum)).filter((n) => Number.isFinite(n) && n > 0);
      const entry = {
        minSell: prices.length ? Math.min(...prices) : 0,
        listings: online.length,
        updatedAt: Date.now(),
      };
      cache.items[slug] = entry;
      fetched += 1;
      if (event?.sender && !event.sender.isDestroyed()) {
        event.sender.send('inventory:priceProgress', { slug, entry, fetched, total: missing.length });
      }
      if (fetched % 10 === 0) writePriceCache(cache);
    } catch {
      failed += 1;
    }
  }
  cache.fetchedAt = Date.now();
  writePriceCache(cache);
  return { ok: true, fetchedAt: cache.fetchedAt, fetched, failed, total: missing.length, items: cache.items };
}

module.exports = {
  inventoryStatus,
  loadInventory,
  refreshInventory,
  toggleFavorite,
  inventoryIcon,
  syncInventoryIcons,
  getCachedTradePrices,
  fetchTradePrices,
  scheduleCatalogCheck,
  catalogStatus: catalogUpdater.catalogStatus,
  checkCatalogUpdate: catalogUpdater.checkCatalogUpdate,
};
