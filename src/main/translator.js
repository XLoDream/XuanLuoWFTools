const fs = require('fs');
const path = require('path');

const ITEM_FILES = [
  'Warframes', 'Primary', 'Secondary', 'Melee',
  'Sentinels', 'SentinelWeapons', 'Archwing', 'Arch-Gun', 'Arch-Melee',
  'Pets', 'Gear', 'Mods', 'Arcanes', 'Misc', 'Resources',
];

let nameMap = null;

function loadNameMap() {
  if (nameMap) return nameMap;
  const jsonDir = require('./catalogUpdater').catalogStatus().targetDir;
  const i18n = JSON.parse(fs.readFileSync(path.join(jsonDir, 'i18n', 'zh.json'), 'utf8'));
  nameMap = new Map();
  for (const file of ITEM_FILES) {
    let items;
    try {
      items = JSON.parse(fs.readFileSync(path.join(jsonDir, `${file}.json`), 'utf8'));
    } catch {
      continue;
    }
    for (const item of items || []) {
      if (!item?.name || !item?.uniqueName) continue;
      const zhName = i18n[item.uniqueName]?.name;
      const key = String(item.name).trim().toLowerCase();
      if (zhName && key && !nameMap.has(key)) {
        nameMap.set(key, zhName);
      }
    }
  }
  return nameMap;
}

function translateItemNames(names) {
  const result = {};
  if (!Array.isArray(names) || !names.length) return result;
  let map;
  try {
    map = loadNameMap();
  } catch (err) {
    console.error('[translate] 加载 @wfcd/items 失败：', err);
    return result;
  }
  for (const name of names) {
    if (typeof name !== 'string') continue;
    const key = name.trim().toLowerCase();
    result[name] = map.get(key) || name;
  }
  return result;
}

function resetNameMap() {
  nameMap = null;
}

module.exports = { translateItemNames, resetNameMap };
