const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('versions', {
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  node: process.versions.node,
});

contextBridge.exposeInMainWorld('winCtl', {
  min: () => ipcRenderer.send('win:min'),
  max: () => ipcRenderer.send('win:max'),
  isMax: () => ipcRenderer.invoke('win:isMax'),
  onMaxChange: (callback) => {
    ipcRenderer.on('win:max-change', (_event, isMax) => callback?.(Boolean(isMax)));
  },
  close: () => ipcRenderer.send('win:close'),
  retry: () => ipcRenderer.send('app:retry'),
});

contextBridge.exposeInMainWorld('api', {
  dataDir: () => ipcRenderer.invoke('app:dataDir'),
  openDataDir: () => ipcRenderer.invoke('shell:openDataDir'),
  getPrefs: () => ipcRenderer.sendSync('app:getPrefs'),
  setPrefs: (data) => ipcRenderer.send('app:setPrefs', data),
  worldState: () => ipcRenderer.invoke('app:worldState'),
  weaponStores: (force) => ipcRenderer.invoke('app:weaponStores', Boolean(force)),
  refresh: () => ipcRenderer.invoke('app:refresh'),
  news: () => ipcRenderer.invoke('app:news'),
  events: () => ipcRenderer.invoke('app:events'),
  alerts: () => ipcRenderer.invoke('app:alerts'),
  sortie: () => ipcRenderer.invoke('app:sortie'),
  archonHunt: () => ipcRenderer.invoke('app:archonHunt'),
  voidTrader: () => ipcRenderer.invoke('app:voidTrader'),
  vaultTrader: () => ipcRenderer.invoke('app:vaultTrader'),
  arbitration: (rangeHours) => ipcRenderer.invoke('app:arbitration', rangeHours),
  arbitrationTiers: (rangeHours) => ipcRenderer.invoke('app:arbitrationTiers', rangeHours),
  translateItems: (names) => ipcRenderer.invoke('app:translateItems', names),
  missionTypes: () => ipcRenderer.invoke('app:missionTypes'),
  steelIncursions: () => ipcRenderer.invoke('app:steelIncursions'),
  terms: () => ipcRenderer.invoke('app:terms'),
  wfmItems: (force) => ipcRenderer.invoke('wfm:items', force),
  wfmTopOrders: (slug, options) => ipcRenderer.invoke('wfm:topOrders', slug, options),
  wfmItemOrders: (slug, options) => ipcRenderer.invoke('wfm:itemOrders', slug, options),
  wfmRecentOrders: (options) => ipcRenderer.invoke('wfm:recentOrders', options),
  wfmMyOrders: (token, options) => ipcRenderer.invoke('wfm:myOrders', token, options),
  wfmMyAuctions: (token, options) => ipcRenderer.invoke('wfm:myAuctions', token, options),
  wfmUpdateAuction: (id, data, token, options) => ipcRenderer.invoke('wfm:updateAuction', id, data, token, options),
  wfmCloseAuction: (id, token, options) => ipcRenderer.invoke('wfm:closeAuction', id, token, options),
  wfmCreateOrder: (data, token, options) => ipcRenderer.invoke('wfm:createOrder', data, token, options),
  wfmUpdateOrder: (id, patch, token, options) => ipcRenderer.invoke('wfm:updateOrder', id, patch, token, options),
  wfmDeleteOrder: (id, token, options) => ipcRenderer.invoke('wfm:deleteOrder', id, token, options),
  wfmCloseOrder: (id, quantity, token, options) => ipcRenderer.invoke('wfm:closeOrder', id, quantity, token, options),
  wfmRivenMarket: (options) => ipcRenderer.invoke('wfm:rivenMarket', options),
  wfmRivenAuctionSearch: (options) => ipcRenderer.invoke('wfm:rivenAuctionSearch', options),
  wfmCreateRivenAuction: (data, token, options) => ipcRenderer.invoke('wfm:createRivenAuction', data, token, options),
  wfmLichMarket: (kind) => ipcRenderer.invoke('wfm:lichMarket', kind),
  wfmLichAuctionSearch: (options) => ipcRenderer.invoke('wfm:lichAuctionSearch', options),
  wfmMe: (token) => ipcRenderer.invoke('wfm:me', token),
  wfmLogin: () => ipcRenderer.invoke('wfm:login'),
  wfmPrepareAuctionSession: (token) => ipcRenderer.invoke('wfm:prepareAuctionSession', token),
  wfmImage: (src) => ipcRenderer.invoke('wfm:image', src),
  wfmPresenceOpen: (token) => ipcRenderer.invoke('wfm:presenceOpen', token),
  wfmPresenceSend: (message) => ipcRenderer.invoke('wfm:presenceSend', message),
  wfmPresenceClose: () => ipcRenderer.invoke('wfm:presenceClose'),
  onWfmPresenceEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('wfm:presenceEvent', listener);
    return () => ipcRenderer.removeListener('wfm:presenceEvent', listener);
  },
  inventoryStatus: () => ipcRenderer.invoke('inventory:status'),
  inventoryLoad: () => ipcRenderer.invoke('inventory:load'),
  inventoryRefresh: () => ipcRenderer.invoke('inventory:refresh'),
  inventoryImport: () => ipcRenderer.invoke('inventory:import'),
  inventoryFavorite: (itemType) => ipcRenderer.invoke('inventory:favorite', itemType),
  inventoryIcon: (imageName) => ipcRenderer.invoke('inventory:icon', imageName),
  inventoryUpdateIcons: (force) => ipcRenderer.invoke('inventory:updateIcons', Boolean(force)),
  onInventoryIconUpdated: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('inventory:iconUpdated', listener);
    return () => ipcRenderer.removeListener('inventory:iconUpdated', listener);
  },
  inventoryPriceCache: () => ipcRenderer.invoke('inventory:priceCache'),
  inventoryReferenceSync: (force) => ipcRenderer.invoke('inventory:referenceSync', Boolean(force)),
  inventoryPrices: (slugs, force) => ipcRenderer.invoke('inventory:prices', slugs, force),
  inventoryRelicInfo: (itemType) => ipcRenderer.invoke('inventory:relicInfo', itemType),
  inventoryCatalogStatus: () => ipcRenderer.invoke('inventory:catalogStatus'),
  inventoryCheckCatalog: (force) => ipcRenderer.invoke('inventory:checkCatalog', Boolean(force)),
  onInventoryCatalogUpdated: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('inventory:catalogUpdated', listener);
    return () => ipcRenderer.removeListener('inventory:catalogUpdated', listener);
  },
  onInventoryPriceProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('inventory:priceProgress', listener);
    return () => ipcRenderer.removeListener('inventory:priceProgress', listener);
  },
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  appVersion: () => ipcRenderer.invoke('app:version'),
  checkUpdate: () => ipcRenderer.invoke('app:checkUpdate'),
  startUpdate: (idx) => ipcRenderer.invoke('update:start', idx),
  onUpdate: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('update:event', listener);
    return () => ipcRenderer.removeListener('update:event', listener);
  },
});
