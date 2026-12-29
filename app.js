// ---------- 窗口控制 ----------
document.getElementById('btnMin').addEventListener('click', () => window.winCtl?.min());
document.getElementById('btnClose').addEventListener('click', () => window.winCtl?.close());
const btnMaxEl = document.getElementById('btnMax');
const syncMaxButton = (isMax) => {
  if (!btnMaxEl) return;
  btnMaxEl.classList.toggle('is-max', Boolean(isMax));
  btnMaxEl.title = isMax ? '还原' : '最大化';
};
btnMaxEl?.addEventListener('click', () => window.winCtl?.max?.());
document.querySelector('.tb-drag')?.addEventListener('dblclick', () => window.winCtl?.max?.());
window.winCtl?.isMax?.().then(syncMaxButton).catch(() => {});
window.winCtl?.onMaxChange?.(syncMaxButton);

// ---------- 初始加载占位转为骨架屏 ----------
(() => {
  document.querySelectorAll('.empty').forEach((empty) => {
    const label = empty.querySelector(':scope > b');
    if (!label || label.textContent.trim() !== '加载中…') return;
    empty.classList.add('is-loading');
    label.remove();
    const lines = document.createElement('div');
    lines.className = 'skeleton-lines';
    for (let i = 0; i < 3; i += 1) {
      const line = document.createElement('span');
      line.className = 'skeleton-line';
      lines.appendChild(line);
    }
    empty.appendChild(lines);
  });
  document.querySelectorAll('.arb-sum-empty, .status-news-item').forEach((el) => {
    if (el.textContent.trim() !== '加载中…') return;
    el.classList.add('is-loading');
    const line = document.createElement('span');
    line.className = 'skeleton-line';
    el.textContent = '';
    el.appendChild(line);
  });
})();

// ---------- 顶部导航 ----------
const NAV_TITLE = { home: 'Warframe状态', followed: '关注', arbitration: '仲裁', wm: 'WM', voidTrader: '虚空商人', vaultTrader: 'Vault宝库', calendar: '日历', inventory: '我的库存', assistant: '库存经营助手', tools: '工具箱', settings: '设置' };
const navItems = [...document.querySelectorAll('.nav-item')];
const indicator = document.getElementById('navIndicator');
const sbTitle = document.getElementById('sbTitle');

function moveIndicator() {
  const active = document.querySelector('.nav-item.active');
  if (!active) {
    indicator.style.width = '0px';
    return;
  }
  indicator.style.left = `${active.offsetLeft}px`;
  indicator.style.width = `${active.offsetWidth}px`;
}

function switchView(view) {
  if (view === 'home') {
    homeFilter = 'all';
    const homeSection = document.getElementById('view-home');
    if (panelRow && homeSection && panelRow.parentElement !== homeSection) {
      homeSection.appendChild(panelRow);
    }
  }
  navItems.forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
  updateHomeSubnavActive();

  // 首页、分类页与仲裁页不显示侧边栏
  document.querySelector('.body').classList.toggle(
    'no-sidebar',
    view === 'home' || view === 'category' || view === 'followed' || view === 'arbitration'
      || view === 'voidTrader' || view === 'vaultTrader' || view === 'calendar' || view === 'inventory'
      || view === 'assistant',
  );
  const homeSubnavEl = document.getElementById('homeSubnav');
  if (homeSubnavEl) {
    homeSubnavEl.hidden = !(
      view === 'home' || view === 'category' || view === 'followed'
      || view === 'voidTrader' || view === 'vaultTrader' || view === 'calendar'
    );
  }
  const invSubnavEl = document.getElementById('invTabs');
  if (invSubnavEl) invSubnavEl.hidden = view !== 'inventory';
  const invStatbarEl = document.getElementById('invOverview');
  if (invStatbarEl) invStatbarEl.hidden = view !== 'inventory';
  if (view === 'home') {
    applyHomeFilter();
    renderFilteredFissures();
    layoutPanelMasonry();
  }
  if (view === 'followed') {
    applyHomeFilter();
    layoutPanelMasonry();
  }
  if (view === 'category') layoutPanelMasonry();
  if (view === 'arbitration') loadArbitrationPage();
  if (view === 'voidTrader') loadVoidTrader();
  if (view === 'vaultTrader') loadVaultTrader();
  if (view === 'calendar') loadCalendar();
  if (view === 'inventory') loadInventoryPage();
  if (view === 'assistant') {
    loadInventoryPage();
    renderInvAssistant();
  }
  if (view === 'wm') openWmPage(wmCurrentPage);
  if (view === 'tools') openToolRivenValues();
  if (view === 'settings') loadReferencePriceStatus();

  // 侧边选项栏跟随主视图切换
  document.querySelectorAll('.subgroup').forEach((g) => { g.hidden = g.dataset.sub !== view; });
  sbTitle.textContent = NAV_TITLE[view] || '';

  // 每组侧边栏默认回到第一项（WM 保留上次页面）
  const group = document.querySelector(`.subgroup[data-sub="${view}"]`);
  if (group && view !== 'wm') {
    const items = [...group.querySelectorAll('.sub-item')];
    items.forEach((it, i) => it.classList.toggle('active', i === 0));
  }
  moveIndicator();
}

navItems.forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));

// ---------- 侧边选项 ----------
document.querySelectorAll('.sub-item').forEach((item) => {
  item.addEventListener('click', () => {
    if (item.dataset.scroll) {
      document.getElementById(item.dataset.scroll)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (item.dataset.wmPage) {
      openWmPage(item.dataset.wmPage);
      return;
    }
    if (item.dataset.tool) {
      const items = [...item.closest('.subgroup').querySelectorAll('.sub-item')];
      items.forEach((it) => it.classList.toggle('active', it === item));
      openToolRivenValues();
      return;
    }
    const items = [...item.closest('.subgroup').querySelectorAll('.sub-item')];
    items.forEach((it) => it.classList.toggle('active', it === item));
  });
});

// ---------- 关于 ----------
document.getElementById('aboutVersions').textContent = `Electron ${window.versions?.electron || '—'} · Chromium ${window.versions?.chrome || '—'}`;
document.getElementById('aboutGithub')?.addEventListener('click', () => {
  window.api?.openExternal?.('https://github.com/XLoDream/XuanLuoWFTools');
});

// ---------- 应用更新 ----------
let updatePendingVersion = '';
let updatePendingSource = '';
let updateNoteSections = [];
let updateNoteSelect = null;

// 轻量 Markdown 渲染（标题、列表、粗体、行内代码、段落、分割线）
function renderUpdateMarkdown(src) {
  const text = String(src || '').replace(/\r\n/g, '\n');
  const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const inline = (s) => escapeHtml(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const lines = text.split('\n');
  let out = '';
  let inList = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    if (!line.trim()) {
      if (inList) { out += '</ul>'; inList = false; }
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      if (inList) { out += '</ul>'; inList = false; }
      const level = h[1].length;
      out += `<h${level}>${inline(h[2])}</h${level}>`;
      continue;
    }
    if (line.trim() === '---' || line.trim() === '***') {
      if (inList) { out += '</ul>'; inList = false; }
      out += '<hr>';
      continue;
    }
    const li = line.match(/^[-*+]\s+(.*)$/);
    if (li) {
      if (!inList) { out += '<ul>'; inList = true; }
      out += `<li>${inline(li[1])}</li>`;
      continue;
    }
    if (inList) { out += '</ul>'; inList = false; }
    out += `<p>${inline(line)}</p>`;
  }
  if (inList) out += '</ul>';
  return out;
}

function showUpdateNotes(notes) {
  const notesEl = document.getElementById('updateNotes');
  const tabsEl = document.getElementById('updateVerTabs');
  updateNoteSections = [];
  updateNoteSelect = null;
  if (tabsEl) { tabsEl.hidden = true; tabsEl.innerHTML = ''; }
  if (!notes || !notesEl) { if (notesEl) notesEl.hidden = true; return; }
  // 按顶层「# vX.Y.Z 更新公告」标题拆分；「## 小节」保留在正文内
  const parts = String(notes).split(/^(?=# )/m).filter((s) => /^# /.test(s));
  if (parts.length > 1) {
    updateNoteSections = parts.map((s) => {
      const nl = s.indexOf('\n');
      const head = nl < 0 ? s : s.slice(0, nl);
      const title = (head.match(/v?\d+(?:\.\d+)+/) || [head.replace(/^#\s*/, '')])[0];
      const body = nl < 0 ? '' : s.slice(nl + 1).replace(/^\s*---\s*$/gm, '').trim();
      return { title, body };
    });
    tabsEl.hidden = false;
    tabsEl.innerHTML = updateNoteSections
      .map((s, i) => `<button class="ver-tab${i === 0 ? ' active' : ''}" data-i="${i}">${s.title}</button>`)
      .join('');
    updateNoteSelect = (i) => {
      tabsEl.querySelectorAll('.ver-tab').forEach((b, j) => b.classList.toggle('active', j === i));
      notesEl.hidden = false;
      notesEl.innerHTML = renderUpdateMarkdown(updateNoteSections[i].body || `# ${updateNoteSections[i].title}`);
      notesEl.scrollTop = 0;
    };
    updateNoteSelect(0);
    return;
  }
  notesEl.hidden = false;
  notesEl.innerHTML = renderUpdateMarkdown(notes);
}

function setUpdateState(state, d = {}) {
  const mask = document.getElementById('updateMask');
  const icon = document.getElementById('updateIcon');
  const title = document.getElementById('updateTitle');
  const desc = document.getElementById('updateDesc');
  const progress = document.getElementById('updateProgress');
  const sourcesEl = document.getElementById('updateSources');
  const notesEl = document.getElementById('updateNotes');
  const tabsEl = document.getElementById('updateVerTabs');
  const actions = document.getElementById('updateActions');
  if (!mask) return;
  mask.hidden = false;
  if (icon) icon.dataset.state = state;
  if (progress) progress.hidden = true;
  if (sourcesEl) sourcesEl.hidden = true;
  if (notesEl) notesEl.hidden = true;
  if (tabsEl) { tabsEl.hidden = true; tabsEl.innerHTML = ''; updateNoteSelect = null; }
  if (actions) actions.innerHTML = '';

  if (state === 'checking') {
    if (title) title.textContent = '正在检查更新';
    if (desc) desc.textContent = '正在连接 GitHub Releases…';
    return;
  }
  if (state === 'latest') {
    if (title) title.textContent = '已是最新版本';
    if (desc) desc.textContent = `当前版本 v${d.version || ''}，可切换版本查看更新内容`;
    showUpdateNotes(d.notes);
    if (actions) actions.innerHTML = '<button class="btn-sm primary" data-act="closeUpdate">完成</button>';
    return;
  }
  if (state === 'available') {
    if (title) title.textContent = `发现新版本 v${d.version || ''}`;
    if (desc) desc.textContent = '选择下载源后开始更新，下载完成将自动重启安装';
    showUpdateNotes(d.notes);
    const sources = d.sources || [];
    if (sources.length && sourcesEl) {
      sourcesEl.hidden = false;
      const defaultIdx = sources.findIndex((s) => s.name === 'gh-proxy.com');
      const picked = defaultIdx >= 0 ? defaultIdx : 0;
      sourcesEl.innerHTML = sources
        .map((s) => `<label class="update-source"><input type="radio" name="updSource" value="${s.index}"${s.index === picked ? ' checked' : ''}><span>${s.name}</span></label>`)
        .join('');
    }
    if (actions) {
      actions.innerHTML = '<button class="btn-sm primary" data-act="startUpdate">立即更新</button>'
        + '<button class="btn-sm" data-act="closeUpdate">稍后</button>';
    }
    return;
  }
  if (state === 'downloading') {
    if (title) title.textContent = `正在下载 v${d.version || ''}`;
    if (desc) {
      desc.textContent = d.source
        ? `下载源：${d.source}，完成后将自动重启安装`
        : '正在下载新版本，完成后将自动重启安装';
    }
    if (progress) progress.hidden = false;
    const pct = Math.max(0, Math.min(100, d.percent || 0));
    const fill = document.getElementById('updateProgressFill');
    const text = document.getElementById('updateProgressText');
    if (fill) fill.style.width = `${pct}%`;
    if (text) text.textContent = `${pct}%`;
    if (actions) actions.innerHTML = '<button class="btn-sm" data-act="closeUpdate">后台下载</button>';
    return;
  }
  if (state === 'downloaded') {
    if (title) title.textContent = `v${d.version || ''} 下载完成`;
    if (desc) desc.textContent = '正在自动重启并安装，请稍候…';
    if (actions) actions.innerHTML = '<button class="btn-sm" data-act="closeUpdate">关闭</button>';
    return;
  }
  if (state === 'error') {
    if (title) title.textContent = '更新失败';
    if (desc) desc.textContent = d.message || '请稍后重试';
    if (actions) actions.innerHTML = '<button class="btn-sm" data-act="closeUpdate">关闭</button>';
  }
}

function closeUpdateDialog() {
  const mask = document.getElementById('updateMask');
  if (mask) mask.hidden = true;
}

async function startUpdate() {
  const picked = document.querySelector('#updateSources input[name="updSource"]:checked');
  const idx = picked ? Number(picked.value) : 0;
  updatePendingSource = picked ? picked.parentElement.textContent.trim() : '';
  setUpdateState('downloading', { version: updatePendingVersion, percent: 0, source: updatePendingSource });
  const r = await window.api?.startUpdate?.(idx);
  if (!r?.ok) setUpdateState('error', { message: r?.error || '下载失败，请换个下载源重试' });
}

async function checkUpdateManual() {
  if (!window.api?.checkUpdate) return;
  setUpdateState('checking');
  const r = await window.api.checkUpdate();
  if (r?.status === 'dev') {
    closeUpdateDialog();
    showToast('开发环境不检查更新');
    return;
  }
  if (r?.status === 'error') {
    setUpdateState('error', { message: r.error || '检查更新失败' });
    return;
  }
  if (r?.downloaded) {
    setUpdateState('downloaded', { version: r.latest });
    return;
  }
  if (r?.latest && r.latest !== r.current) {
    setUpdateState('available', { version: r.latest, notes: r.notes, sources: r.sources });
    return;
  }
  setUpdateState('latest', { version: r?.current || '', notes: r?.notes || '' });
}

document.getElementById('btnCheckUpdate')?.addEventListener('click', checkUpdateManual);
document.getElementById('updateMask')?.addEventListener('click', (event) => {
  if (event.target.id === 'updateMask') closeUpdateDialog();
});
document.getElementById('updateActions')?.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-act]');
  if (!btn) return;
  if (btn.dataset.act === 'closeUpdate') closeUpdateDialog();
  if (btn.dataset.act === 'startUpdate') startUpdate();
});
document.getElementById('updateVerTabs')?.addEventListener('click', (event) => {
  const tab = event.target.closest('.ver-tab');
  if (tab && updateNoteSelect) updateNoteSelect(Number(tab.dataset.i));
});

window.api?.appVersion?.().then((version) => {
  const el = document.getElementById('aboutVersion');
  if (el) el.textContent = version ? `v${version}` : '—';
});

window.api?.onUpdate?.((event) => {
  if (event.type === 'available') {
    updatePendingVersion = event.version;
    setUpdateState('available', { version: event.version, notes: event.notes, sources: event.sources });
  } else if (event.type === 'source') {
    updatePendingSource = event.name || '';
  } else if (event.type === 'progress') {
    const mask = document.getElementById('updateMask');
    if (mask && !mask.hidden) {
      setUpdateState('downloading', { version: updatePendingVersion, percent: event.percent, source: updatePendingSource });
    }
  } else if (event.type === 'downloaded') {
    updatePendingVersion = event.version;
    setUpdateState('downloaded', { version: event.version });
  } else if (event.type === 'error') {
    setUpdateState('error', { message: event.message });
  }
});

// ---------- 数据目录 ----------
const dataDirEl = document.getElementById('dataDirPath');
dataDirEl.title = '加载中…';
window.api?.dataDir().then((dir) => {
  dataDirEl.textContent = dir;
  dataDirEl.title = dir;
});
document.getElementById('btnOpenDataDir').addEventListener('click', () => window.api?.openDataDir());

// ---------- 参考价格刷新 ----------
const refPriceStatusEl = document.getElementById('referencePriceStatus');
const btnRefreshRefPrices = document.getElementById('btnRefreshReferencePrices');
let refPriceRefreshing = false;

function formatReferenceStatus(status) {
  if (!status || !status.available) {
    return '尚未同步参考价快照，点击「刷新参考价」从 wm-reference-prices 获取。';
  }
  const fetchedAt = Number(status.fetchedAt) || 0;
  const timeText = fetchedAt
    ? new Date(fetchedAt).toLocaleString('zh-CN', { hour12: false })
    : '未知时间';
  const age = fetchedAt ? invFormatAge(Date.now() - fetchedAt) : '';
  const staleText = status.stale ? '（已超过 5 小时，建议刷新）' : '';
  return `当前快照：${status.count || 0} 条价格 · 快照时间 ${timeText}${age ? `（${age}）` : ''}${staleText}`;
}

function updateReferencePriceStatus(status) {
  if (!refPriceStatusEl) return;
  refPriceStatusEl.textContent = formatReferenceStatus(status === undefined ? invState.reference : status);
}

function setReferencePriceBtnBusy(busy) {
  refPriceRefreshing = busy;
  if (!btnRefreshRefPrices) return;
  btnRefreshRefPrices.disabled = busy;
  btnRefreshRefPrices.textContent = busy ? '刷新中…' : '刷新参考价';
}

async function loadReferencePriceStatus() {
  updateReferencePriceStatus(invState.reference);
  try {
    const cached = await window.api?.inventoryPriceCache?.();
    if (cached?.reference) {
      invState.reference = cached.reference;
      updateReferencePriceStatus(cached.reference);
    }
  } catch {
    // 忽略读取状态异常
  }
}

btnRefreshRefPrices?.addEventListener('click', async () => {
  if (refPriceRefreshing) return;
  if (!window.api?.inventoryReferenceSync) {
    showToast('当前版本不支持刷新参考价', 'error');
    return;
  }
  setReferencePriceBtnBusy(true);
  if (refPriceStatusEl) refPriceStatusEl.textContent = '正在从 wm-reference-prices 同步最新参考价快照…';
  try {
    const res = await window.api.inventoryReferenceSync(true);
    if (res?.reference) {
      invState.reference = res.reference;
      invState.referenceSyncedAt = Date.now();
    }
    if (res?.cache?.items) invState.prices = invMergePrices(invState.prices, res.cache.items);
    updateReferencePriceStatus(res?.reference || invState.reference);
    if (res?.ok) {
      showToast(
        res.updated ? `参考价已刷新（共 ${res.reference?.count || 0} 条）` : '参考价已是最新快照',
        'success',
      );
    } else {
      showToast('刷新参考价失败，请检查网络后重试', 'error');
    }
  } catch (err) {
    updateReferencePriceStatus(invState.reference);
    showToast(`刷新参考价失败：${err?.message || '网络异常'}`, 'error');
  } finally {
    setReferencePriceBtnBusy(false);
  }
});

// ---------- 底部状态栏新闻 ----------
const newsViewportEl = document.getElementById('newsList');

const NEWS_LIMIT = 5;

function createNewsItem(item) {
  const row = document.createElement('div');
  row.className = 'status-news-item';
  row.textContent = item.message || item.translations?.zh;
  return row;
}

function renderNews(news) {
  const items = (news || [])
    .filter((n) => n && (n.message || n.translations?.zh))
    .slice(0, NEWS_LIMIT);
  newsViewportEl.textContent = '';

  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'status-news-item';
    empty.textContent = '暂无新闻';
    newsViewportEl.appendChild(empty);
    return;
  }

  if (items.length === 1) {
    newsViewportEl.appendChild(createNewsItem(items[0]));
    return;
  }

  // 克隆一份用于无缝循环滚动
  const track = document.createElement('div');
  track.className = 'status-news-track';
  track.style.animationDuration = `${items.length * 5}s`;
  for (let i = 0; i < 2; i++) {
    const group = document.createElement('div');
    group.className = 'status-news-group';
    items.forEach((item) => group.appendChild(createNewsItem(item)));
    track.appendChild(group);
  }
  newsViewportEl.appendChild(track);
}

async function loadNews() {
  try {
    const news = await window.api?.news();
    renderNews(news);
  } catch {
    newsViewportEl.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'status-news-item';
    empty.textContent = '新闻加载失败';
    newsViewportEl.appendChild(empty);
  }
}

// ---------- 首页活动 ----------
const eventListEl = document.getElementById('eventList');

function formatEventTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getFullYear() <= 1970) return '';
  return d.toLocaleString('zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function createEventCard(ev) {
  const card = document.createElement('div');
  card.className = 'event-card';

  const head = document.createElement('div');
  head.className = 'event-head';
  const title = document.createElement('b');
  title.className = 'event-title';
  title.textContent = ev.description || ev.tag || '事件';
  head.appendChild(title);
  const timeText = formatEventTime(ev.expiry);
  if (timeText) {
    const time = document.createElement('span');
    time.className = 'event-time';
    time.textContent = `截止 ${timeText}`;
    head.appendChild(time);
  }
  card.appendChild(head);

  let percent = null;
  let percentText = '';
  if (typeof ev.maximumScore === 'number' && ev.maximumScore > 0 && typeof ev.currentScore === 'number') {
    percent = Math.max(0, Math.min(100, (ev.currentScore / ev.maximumScore) * 100));
    percentText = `${ev.currentScore} / ${ev.maximumScore}`;
  } else if (typeof ev.health === 'number') {
    percent = Math.max(0, Math.min(100, ev.health));
    percentText = `${Math.round(ev.health)}%`;
  }
  if (percent !== null) {
    const prog = document.createElement('div');
    prog.className = 'event-progress';
    const bar = document.createElement('div');
    bar.className = 'event-progress-bar';
    const fill = document.createElement('div');
    fill.className = 'event-progress-fill';
    fill.style.width = `${percent}%`;
    bar.appendChild(fill);
    const label = document.createElement('span');
    label.className = 'event-progress-text';
    label.textContent = percentText;
    prog.appendChild(bar);
    prog.appendChild(label);
    card.appendChild(prog);
  }

  if (ev.node) {
    const meta = document.createElement('div');
    meta.className = 'event-meta';
    meta.textContent = ev.node;
    card.appendChild(meta);
  }

  return card;
}

function renderEvents(events) {
  const items = (events || []).filter((ev) => !isExpired(ev.expiry));
  eventListEl.textContent = '';

  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无活动';
    empty.appendChild(b);
    eventListEl.appendChild(empty);
    return;
  }

  items.forEach((ev) => eventListEl.appendChild(createEventCard(ev)));
}

async function loadEvents() {
  try {
    const events = await window.api?.events();
    renderEvents(events);
  } catch {
    eventListEl.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '活动加载失败';
    empty.appendChild(b);
    eventListEl.appendChild(empty);
  }
}

// ---------- 信条 / 终幕武器商店 ----------
const tenetStoreListEl = document.getElementById('tenetStoreList');
const codaStoreListEl = document.getElementById('codaStoreList');
const tenetStoreResetEl = document.getElementById('tenetStoreReset');
const codaStoreResetEl = document.getElementById('codaStoreReset');

const WEAPON_ELEMENT_FALLBACK_ZH = {
  Heat: '火焰',
  Cold: '冰冻',
  Electricity: '电击',
  Toxin: '毒素',
  Magnetic: '磁力',
  Radiation: '辐射',
  Impact: '冲击',
  Puncture: '穿刺',
  Slash: '切割',
  Viral: '病毒',
  Corrosive: '腐蚀',
  Gas: '毒气',
  Blast: '爆炸',
  Void: '虚空',
};

const WEAPON_ELEMENT_ICONS = {
  Impact: 'ImpactSymbol.png',
  Cold: 'ColdSymbol.png',
  Magnetic: 'MagneticSymbol.png',
  Radiation: 'RadiationSymbol.png',
  Toxin: 'ToxinSymbol.png',
  Heat: 'HeatSymbol.png',
  Electricity: 'ElectricitySymbol.png',
};

function updateWeaponStoreReset(resetEl, store, prefix = '') {
  if (!resetEl) return;
  resetEl.textContent = '';
  if (!store) {
    resetEl.title = '';
    return;
  }
  if (prefix) resetEl.appendChild(document.createTextNode(prefix));
  if (store.resetsAt) {
    if (prefix) resetEl.appendChild(document.createTextNode(' · '));
    resetEl.appendChild(document.createTextNode('刷新 '));
    const cd = document.createElement('span');
    cd.dataset.localCountdown = store.resetsAt;
    cd.textContent = formatRemaining(store.resetsAt, true);
    resetEl.appendChild(cd);
    resetEl.title = `下次轮换：${new Date(store.resetsAt).toLocaleString('zh-CN', { hour12: false })}`;
  } else {
    resetEl.title = '';
  }
  if (store.expired) resetEl.appendChild(document.createTextNode(' · 已过期'));
}

function createWeaponStoreCard(offer) {
  const row = document.createElement('div');
  row.className = 'weapon-store-item';

  const name = document.createElement('span');
  name.className = 'weapon-store-name';
  name.textContent = offer?.zh || offer?.en || '未知武器';
  if (offer?.en) name.title = `${name.textContent}（${offer.en}）`;
  row.appendChild(name);

  const bonusWrap = document.createElement('span');
  bonusWrap.className = 'weapon-store-bonus';

  const element = String(offer?.element || '').trim();
  const elementZh = offer?.elementZh || WEAPON_ELEMENT_FALLBACK_ZH[element] || element;
  if (element || elementZh) {
    const elementEl = document.createElement('span');
    elementEl.className = 'weapon-store-element';
    elementEl.title = element ? `元素：${elementZh}（${element}）` : '';
    const iconFile = WEAPON_ELEMENT_ICONS[element];
    if (iconFile) {
      const img = document.createElement('img');
      img.className = 'weapon-store-element-icon';
      img.src = `assets/elements/${iconFile}`;
      img.alt = '';
      img.width = 16;
      img.height = 16;
      img.decoding = 'async';
      elementEl.appendChild(img);
    }
    const text = document.createElement('span');
    text.className = 'weapon-store-element-text';
    text.textContent = elementZh || element;
    elementEl.appendChild(text);
    bonusWrap.appendChild(elementEl);
  }

  const bonus = Number(offer?.bonus);
  if (Number.isFinite(bonus)) {
    const percent = document.createElement('span');
    percent.className = 'weapon-store-percent';
    percent.textContent = `${bonus.toFixed(1)}%`;
    bonusWrap.appendChild(percent);
  }
  row.appendChild(bonusWrap);
  return row;
}

function renderWeaponStoreList(listEl, resetEl, store, { prefix = '', emptyTitle = '暂无轮换武器', failed = false } = {}) {
  if (!listEl) return;
  updateWeaponStoreReset(resetEl, store, prefix);
  listEl.textContent = '';
  const offers = Array.isArray(store?.offers) ? store.offers : [];
  if (!offers.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = failed ? '武器商店加载失败' : emptyTitle;
    empty.appendChild(b);
    listEl.appendChild(empty);
    return;
  }
  offers.forEach((offer) => listEl.appendChild(createWeaponStoreCard(offer)));
}

function renderWeaponStores(payload, { failed = false } = {}) {
  const data = payload?.data || {};
  renderWeaponStoreList(tenetStoreListEl, tenetStoreResetEl, data.tenet, {
    emptyTitle: '暂无信条轮换信息',
    failed,
  });
  const codaPrefix = data.coda?.batch ? `批次 ${data.coda.batch}` : '';
  renderWeaponStoreList(codaStoreListEl, codaStoreResetEl, data.coda, {
    prefix: codaPrefix,
    emptyTitle: '暂无终幕轮换信息',
    failed,
  });
  scheduleMasonryLayout();
}

async function loadWeaponStores(force = false) {
  try {
    const payload = await window.api?.weaponStores?.(force);
    renderWeaponStores(payload && payload.data ? payload : null);
  } catch {
    renderWeaponStores(null, { failed: true });
  }
}

// ---------- 首页警报 ----------
const alertListEl = document.getElementById('alertList');

const REWARD_TERMS_ZH = {
  Systems: '系统',
  Chassis: '机体',
  Neuroptics: '头部神经元',
  Blueprint: '蓝图',
};

// 参考 warframe-nexus：官方世界状态会把部分奖励暴露为开发者内部标签，
// 需先映射为官方本地化表中的英文名才能查到中文
const OFFICIAL_REWARD_LABELS = new Map([
  ['christmas scene', 'Festive Interior Decorations'],
  ['h m syndicate medallion a', 'Coleoptera Lashalus'],
  ['h m syndicate medallion b', 'Coprophage Feaster'],
  ['h m syndicate medallion c', 'Blattodea Skitter'],
  ['h m syndicate medallion d', 'Mantodea Imperatrix'],
  ['h m syndicate medallion e', 'Apexis Gouger'],
  ['h m syndicate medallion f', 'Vespidae Lashalus'],
  ['tau perita resource uncommon', 'Distilled Lashali'],
  ['tau perita resource rare', 'Anarch Inductor'],
  ['tau perita resource uncommon container', 'Lashali Essence'],
]);

function normalizeRewardKey(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’‘`´]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function internalNameZh(uniqueName) {
  if (!uniqueName || !itemInternalNameIndex?.size) return '';
  const leaf = String(uniqueName).split('/').filter(Boolean).pop() || '';
  const id = leaf.replace(/[^A-Za-z0-9_']/g, '').toLowerCase();
  return id ? (itemInternalNameIndex.get(id) || '') : '';
}

function localizeRewardName(name) {
  return name.replace(/\b(Systems|Chassis|Neuroptics|Blueprint)\b/g, (m) => REWARD_TERMS_ZH[m]);
}

function localizeRewardItem(raw, uniqueName = '') {
  let text = String(raw ?? '').trim();
  if (uniqueName) {
    const zh = internalNameZh(uniqueName);
    if (zh) return zh;
  }
  if (!text) return '';
  if (/[\u4e00-\u9fff]/.test(text)) return text;
  const official = OFFICIAL_REWARD_LABELS.get(normalizeRewardKey(text));
  if (official) text = official;
  if (/[\u4e00-\u9fff]/.test(text)) return text;
  const key = normalizeRewardKey(text);
  const zh = itemNameIndex?.get(key) || itemNameIndex?.get(key.replace(/[.!?]+$/, ''));
  if (zh) return zh;
  return localizeRewardName(text);
}

function createAlertCard(alert) {
  const card = document.createElement('div');
  card.className = 'event-card alert-card';
  const m = alert.mission || {};

  const head = document.createElement('div');
  head.className = 'event-head';
  const title = document.createElement('b');
  title.className = 'event-title';
  title.textContent = [localizeMissionType(m.type, m.missionTypeKey), localizeWorldNode(m.node)].filter(Boolean).join(' · ') || alert.tag || '警报';
  head.appendChild(title);
  if (alert.expiry) {
    const time = document.createElement('span');
    time.className = 'event-time';
    const cd = document.createElement('span');
    cd.dataset.countdown = alert.expiry;
    cd.textContent = formatRemaining(alert.expiry);
    time.appendChild(cd);
    head.appendChild(time);
  }
  card.appendChild(head);

  const reward = m.reward || {};
  const toRewardText = (name, count) => {
    const label = String(name || '').trim();
    if (!label) return '';
    return Number(count) > 1 ? `${count} × ${label}` : label;
  };
  const counted = (reward.countedItems || [])
    .map((c) => toRewardText(localizeRewardItem(c?.key || c?.type, c?.uniqueName), c?.count))
    .filter(Boolean);
  const plain = (reward.items || [])
    .map((name) => toRewardText(localizeRewardItem(name), 1))
    .filter(Boolean);
  const names = counted.length ? counted : plain;
  const parts = [...new Set(names)];
  if (reward.credits > 0) parts.push(`${reward.credits} 星币`);
  if (parts.length) {
    const rewardEl = document.createElement('div');
    rewardEl.className = 'event-meta';
    rewardEl.textContent = `奖励：${parts.join('、')}`;
    card.appendChild(rewardEl);
  }

  return card;
}

function renderAlerts(alerts) {
  const items = (alerts || []).filter((a) => !isExpired(a.expiry));
  alertListEl.textContent = '';

  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无警报';
    empty.appendChild(b);
    alertListEl.appendChild(empty);
    return;
  }

  items.forEach((alert) => alertListEl.appendChild(createAlertCard(alert)));
}

async function loadAlerts() {
  try {
    const alerts = await window.api?.alerts();
    renderAlerts(alerts);
  } catch {
    alertListEl.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '警报加载失败';
    empty.appendChild(b);
    alertListEl.appendChild(empty);
  }
}

// ---------- 首页突击 ----------
const sortieListEl = document.getElementById('dailySortieList');

function createSortieCard(sortie) {
  const card = document.createElement('div');
  card.className = 'event-card sortie-card';

  const head = document.createElement('div');
  head.className = 'event-head';
  const title = document.createElement('b');
  title.className = 'event-title';
  title.textContent = '每日突击';
  head.appendChild(title);
  const timeText = formatEventTime(sortie.expiry);
  if (timeText) {
    const time = document.createElement('span');
    time.className = 'event-time';
    time.textContent = `截止 ${timeText}`;
    head.appendChild(time);
  }
  card.appendChild(head);

  (sortie.variants || []).forEach((v, i) => {
    const row = document.createElement('div');
    row.className = 'sortie-row';
    const stage = document.createElement('span');
    stage.className = 'sortie-stage';
    stage.textContent = `${i + 1}`;
    row.appendChild(stage);
    const text = document.createElement('span');
    text.className = 'sortie-text';
    text.textContent = [localizeMissionType(v.missionType, v.missionTypeKey), v.node, v.modifier].filter(Boolean).join(' · ');
    text.title = v.modifierDescription || text.textContent;
    row.appendChild(text);
    card.appendChild(row);
  });

  const metaText = [sortie.boss && `Boss：${sortie.boss}`, sortie.faction].filter(Boolean).join(' · ');
  if (metaText) {
    const meta = document.createElement('div');
    meta.className = 'sortie-meta';
    meta.textContent = metaText;
    card.appendChild(meta);
  }

  return card;
}

function renderSortie(sortie) {
  sortieListEl.textContent = '';
  const variants = sortie?.variants || [];

  if (!sortie || !variants.length || isExpired(sortie.expiry)) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无突击';
    empty.appendChild(b);
    sortieListEl.appendChild(empty);
    return;
  }

  sortieListEl.appendChild(createSortieCard(sortie));
}

async function loadSortie() {
  try {
    const sortie = await window.api?.sortie();
    renderSortie(sortie);
  } catch {
    sortieListEl.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '突击加载失败';
    empty.appendChild(b);
    sortieListEl.appendChild(empty);
  }
}

// ---------- 首页执刑官突击 ----------
const archonListEl = document.getElementById('archonList');

function createArchonCard(archon) {
  const card = document.createElement('div');
  card.className = 'event-card sortie-card';

  const head = document.createElement('div');
  head.className = 'event-head';
  const title = document.createElement('b');
  title.className = 'event-title';
  title.textContent = '每周执刑官突击';
  head.appendChild(title);
  const timeText = formatEventTime(archon.expiry);
  if (timeText) {
    const time = document.createElement('span');
    time.className = 'event-time';
    time.textContent = `截止 ${timeText}`;
    head.appendChild(time);
  }
  card.appendChild(head);

  (archon.missions || []).forEach((m, i) => {
    const row = document.createElement('div');
    row.className = 'sortie-row';
    const stage = document.createElement('span');
    stage.className = 'sortie-stage';
    stage.textContent = `${i + 1}`;
    row.appendChild(stage);
    const text = document.createElement('span');
    text.className = 'sortie-text';
    text.textContent = [localizeMissionType(m.type, m.typeKey), m.node].filter(Boolean).join(' · ');
    row.appendChild(text);
    card.appendChild(row);
  });

  const metaText = [archon.boss && `Boss：${archon.boss}`, archon.faction].filter(Boolean).join(' · ');
  if (metaText) {
    const meta = document.createElement('div');
    meta.className = 'sortie-meta';
    meta.textContent = metaText;
    card.appendChild(meta);
  }

  return card;
}

function renderArchonHunt(archon) {
  archonListEl.textContent = '';
  const missions = archon?.missions || [];

  if (!archon || !missions.length || isExpired(archon.expiry)) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无执刑官突击';
    empty.appendChild(b);
    archonListEl.appendChild(empty);
    return;
  }

  archonListEl.appendChild(createArchonCard(archon));
}

async function loadArchonHunt() {
  try {
    const archon = await window.api?.archonHunt();
    renderArchonHunt(archon);
  } catch {
    archonListEl.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '执刑官突击加载失败';
    empty.appendChild(b);
    archonListEl.appendChild(empty);
  }
}

// ---------- 首页其余数据 ----------
function createMiniCard(title, sub, expiry, inline) {
  const card = document.createElement('div');
  card.className = 'mini-card';
  const t = document.createElement('div');
  t.className = 'mini-title';
  const createCountdown = () => {
    const cd = document.createElement('span');
    cd.dataset.countdown = expiry;
    cd.textContent = formatRemaining(expiry);
    return cd;
  };
  if (inline) {
    t.classList.add('inline');
    const text = document.createElement('span');
    text.className = 'mini-title-text';
    text.textContent = title;
    t.appendChild(text);
    if (expiry) t.appendChild(createCountdown());
    card.appendChild(t);
    return card;
  }
  t.textContent = title;
  card.appendChild(t);
  if (sub || expiry) {
    const s = document.createElement('div');
    s.className = 'mini-sub';
    if (sub) s.appendChild(document.createTextNode(expiry ? `${sub} · ` : sub));
    if (expiry) s.appendChild(createCountdown());
    card.appendChild(s);
  }
  return card;
}

// ---------- 任务类型 / 节点名自动汉化 ----------
const MISSION_TYPE_ZH = {
  capture: '捕获',
  exterminate: '歼灭',
  survival: '生存',
  defense: '防御',
  interception: '拦截',
  extermination: '歼灭',
  defection: '叛逃',
  'infested salvage': 'INFESTED 资源回收',
  recovery: '回收',
  pursuit: '追击',
  salvage: '打捞',
  'mobile defense': '移动防御',
  mobiledefense: '移动防御',
  rescue: '救援',
  spy: '间谍',
  sabotage: '破坏',
  excavation: '挖掘',
  disruption: '中断',
  assassination: '刺杀',
  hijack: '劫持',
  assault: '强袭',
  skirmish: '遭遇战',
  rush: '冲刺',
  'void flood': '虚空洪流',
  voidflood: '虚空洪流',
  'void cascade': '虚空覆涌',
  voidcascade: '虚空覆涌',
  orphix: '奥菲克斯',
  alchemy: '元素转换',
  'mirror defense': '镜像防御',
  eidelonhunt: '夜灵狩猎',
  hunt: '狩猎',
  'legacyte harvest': '传承种收割',
  ascension: '扬升',
  hive: '清巢',
  'free roam': '自由漫游',
  conclave: '武形秘仪',
  'void armageddon': '虚空决战',
  descent: '沉沦之地',
  'endless duviri': '无尽回廊',
  'sanctuary onslaught': '圣殿突袭',
  'offering defense': '祈运坛防御',
  vaults: '衰退室',
  'dark sector': '黑暗地带战争',
  rathuum: '竞技场',
  junction: '星际航道结合点',
  pvpve: '对战',
  'tau war': '佩里塔叛乱',
  'paint flood': 'Follie 的狩猎',
  racket: '黑产',
  mayhem: '作乱',
  convoy: '护送车队',
  'convoy defense': '护送车队',
};

const NODE_REGION_ZH = {
  perita: '佩里塔',
};

let TERMS = null;
let missionTypeIndex = null;
let nodeIndex = null;
let regionIndex = null;
let factionIndex = null;
let bountyIndex = null;
let syndicateIndex = null;
let itemNameIndex = null;
let itemInternalNameIndex = null;

function normalizeMissionKey(s) {
  return String(s || '').toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeBountyKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildTermIndex() {
  missionTypeIndex = new Map();
  nodeIndex = new Map();
  regionIndex = new Map();
  factionIndex = new Map();
  bountyIndex = new Map();
  syndicateIndex = new Map();
  itemNameIndex = new Map();
  itemInternalNameIndex = new Map();
  if (!TERMS) return;
  for (const [id, zh] of Object.entries(TERMS.internalNames || {})) {
    if (typeof zh !== 'string' || !zh) continue;
    const key = String(id).trim().toLowerCase();
    if (key && !itemInternalNameIndex.has(key)) itemInternalNameIndex.set(key, zh);
  }
  for (const group of Object.values(TERMS)) {
    if (!group || typeof group !== 'object' || Array.isArray(group)) continue;
    for (const [en, zh] of Object.entries(group)) {
      if (typeof zh !== 'string' || !zh) continue;
      const key = String(en).trim().toLowerCase();
      if (key && /[\u4e00-\u9fff]/.test(zh) && !itemNameIndex.has(key)) {
        itemNameIndex.set(key, zh);
      }
    }
  }
  const add = (map, key, val, normalize = normalizeMissionKey) => {
    const k = normalize(key);
    if (k && val && typeof val === 'string') map.set(k, val);
  };
  for (const [en, zh] of Object.entries(TERMS.missionTypes || {})) {
    add(missionTypeIndex, en, zh);
    if (/^mt[_\s]/i.test(en)) add(missionTypeIndex, en.replace(/^mt[_\s]+/i, ''), zh);
  }
  for (const [en, zh] of Object.entries(TERMS.nodes || {})) add(nodeIndex, en, zh);
  for (const [en, zh] of Object.entries(TERMS.regions || {})) add(regionIndex, en, zh);
  for (const [en, zh] of Object.entries(TERMS.factions || {})) add(factionIndex, en, zh);
  // 赏金任务名称：bountyTypes 优先，strings 兜底
  for (const [en, zh] of Object.entries(TERMS.strings || {})) add(bountyIndex, en, zh, normalizeBountyKey);
  for (const [en, zh] of Object.entries(TERMS.bountyTypes || {})) add(bountyIndex, en, zh, normalizeBountyKey);
  for (const [en, zh] of Object.entries(TERMS.syndicates || {})) add(syndicateIndex, en, zh);
}

async function loadTerms() {
  try {
    TERMS = (await window.api?.terms?.()) || null;
  } catch {
    TERMS = null;
  }
  buildTermIndex();
}

function localizeMissionType(type, key) {
  if (!type) return '';
  if (/[\u4e00-\u9fff]/.test(type)) return type;
  for (const candidate of [type, key]) {
    const k = normalizeMissionKey(candidate);
    if (!k) continue;
    const compact = k.replace(/\s+/g, '');
    const zh =
      missionTypeIndex?.get(k) ||
      missionTypeIndex?.get(compact) ||
      MISSION_TYPE_ZH[k] ||
      MISSION_TYPE_ZH[compact];
    if (zh) return zh;
  }
  return type;
}

function localizeNodePart(text, index) {
  const zh = index?.get(normalizeMissionKey(text));
  return zh || text;
}

function localizeFaction(name) {
  if (!name) return '';
  if (/[\u4e00-\u9fff]/.test(name)) return name;
  return factionIndex?.get(normalizeMissionKey(name)) || name;
}

const SYNDICATE_JOB_ZH = {
  'sabotage bounty': '破坏赏金',
};

function localizeSyndicateJob(type) {
  if (!type) return '';
  if (/[\u4e00-\u9fff]/.test(type)) return type;
  const chamber = type.match(/^Isolation Vault Chamber\s+([A-Za-z])$/i);
  if (chamber) return `隔离库 ${chamber[1].toUpperCase()} 区`;
  const k = normalizeBountyKey(type);
  return bountyIndex?.get(k) || SYNDICATE_JOB_ZH[k] || type;
}

function localizeSyndicate(name, key) {
  if (name && /[\u4e00-\u9fff]/.test(name)) return name;
  for (const candidate of [key, name]) {
    const zh = syndicateIndex?.get(normalizeMissionKey(candidate));
    if (zh) return zh;
  }
  return name || key || '集团';
}

// 参考 warframe-nexus tau-nodes：星图缺少的 Tau 内部节点名
const TAU_NODE_NAMES = new Map([
  ['TauNode104', 'Void Cascade (Fornax)'],
  ['TauNode124', 'Ooid (Perita)'],
  ['TauNode151', 'Olivine (Perita)'],
  ['TauNode152', 'Ooid (Perita)'],
  ['TauNode153', 'Garnet (Perita)'],
  ['TauNode154', 'Silica (Perita)'],
  ['TauNode155', 'Coral (Perita)'],
  ['TauNode156', 'Basalt (Perita)'],
]);

// 节点名汉化：Tau 内部节点先映射为星图英文名，再查节点/区域表
function localizeWorldNode(node) {
  let text = String(node || '').trim();
  if (!text || /[\u4e00-\u9fff]/.test(text)) return text;
  text = TAU_NODE_NAMES.get(text) || text;
  const m = text.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (!m) return localizeNodePart(text, nodeIndex);
  const base = localizeNodePart(m[1].trim(), nodeIndex);
  const regionRaw = m[2].trim();
  const region = NODE_REGION_ZH[regionRaw.toLowerCase()] || localizeNodePart(regionRaw, regionIndex);
  return `${base}（${region}）`;
}

function localizeFissureNode(fissure) {
  let node = fissure.node || '';
  if (/^TauNode\d+$/i.test(node) && fissure.nodeKey) node = fissure.nodeKey;
  if (!node) node = fissure.nodeKey || '';
  if (/^TauNode\d+$/i.test(node)) return localizeWorldNode(node);
  const m = node.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (!m) return localizeNodePart(node, nodeIndex);
  const base = localizeNodePart(m[1], nodeIndex);
  const regionRaw = m[2].trim();
  const region = NODE_REGION_ZH[regionRaw.toLowerCase()] || localizeNodePart(regionRaw, regionIndex);
  return `${base} (${region})`;
}

const FISSURE_GROUPS = {
  normal: { listId: 'fissureListNormal', empty: '暂无普通裂缝' },
  hard: { listId: 'fissureListHard', empty: '暂无钢铁裂缝' },
  storm: { listId: 'fissureListStorm', empty: '暂无风暴裂缝' },
};

const FISSURE_ALL = '全部';
const FISSURE_ERAS = [FISSURE_ALL, '古纪', '前纪', '中纪', '后纪', '安魂', '全能'];
const FISSURE_DIFFICULTIES = [FISSURE_ALL, '普通', '钢铁', '九重天'];
const FISSURE_RECOMMENDATIONS = [
  { difficulty: '钢铁', era: '古纪', planet: '火星', type: '防御' },
  { difficulty: '钢铁', era: '古纪', planet: '金星', type: '防御' },
  { difficulty: '钢铁', era: '前纪', planet: '土星', type: '防御' },
  { difficulty: '钢铁', era: '前纪', planet: '谷神星', type: '防御' },
  { difficulty: '钢铁', era: '中纪', planet: '虚空', type: '防御' },
  { difficulty: '钢铁', era: '中纪', planet: '天王星', type: '防御' },
  { difficulty: '钢铁', era: '中纪', planet: '欧罗巴', type: '防御' },
  { difficulty: '钢铁', era: '后纪', planet: '虚空', type: '防御' },
  { difficulty: '钢铁', era: '后纪', planet: '赛德娜', type: '防御' },
  { difficulty: '钢铁', era: '后纪', planet: '阋神星', type: '防御' },
  { difficulty: '钢铁', era: '古纪', planet: '火星', type: '中断' },
  { difficulty: '钢铁', era: '中纪', planet: '海王星', type: '中断' },
  { difficulty: '钢铁', era: '后纪', planet: '赛德娜', type: '中断' },
  { difficulty: '钢铁', era: '全能', planet: '扎里曼', type: '虚空覆涌' },
];
const FISSURE_PLANET_ORDER = [
  '地球', '金星', '水星', '火星', '火卫一', '火卫二', '木星', '土星', '谷神星',
  '欧罗巴', '天王星', '海王星', '冥王星', '阋神星', '赛德娜', '月球', '虚空',
  '扎里曼', '赤毒要塞', '佩里塔',
];
let fissureData = [];
let fissureMissionTypes = [];
let markedFissureCombos = new Set();
let draftFissureCombos = new Set();
let draftFissureDifficulty = FISSURE_ALL;
let draftFissureEra = FISSURE_ALL;
let draftFissurePlanet = FISSURE_ALL;

function fissureComboKey(difficulty, era, planet, type) {
  return `${difficulty}|${era}|${planet}|${type}`;
}

function parseFissureComboKey(key) {
  const parts = String(key).split('|');
  return [parts[0] || '', parts[1] || '', parts[2] || '', parts[3] || ''];
}

function getFissureDifficulty(f) {
  return f?.isStorm ? '九重天' : f?.isHard ? '钢铁' : '普通';
}

function normalizeFissurePlanet(name) {
  const text = String(name || '').trim();
  if (!text) return '';
  if (text === '扎里曼号') return '扎里曼';
  return text;
}

function getFissurePlanet(f) {
  let node = f?.node || '';
  if (/^TauNode\d+$/i.test(node) && f?.nodeKey) node = f.nodeKey;
  if (!node) node = f?.nodeKey || '';
  const m = String(node).match(/\(([^()]+)\)\s*$/);
  if (m) {
    const regionRaw = m[1].trim();
    const region = NODE_REGION_ZH[regionRaw.toLowerCase()] || localizeNodePart(regionRaw, regionIndex);
    return normalizeFissurePlanet(region);
  }
  const localized = localizeFissureNode(f);
  const localizedMatch = localized.match(/\(([^()]+)\)\s*$/);
  return normalizeFissurePlanet(localizedMatch ? localizedMatch[1] : localized);
}

function getAllFissurePlanetNames() {
  const names = [];
  const addName = (name) => {
    const normalized = normalizeFissurePlanet(name);
    if (normalized && !names.includes(normalized)) names.push(normalized);
  };
  fissureData.forEach((f) => {
    if (isExpired(f.expiry)) return;
    addName(getFissurePlanet(f));
  });
  FISSURE_RECOMMENDATIONS.forEach((rec) => addName(rec.planet));
  return names.sort((a, b) => {
    const ia = FISSURE_PLANET_ORDER.indexOf(a);
    const ib = FISSURE_PLANET_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b, 'zh-CN');
  });
}

function isFissureFilterActive() {
  return true;
}

function getAllFissureTypeNames() {
  const names = [];
  const addName = (name) => {
    if (name && !names.includes(name)) names.push(name);
  };
  fissureMissionTypes.forEach((t) => addName(t?.name_cn));
  fissureData.forEach((f) => addName(localizeMissionType(f.missionType, f.missionTypeKey)));
  return names;
}

function getFissureTypeCounts(difficulty, era, planet) {
  const counts = new Map();
  let total = 0;
  fissureData.forEach((f) => {
    if (isExpired(f.expiry)) return;
    if (difficulty !== FISSURE_ALL && getFissureDifficulty(f) !== difficulty) return;
    if (era !== FISSURE_ALL && f.tier !== era) return;
    if (planet !== FISSURE_ALL && getFissurePlanet(f) !== planet) return;
    total += 1;
    const zh = localizeMissionType(f.missionType, f.missionTypeKey);
    if (!zh) return;
    counts.set(zh, (counts.get(zh) || 0) + 1);
  });
  counts.set(FISSURE_ALL, total);
  return counts;
}

function fissureMatchesMarkedCombos(difficulty, era, planet, type, markedCombos) {
  if (!markedCombos) return false;
  for (const key of markedCombos) {
    const [d, e, p, t] = parseFissureComboKey(key);
    if ((d === FISSURE_ALL || d === difficulty)
      && (e === FISSURE_ALL || e === era)
      && (p === FISSURE_ALL || p === planet)
      && (t === FISSURE_ALL || t === type)) {
      return true;
    }
  }
  return false;
}

async function loadFissureMissionTypes() {
  try {
    const list = await window.api?.missionTypes?.();
    fissureMissionTypes = Array.isArray(list) ? list : [];
  } catch {
    fissureMissionTypes = [];
  }
}

function getSortedFissureComboKeys(keys) {
  const typeNames = getAllFissureTypeNames();
  const planetRank = (p) => {
    if (p === FISSURE_ALL) return -1;
    const i = FISSURE_PLANET_ORDER.indexOf(p);
    return i < 0 ? 999 : i;
  };
  return [...keys].sort((a, b) => {
    const [diffA, eraA, planetA, typeA] = parseFissureComboKey(a);
    const [diffB, eraB, planetB, typeB] = parseFissureComboKey(b);
    return (FISSURE_DIFFICULTIES.indexOf(diffA) - FISSURE_DIFFICULTIES.indexOf(diffB))
      || (FISSURE_ERAS.indexOf(eraA) - FISSURE_ERAS.indexOf(eraB))
      || (planetRank(planetA) - planetRank(planetB))
      || planetA.localeCompare(planetB, 'zh-CN')
      || (typeNames.indexOf(typeA) - typeNames.indexOf(typeB));
  });
}

function updateFissureFilterSummary() {
  const summary = document.getElementById('fissureFilterSummary');
  if (!summary) return;
  const keys = getSortedFissureComboKeys(markedFissureCombos);
  if (!keys.length) {
    summary.textContent = '未选择标记 · 点击“标记”选择需要标红的任务';
    return;
  }
  const labels = keys.map((key) => {
    const [difficulty, era, planet, type] = parseFissureComboKey(key);
    return `${difficulty} · ${era} · ${planet} · ${type}`;
  });
  summary.textContent = `已标记（${labels.length}，标红显示）：${labels.join('、')}`;
}

function renderFissureMarkModal() {
  const diffList = document.getElementById('fissureMarkDiffList');
  const eraList = document.getElementById('fissureMarkEraList');
  const planetList = document.getElementById('fissureMarkPlanetList');
  const planetHead = document.getElementById('fissureMarkPlanetHead');
  const typeList = document.getElementById('fissureMarkTypeList');
  const typeHead = document.getElementById('fissureMarkTypeHead');
  const selectedList = document.getElementById('fissureMarkSelectedList');
  if (!diffList || !eraList || !planetList || !typeList || !selectedList) return;

  const diffCounts = new Map();
  let diffTotal = 0;
  fissureData.forEach((f) => {
    if (isExpired(f.expiry)) return;
    diffTotal += 1;
    const diff = getFissureDifficulty(f);
    diffCounts.set(diff, (diffCounts.get(diff) || 0) + 1);
  });
  diffCounts.set(FISSURE_ALL, diffTotal);
  diffList.textContent = '';
  FISSURE_DIFFICULTIES.forEach((diff) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fissure-mark-item';
    btn.classList.toggle('active', draftFissureDifficulty === diff);
    const name = document.createElement('span');
    name.textContent = diff;
    const count = document.createElement('span');
    count.className = 'mark-count';
    count.textContent = String(diffCounts.get(diff) || 0);
    btn.appendChild(name);
    btn.appendChild(count);
    btn.addEventListener('click', () => {
      draftFissureDifficulty = diff;
      renderFissureMarkModal();
    });
    diffList.appendChild(btn);
  });

  const eraCounts = new Map();
  let eraTotal = 0;
  fissureData.forEach((f) => {
    if (isExpired(f.expiry)) return;
    if (draftFissureDifficulty !== FISSURE_ALL && getFissureDifficulty(f) !== draftFissureDifficulty) return;
    eraTotal += 1;
    eraCounts.set(f.tier, (eraCounts.get(f.tier) || 0) + 1);
  });
  eraCounts.set(FISSURE_ALL, eraTotal);

  eraList.textContent = '';
  FISSURE_ERAS.forEach((era) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fissure-mark-item';
    btn.classList.toggle('active', draftFissureEra === era);
    const name = document.createElement('span');
    name.textContent = era;
    const count = document.createElement('span');
    count.className = 'mark-count';
    count.textContent = String(eraCounts.get(era) || 0);
    btn.appendChild(name);
    btn.appendChild(count);
    btn.addEventListener('click', () => {
      draftFissureEra = era;
      renderFissureMarkModal();
    });
    eraList.appendChild(btn);
  });

  const planetCounts = new Map();
  let planetTotal = 0;
  fissureData.forEach((f) => {
    if (isExpired(f.expiry)) return;
    if (draftFissureDifficulty !== FISSURE_ALL && getFissureDifficulty(f) !== draftFissureDifficulty) return;
    if (draftFissureEra !== FISSURE_ALL && f.tier !== draftFissureEra) return;
    planetTotal += 1;
    const planet = getFissurePlanet(f);
    planetCounts.set(planet, (planetCounts.get(planet) || 0) + 1);
  });
  planetCounts.set(FISSURE_ALL, planetTotal);
  if (planetHead) {
    const planetCtx = [draftFissureDifficulty, draftFissureEra].filter((v) => v !== FISSURE_ALL);
    planetHead.textContent = planetCtx.length ? `星球 · ${planetCtx.join(' · ')}` : '星球';
  }
  planetList.textContent = '';
  const planetNames = [FISSURE_ALL, ...getAllFissurePlanetNames()];
  planetNames.forEach((planet) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fissure-mark-item';
    btn.classList.toggle('active', draftFissurePlanet === planet);
    const name = document.createElement('span');
    name.textContent = planet;
    const count = document.createElement('span');
    count.className = 'mark-count';
    count.textContent = String(planetCounts.get(planet) || 0);
    btn.appendChild(name);
    btn.appendChild(count);
    btn.addEventListener('click', () => {
      draftFissurePlanet = planet;
      renderFissureMarkModal();
    });
    planetList.appendChild(btn);
  });

  const typeCounts = getFissureTypeCounts(
    draftFissureDifficulty,
    draftFissureEra,
    draftFissurePlanet,
  );
  if (typeHead) {
    const typeCtx = [draftFissureDifficulty, draftFissureEra, draftFissurePlanet]
      .filter((v) => v !== FISSURE_ALL);
    typeHead.textContent = typeCtx.length ? `任务类型 · ${typeCtx.join(' · ')}` : '任务类型';
  }
  typeList.textContent = '';
  const typeNames = [FISSURE_ALL, ...getAllFissureTypeNames()];
  typeNames.forEach((type) => {
    const key = fissureComboKey(draftFissureDifficulty, draftFissureEra, draftFissurePlanet, type);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fissure-mark-item';
    btn.classList.toggle('active', draftFissureCombos.has(key));
    const name = document.createElement('span');
    name.textContent = type;
    const count = document.createElement('span');
    count.className = 'mark-count';
    count.textContent = String(typeCounts.get(type) || 0);
    btn.appendChild(name);
    btn.appendChild(count);
    btn.addEventListener('click', () => {
      if (draftFissureCombos.has(key)) draftFissureCombos.delete(key);
      else draftFissureCombos.add(key);
      renderFissureMarkModal();
    });
    typeList.appendChild(btn);
  });

  selectedList.textContent = '';
  const keys = getSortedFissureComboKeys(draftFissureCombos);
  if (!keys.length) {
    const empty = document.createElement('div');
    empty.className = 'fissure-mark-empty';
    empty.textContent = '尚未选择标记';
    selectedList.appendChild(empty);
  } else {
    const group = document.createElement('div');
    group.className = 'fissure-mark-selected-group';
    const labelEl = document.createElement('div');
    labelEl.className = 'fissure-mark-selected-label';
    labelEl.textContent = '难度 · 纪元 · 星球 · 任务类型';
    group.appendChild(labelEl);
    const chips = document.createElement('div');
    chips.className = 'fissure-mark-chips';
    keys.forEach((key) => {
      const [difficulty, era, planet, type] = parseFissureComboKey(key);
      const label = `${difficulty} · ${era} · ${planet} · ${type}`;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'fissure-mark-chip';
      chip.textContent = `${label} ✕`;
      chip.title = `移除 ${label}`;
      chip.addEventListener('click', () => {
        draftFissureCombos.delete(key);
        renderFissureMarkModal();
      });
      chips.appendChild(chip);
    });
    group.appendChild(chips);
    selectedList.appendChild(group);
  }

  renderFissureMarkRecommendations();
}

function renderFissureMarkRecommendations() {
  const listEl = document.getElementById('fissureMarkRecommendList');
  if (!listEl) return;
  listEl.textContent = '';
  FISSURE_RECOMMENDATIONS.forEach((rec) => {
    const key = fissureComboKey(rec.difficulty, rec.era, rec.planet, rec.type);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fissure-mark-recommend-item';
    btn.classList.toggle('active', draftFissureCombos.has(key));
    btn.title = `${rec.difficulty} · ${rec.era} · ${rec.planet} · ${rec.type}`;
    const main = document.createElement('span');
    main.className = 'fissure-mark-recommend-main';
    main.textContent = `${rec.era} · ${rec.planet} · ${rec.type}`;
    const maps = document.createElement('span');
    maps.className = 'fissure-mark-recommend-maps';
    maps.textContent = rec.difficulty;
    btn.appendChild(main);
    btn.appendChild(maps);
    btn.addEventListener('click', () => {
      if (draftFissureCombos.has(key)) {
        draftFissureCombos.delete(key);
      } else {
        draftFissureCombos.add(key);
        draftFissureDifficulty = rec.difficulty;
        draftFissureEra = rec.era;
        draftFissurePlanet = rec.planet;
      }
      renderFissureMarkModal();
    });
    listEl.appendChild(btn);
  });
}

function openFissureMarkModal(difficulty) {
  const modal = document.getElementById('fissureMarkModal');
  if (!modal) return;
  draftFissureCombos = new Set(markedFissureCombos);
  if (FISSURE_DIFFICULTIES.includes(difficulty)) draftFissureDifficulty = difficulty;
  else if (!FISSURE_DIFFICULTIES.includes(draftFissureDifficulty)) draftFissureDifficulty = FISSURE_ALL;
  if (!FISSURE_ERAS.includes(draftFissureEra)) draftFissureEra = FISSURE_ALL;
  if (draftFissurePlanet !== FISSURE_ALL && !getAllFissurePlanetNames().includes(draftFissurePlanet)) {
    draftFissurePlanet = FISSURE_ALL;
  }
  renderFissureMarkModal();
  modal.classList.add('open');
}

function closeFissureMarkModal() {
  document.getElementById('fissureMarkModal')?.classList.remove('open');
}

function applyFissureMarks() {
  markedFissureCombos = new Set(draftFissureCombos);
  updateFissureFilterSummary();
  renderFilteredFissures();
  closeFissureMarkModal();
}

function renderFilteredFissures() {
  const filtering = isFissureFilterActive();
  const combos = filtering && markedFissureCombos.size ? markedFissureCombos : null;
  const buckets = { normal: [], hard: [], storm: [] };
  fissureData.forEach((f) => {
    if (isExpired(f.expiry)) return;
    const key = f.isStorm ? 'storm' : f.isHard ? 'hard' : 'normal';
    buckets[key].push(f);
  });
  Object.entries(FISSURE_GROUPS).forEach(([groupKey, cfg]) => {
    renderFissureGroup(groupKey, cfg, buckets[groupKey], combos);
  });
}

function renderFissureList(fissures) {
  fissureData = Array.isArray(fissures) ? fissures : [];
  updateFissureFilterSummary();
  renderFilteredFissures();
}

function renderFissureGroup(key, cfg, items, markedCombos = null) {
  const listEl = document.getElementById(cfg.listId);
  if (!listEl) return;
  listEl.textContent = '';
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = cfg.empty;
    empty.appendChild(b);
    listEl.appendChild(empty);
    return;
  }
  const order = ['古纪', '前纪', '中纪', '后纪', '安魂', '全能'];
  const rank = (t) => {
    const i = order.indexOf(t);
    return i < 0 ? 99 : i;
  };
  const sorted = [...items].sort(
    (a, b) => rank(a.tier) - rank(b.tier) || Date.parse(a.expiry) - Date.parse(b.expiry),
  );
  const diffLabel = key === 'storm' ? '九重天' : key === 'hard' ? '钢铁' : '普通';
  sorted.forEach((f) => {
    const typeText = localizeMissionType(f.missionType, f.missionTypeKey);
    const card = createMiniCard(
      `${f.tier || '未知'} · ${typeText} · ${localizeFissureNode(f)}`,
      '',
      f.expiry,
      true,
    );
    if (fissureMatchesMarkedCombos(diffLabel, f.tier, getFissurePlanet(f), typeText, markedCombos)) {
      card.classList.add('fissure-marked');
    }
    listEl.appendChild(card);
  });
}

// ---------- 首页集团赏金 ----------
function createSyndicatePanel(panelId, title) {
  const panel = document.createElement('div');
  panel.className = 'card event-panel syndicate-panel';
  panel.dataset.panel = panelId;
  panel.dataset.width = '33';

  const head = document.createElement('div');
  head.className = 'card-head';
  const h2 = document.createElement('h2');
  h2.textContent = title;
  const tools = document.createElement('div');
  tools.className = 'panel-tools';
  const handle = document.createElement('span');
  handle.className = 'drag-handle';
  handle.title = '拖动排序';
  handle.textContent = '⋮⋮';
  tools.appendChild(handle);
  head.appendChild(h2);
  head.appendChild(tools);

  const list = document.createElement('div');
  list.className = 'mini-list';

  panel.appendChild(head);
  panel.appendChild(list);
  return panel;
}

function getJobMinLevel(job) {
  const lv = job?.enemyLevels;
  return Array.isArray(lv) && Number.isFinite(lv[0]) ? lv[0] : Infinity;
}

// 集团卡片标题与展示顺序
const SYNDICATE_TITLES = {
  Ostrons: '希图斯',
  'Solaris United': '索拉里斯',
  Entrati: '英择谛',
  Cavia: '解剖圣所',
  'The Hex': '霍瓦尼亚',
  'The Holdfasts': '扎里曼',
  TauFornaxSyndicate: '熔城',
};
const SYNDICATE_ORDER = [
  'Ostrons',
  'Solaris United',
  'Entrati',
  'Cavia',
  'The Hex',
  'The Holdfasts',
  'TauFornaxSyndicate',
];
const FORNAX_HUBS = [
  { name: '终绽休息室', id: 'fornax-casino' },
  { name: '万生巢 90-BF', id: 'fornax-docks' },
  { name: '长者锈园', id: 'fornax-junkyard' },
];

function formatLevelRange(lv) {
  if (!Array.isArray(lv) || !lv.length) return '';
  return lv[0] === lv[1] ? `等级 ${lv[0]}` : `等级 ${lv[0]}-${lv[1]}`;
}

function renderSyndicateMissions(missions) {
  if (!panelRow) return;
  const activeIds = new Set();
  const renderedPanels = new Map();

  function upsertPanel(panelId, title, items) {
    items.sort((a, b) => a.level - b.level);
    activeIds.add(panelId);
    let panel = panelRow.querySelector(`.event-panel[data-panel="${panelId}"]`);
    if (!panel) {
      panel = createSyndicatePanel(panelId, title);
      bindPanelDrag(panel);
    }
    const h2 = panel.querySelector('.card-head h2');
    if (h2 && h2.textContent !== title) h2.textContent = title;
    const listEl = panel.querySelector('.mini-list');
    if (!listEl) return;
    listEl.textContent = '';
    items.forEach((item) => {
      listEl.appendChild(createMiniCard(item.text, '', item.expiry, true));
    });
    renderedPanels.set(panelId, panel);
  }

  const sortedMissions = [...(missions || [])].sort((a, b) => {
    const ka = a?.syndicateKey || a?.syndicate;
    const kb = b?.syndicateKey || b?.syndicate;
    const ia = SYNDICATE_ORDER.indexOf(ka);
    const ib = SYNDICATE_ORDER.indexOf(kb);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });

  sortedMissions.forEach((s) => {
    const key = s?.syndicateKey || s?.syndicate;
    if (!key) return;

    const baseItems = [];
    const hubBuckets = new Map();
    (s.jobs || []).forEach((job) => {
      if (isExpired(job.expiry)) return;
      const zhType = localizeSyndicateJob(job.type);
      const lv = job.enemyLevels;
      const text = [zhType, formatLevelRange(lv)].filter(Boolean).join(' · ');
      baseItems.push({
        level: getJobMinLevel(job),
        expiry: job.expiry,
        text,
      });
    });
    const bountyExpiry = s.expiry;
    if (!isExpired(bountyExpiry)) {
      (s.bounties || []).forEach((b) => {
        const lv = b?.levels?.normal;
        const nodeName = b?.node?.name || '';
        const mission = b?.node?.mission || '';
        const parts = [];
        if (mission && !nodeName.startsWith(mission)) parts.push(mission);
        if (formatLevelRange(lv)) parts.push(formatLevelRange(lv));
        if (nodeName) parts.push(nodeName);
        if (b?.challenge?.name) parts.push(b.challenge.name);
        if (!parts.length) return;
        const item = {
          level: Array.isArray(lv) && Number.isFinite(lv[0]) ? lv[0] : Infinity,
          expiry: bountyExpiry,
          text: parts.join(' · '),
        };
        if (b?.hub) {
          if (!hubBuckets.has(b.hub)) hubBuckets.set(b.hub, []);
          hubBuckets.get(b.hub).push(item);
        } else {
          baseItems.push(item);
        }
      });
    }

    const safeKey = String(key).replace(/[^a-zA-Z0-9_-]/g, '') || 'unknown';
    if (baseItems.length) {
      const title = SYNDICATE_TITLES[key] || localizeSyndicate(s.syndicate, key);
      upsertPanel(`syndicate-${safeKey}`, title, baseItems);
    }
    if (hubBuckets.size) {
      const hubNames = [...hubBuckets.keys()].sort((a, b) => {
        const ia = FORNAX_HUBS.findIndex((h) => h.name === a);
        const ib = FORNAX_HUBS.findIndex((h) => h.name === b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      hubNames.forEach((hubName, index) => {
        const meta = FORNAX_HUBS.find((h) => h.name === hubName);
        const slug = meta ? meta.id : `hub-${index}`;
        upsertPanel(`syndicate-${safeKey}-${slug}`, hubName, hubBuckets.get(hubName));
      });
    }
  });

  panelRow.querySelectorAll('.event-panel[data-panel^="syndicate-"]').forEach((panel) => {
    if (!activeIds.has(panel.dataset.panel)) panel.remove();
  });
  // 按指定顺序排列集团卡片，随后应用用户自定义的拖拽排序
  renderedPanels.forEach((panel) => panelRow.appendChild(panel));
  applySavedLayoutOrder();
  if (homeFilter !== 'all') applyHomeFilter();
  scheduleMasonryLayout();
}

let serverOffset = 0;
let arbitrationExpiryMs = 0;

function isExpired(expiry) {
  if (!expiry) return false;
  const ms = Date.parse(expiry);
  if (!Number.isFinite(ms) || ms <= 0) return false;
  return ms <= Date.now() + serverOffset;
}

function formatRemaining(expiry, local = false) {
  const ms = Date.parse(expiry) - (local ? Date.now() : Date.now() + serverOffset);
  if (!Number.isFinite(ms)) return '';
  if (ms <= 0) return '已结束';
  const total = Math.floor(ms / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts = [];
  if (d) parts.push(`${d}d`);
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(' ');
}

function tickCountdowns() {
  updateEarthCetus();
  updateCambionCycle();
  updateVallisCycle();
  updateDuviriCycle();
  updateHollvaniaSeason();
  document.querySelectorAll('[data-countdown]').forEach((el) => {
    el.textContent = formatRemaining(el.dataset.countdown);
  });
  document.querySelectorAll('[data-local-countdown]').forEach((el) => {
    el.textContent = formatRemaining(el.dataset.localCountdown, true);
  });
  if (arbitrationExpiryMs && Date.now() >= arbitrationExpiryMs) {
    arbitrationExpiryMs = 0;
    loadArbitration();
  }
  tickResetCountdowns();
}

function tickResetCountdowns() {
  const now = Date.now() + serverOffset;
  const d = new Date(now);
  const daily = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  const days = (8 - d.getUTCDay()) % 7 || 7;
  const weekly = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days);
  const dailyEl = document.querySelector('[data-reset="daily"]');
  if (dailyEl) dailyEl.textContent = formatRemaining(new Date(daily).toISOString());
  const weeklyEl = document.querySelector('[data-reset="weekly"]');
  if (weeklyEl) weeklyEl.textContent = formatRemaining(new Date(weekly).toISOString());
}

const EARTH_DAY_MS = 100 * 60000;
const EARTH_NIGHT_MS = 50 * 60000;
let earthCetusBase = null;
let earthCetusEls = null;

function currentEarthCetus(now) {
  if (!earthCetusBase) return null;
  let { isDay, expiryMs } = earthCetusBase;
  while (expiryMs <= now) {
    isDay = !isDay;
    expiryMs += isDay ? EARTH_DAY_MS : EARTH_NIGHT_MS;
  }
  return { isDay, expiryMs };
}

function updateEarthCetus() {
  if (!earthCetusBase || !earthCetusEls) return;
  const cur = currentEarthCetus(Date.now() + serverOffset);
  if (!cur) return;
  const { stateEl, timeEl } = earthCetusEls;
  stateEl.textContent = cur.isDay ? '白天' : '黑夜';
  stateEl.className = `cycle-state ${cur.isDay ? 'state-day' : 'state-night'}`;
  const iso = new Date(cur.expiryMs).toISOString();
  timeEl.dataset.countdown = iso;
  timeEl.textContent = formatRemaining(iso);
}

const CAMBION_FASS_MS = 100 * 60000;
const CAMBION_VOME_MS = 50 * 60000;
let cambionBase = null;
let cambionEls = null;

function updateCambionCycle() {
  if (!cambionBase || !cambionEls) return;
  const now = Date.now() + serverOffset;
  let { isFass, expiryMs } = cambionBase;
  while (expiryMs <= now) {
    isFass = !isFass;
    expiryMs += isFass ? CAMBION_FASS_MS : CAMBION_VOME_MS;
  }
  const { stateEl, timeEl } = cambionEls;
  stateEl.textContent = isFass ? '秩序' : '混乱';
  stateEl.className = `cycle-state ${isFass ? 'state-order' : 'state-chaos'}`;
  const iso = new Date(expiryMs).toISOString();
  timeEl.dataset.countdown = iso;
  timeEl.textContent = formatRemaining(iso);
}

const VALLIS_WARM_MS = 6 * 60000 + 40000;
const VALLIS_COLD_MS = 20 * 60000;
let vallisBase = null;
let vallisEls = null;

function updateVallisCycle() {
  if (!vallisBase || !vallisEls) return;
  const now = Date.now() + serverOffset;
  let { isWarm, expiryMs } = vallisBase;
  while (expiryMs <= now) {
    isWarm = !isWarm;
    expiryMs += isWarm ? VALLIS_WARM_MS : VALLIS_COLD_MS;
  }
  const { stateEl, timeEl } = vallisEls;
  stateEl.textContent = isWarm ? '温暖' : '寒冷';
  stateEl.className = `cycle-state ${isWarm ? 'state-warm' : 'state-cold'}`;
  const iso = new Date(expiryMs).toISOString();
  timeEl.dataset.countdown = iso;
  timeEl.textContent = formatRemaining(iso);
}

const DUVIRI_ORDER = ['joy', 'anger', 'envy', 'sorrow', 'fear'];
const DUVIRI_LABELS = { joy: '喜悦', anger: '愤怒', envy: '嫉妒', sorrow: '悲伤', fear: '恐惧' };
const DUVIRI_DURATION_MS = 120 * 60000;
let duviriBase = null;
let duviriEls = null;

function updateDuviriCycle() {
  if (!duviriBase || !duviriEls) return;
  const now = Date.now() + serverOffset;
  let { state, expiryMs } = duviriBase;
  let idx = DUVIRI_ORDER.indexOf(state);
  if (idx < 0) idx = 0;
  while (expiryMs <= now) {
    idx = (idx + 1) % DUVIRI_ORDER.length;
    expiryMs += DUVIRI_DURATION_MS;
  }
  state = DUVIRI_ORDER[idx];
  const { stateEl, timeEl } = duviriEls;
  stateEl.textContent = DUVIRI_LABELS[state];
  stateEl.className = `cycle-state state-duviri-${state}`;
  const iso = new Date(expiryMs).toISOString();
  timeEl.dataset.countdown = iso;
  timeEl.textContent = formatRemaining(iso);
}

const HOLLVANIA_FALLBACK_MS = 7 * 24 * 3600 * 1000;
let hollvaniaBase = null;
let hollvaniaEls = null;

function updateHollvaniaSeason() {
  if (!hollvaniaBase || !hollvaniaEls) return;
  const now = Date.now() + serverOffset;
  let { state, expiryMs, durationMs } = hollvaniaBase;
  while (expiryMs <= now) {
    state = state === 'winter' ? 'spring' : 'winter';
    expiryMs += durationMs;
  }
  const { stateEl, timeEl } = hollvaniaEls;
  stateEl.textContent = state === 'winter' ? '冬季' : '春季';
  stateEl.className = `cycle-state ${state === 'winter' ? 'state-season-winter' : 'state-season-spring'}`;
  const iso = new Date(expiryMs).toISOString();
  timeEl.dataset.countdown = iso;
  timeEl.textContent = formatRemaining(iso);
}

function renderCycleList(ws) {
  const el = document.getElementById('topnavCycles');
  if (!el) return;
  el.textContent = '';
  earthCetusBase = null;
  earthCetusEls = null;
  cambionBase = null;
  cambionEls = null;
  vallisBase = null;
  vallisEls = null;
  duviriBase = null;
  duviriEls = null;
  hollvaniaBase = null;
  hollvaniaEls = null;
  const add = (name, state, stateClass, expiry) => {
    const item = document.createElement('span');
    item.className = 'topnav-cycle';
    const label = document.createElement('b');
    label.textContent = `${name}：`;
    item.appendChild(label);
    if (state) {
      const stateEl = document.createElement('span');
      stateEl.className = `cycle-state ${stateClass}`;
      stateEl.textContent = state;
      item.appendChild(stateEl);
      const sep = document.createElement('span');
      sep.textContent = '：';
      item.appendChild(sep);
    }
    const timeEl = document.createElement('span');
    timeEl.dataset.countdown = expiry;
    timeEl.textContent = formatRemaining(expiry);
    item.appendChild(timeEl);
    el.appendChild(item);
  };
  const source = ws.cetusCycle || ws.earthCycle;
  if (source) {
    const item = document.createElement('span');
    item.className = 'topnav-cycle';
    const label = document.createElement('b');
    label.textContent = '地球/希图斯：';
    item.appendChild(label);
    const stateEl = document.createElement('span');
    stateEl.className = `cycle-state ${source.isDay ? 'state-day' : 'state-night'}`;
    stateEl.textContent = source.isDay ? '白天' : '黑夜';
    item.appendChild(stateEl);
    const sep = document.createElement('span');
    sep.textContent = '：';
    item.appendChild(sep);
    const timeEl = document.createElement('span');
    item.appendChild(timeEl);
    el.appendChild(item);
    earthCetusBase = { isDay: !!source.isDay, expiryMs: Date.parse(source.expiry) };
    earthCetusEls = { stateEl, timeEl };
    updateEarthCetus();
  }
  if (ws.cambionCycle) {
    const isFass = ws.cambionCycle.state === 'fass';
    const item = document.createElement('span');
    item.className = 'topnav-cycle';
    const label = document.createElement('b');
    label.textContent = '魔胎之境：';
    item.appendChild(label);
    const stateEl = document.createElement('span');
    item.appendChild(stateEl);
    const sep = document.createElement('span');
    sep.textContent = '：';
    item.appendChild(sep);
    const timeEl = document.createElement('span');
    item.appendChild(timeEl);
    el.appendChild(item);
    cambionBase = { isFass, expiryMs: Date.parse(ws.cambionCycle.expiry) };
    cambionEls = { stateEl, timeEl };
    updateCambionCycle();
  }
  if (ws.vallisCycle) {
    const isWarm = !!ws.vallisCycle.isWarm;
    const item = document.createElement('span');
    item.className = 'topnav-cycle';
    const label = document.createElement('b');
    label.textContent = '奥布山谷：';
    item.appendChild(label);
    const stateEl = document.createElement('span');
    item.appendChild(stateEl);
    const sep = document.createElement('span');
    sep.textContent = '：';
    item.appendChild(sep);
    const timeEl = document.createElement('span');
    item.appendChild(timeEl);
    el.appendChild(item);
    vallisBase = { isWarm, expiryMs: Date.parse(ws.vallisCycle.expiry) };
    vallisEls = { stateEl, timeEl };
    updateVallisCycle();
  }
  if (ws.zarimanCycle) {
    add('扎里曼', ws.zarimanCycle.isCorpus ? 'Corpus' : 'Grineer', ws.zarimanCycle.isCorpus ? 'state-corpus' : 'state-grineer', ws.zarimanCycle.expiry);
  }
  if (ws.duviriCycle) {
    const state = String(ws.duviriCycle.state || '').toLowerCase();
    const item = document.createElement('span');
    item.className = 'topnav-cycle';
    const label = document.createElement('b');
    label.textContent = '双衍王境：';
    item.appendChild(label);
    const stateEl = document.createElement('span');
    item.appendChild(stateEl);
    const sep = document.createElement('span');
    sep.textContent = '：';
    item.appendChild(sep);
    const timeEl = document.createElement('span');
    item.appendChild(timeEl);
    el.appendChild(item);
    duviriBase = { state, expiryMs: Date.parse(ws.duviriCycle.expiry) };
    duviriEls = { stateEl, timeEl };
    updateDuviriCycle();
  }
  if (ws.calendar) {
    const raw = String(ws.calendar.season || '').toLowerCase();
    const state = raw === 'winter' ? 'winter' : 'spring';
    const act = Date.parse(ws.calendar.activation);
    const exp = Date.parse(ws.calendar.expiry);
    const durationMs =
      Number.isFinite(act) && Number.isFinite(exp) && exp > act
        ? exp - act
        : HOLLVANIA_FALLBACK_MS;
    const item = document.createElement('span');
    item.className = 'topnav-cycle';
    const label = document.createElement('b');
    label.textContent = '霍瓦尼亚：';
    item.appendChild(label);
    const stateEl = document.createElement('span');
    item.appendChild(stateEl);
    const sep = document.createElement('span');
    sep.textContent = '：';
    item.appendChild(sep);
    const timeEl = document.createElement('span');
    item.appendChild(timeEl);
    el.appendChild(item);
    hollvaniaBase = {
      state,
      expiryMs: Number.isFinite(exp) ? exp : Date.now() + serverOffset + durationMs,
      durationMs,
    };
    hollvaniaEls = { stateEl, timeEl };
    updateHollvaniaSeason();
  }
}

async function renderDuviriCycle(dc) {
  const listEl = document.getElementById('duviriList');
  if (!listEl) return;
  listEl.textContent = '';
  const categories = dc?.choices || [];
  if (!categories.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无双衍王境轮换';
    empty.appendChild(b);
    listEl.appendChild(empty);
    return;
  }
  const names = categories.flatMap((c) => (Array.isArray(c.choices) ? c.choices : []));
  let translations = {};
  try {
    translations = (await window.api?.translateItems?.(names)) || {};
  } catch {
    // 翻译失败时回退为原名
  }
  categories.forEach((cat) => {
    const heading = document.createElement('div');
    heading.className = 'duviri-cat';
    heading.textContent = cat.category === 'hard' ? '钢铁 · 灵化武器' : '普通 · 战甲';
    listEl.appendChild(heading);
    (cat.choices || []).forEach((name) => {
      const card = document.createElement('div');
      card.className = 'mini-card';
      const title = document.createElement('div');
      title.className = 'mini-title';
      const zhName = translations[name] || name;
      title.textContent = zhName;
      if (zhName !== name) {
        const en = document.createElement('span');
        en.className = 'mini-en';
        en.textContent = ` (${name})`;
        title.appendChild(en);
      }
      card.appendChild(title);
      listEl.appendChild(card);
    });
  });
}

function createNightwaveCard(challenge) {
  const card = document.createElement('div');
  card.className = 'mini-card';

  const row = document.createElement('div');
  row.className = 'mini-title nw-row';

  const kind = document.createElement('span');
  const kindKey = challenge.isElite ? 'elite' : challenge.isDaily ? 'daily' : 'weekly';
  kind.className = `nw-tag ${kindKey}`;
  kind.textContent = challenge.isElite ? '精英' : challenge.isDaily ? '每日' : '每周';
  row.appendChild(kind);

  const titleText = challenge.title || challenge.desc || '挑战';
  const descText = challenge.desc && challenge.desc !== titleText ? challenge.desc : '';
  const text = document.createElement('span');
  text.className = 'nw-text';
  text.textContent = descText ? `${titleText} · ${descText}` : titleText;
  row.appendChild(text);

  const side = document.createElement('span');
  side.className = 'nw-side';
  if (typeof challenge.reputation === 'number') {
    const rep = document.createElement('span');
    rep.className = 'nw-rep';
    rep.textContent = `${challenge.reputation} 声望`;
    side.appendChild(rep);
  }
  if (challenge.expiry) {
    const cd = document.createElement('span');
    cd.dataset.countdown = challenge.expiry;
    cd.textContent = formatRemaining(challenge.expiry);
    side.appendChild(cd);
  }
  row.appendChild(side);
  card.appendChild(row);

  return card;
}

function renderNightwave(nightwave) {
  const listEl = document.getElementById('nightwaveList');
  if (!listEl) return;
  listEl.textContent = '';
  const hasChinese = (s) => /[\u4e00-\u9fff]/.test(s || '');
  const challenges = (nightwave?.activeChallenges || []).filter((c) => {
    if (isExpired(c.expiry)) return false;
    const text = `${c.title || ''} ${c.desc || ''}`;
    if (/\[PH\]/i.test(text)) return false;
    return hasChinese(c.title) || hasChinese(c.desc);
  });
  if (!challenges.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无电波挑战';
    empty.appendChild(b);
    listEl.appendChild(empty);
    return;
  }
  const sorted = [...challenges].sort(
    (a, b) => Date.parse(a.expiry) - Date.parse(b.expiry),
  );
  sorted.forEach((c) => listEl.appendChild(createNightwaveCard(c)));
}

// ---------- 首页钢铁之路 ----------
function renderSteelPath(sp) {
  const listEl = document.getElementById('steelPathList');
  if (!listEl) return;
  listEl.textContent = '';
  if (!sp || (sp.expiry && isExpired(sp.expiry))) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无钢铁之路兑换';
    empty.appendChild(b);
    listEl.appendChild(empty);
    return;
  }
  const addCategory = (text) => {
    const cat = document.createElement('div');
    cat.className = 'duviri-cat';
    cat.textContent = text;
    listEl.appendChild(cat);
  };
  const rewardText = (r) => (r.cost ? `${r.name} · ${r.cost} 钢铁精华` : r.name);

  const weekly = sp.currentReward;
  if (weekly?.name) {
    addCategory('本周奖励');
    const weeklyCard = createMiniCard(rewardText(weekly), '', sp.expiry, true);
    weeklyCard.classList.add('steel-weekly-reward');
    listEl.appendChild(weeklyCard);
  }
  const rotationList = (sp.rotation || []).filter((r) => r?.name);
  const weeklyIndex = rotationList.findIndex(
    (r) => r.name === weekly?.name && Number(r.cost) === Number(weekly?.cost),
  );
  const nextWeekly = weeklyIndex >= 0
    ? rotationList[(weeklyIndex + 1) % rotationList.length]
    : null;
  if (nextWeekly?.name) {
    addCategory('下周奖励');
    listEl.appendChild(createMiniCard(rewardText(nextWeekly), '', null, true));
  }
  if (!listEl.childElementCount) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无钢铁之路兑换';
    empty.appendChild(b);
    listEl.appendChild(empty);
  }
}

function renderSteelRotation(sp) {
  const listEl = document.getElementById('steelRotationList');
  if (!listEl) return;
  listEl.textContent = '';
  const rotation = (sp?.rotation || []).filter((r) => r?.name);
  if (!rotation.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无轮换奖励';
    empty.appendChild(b);
    listEl.appendChild(empty);
    return;
  }
  const rewardText = (r) => (r.cost ? `${r.name} · ${r.cost} 钢铁精华` : r.name);
  const current = sp?.currentReward;
  rotation.forEach((r) => {
    const card = createMiniCard(rewardText(r), '', null, true);
    if (
      current?.name === r.name
      && Number(current?.cost) === Number(r.cost)
    ) {
      card.classList.add('steel-weekly-reward');
      card.title = '当前奖励';
    }
    listEl.appendChild(card);
  });
}

// ---------- 首页入侵 ----------
function formatInvasionReward(reward) {
  if (!reward) return '';
  const counted = (reward.countedItems || [])
    .map((c) => {
      const name = localizeRewardItem(c?.type || c?.key, c?.uniqueName);
      if (!name) return '';
      return `${c?.count ?? 1} × ${name}`;
    })
    .filter(Boolean);
  if (counted.length) return counted.join('、');
  const items = (reward.items || []).filter(Boolean).map((name) => localizeRewardItem(name));
  if (items.length) return items.join('、');
  if (reward.credits > 0) return `${reward.credits} 星币`;
  return '';
}

function createInvasionCard(inv) {
  const card = document.createElement('div');
  card.className = 'mini-card invasion-card';

  const rawNode = inv.node || inv.nodeKey || '';
  const displayNode = rawNode.replace(/^([^()]+?)\s*\((.+)\)\s*$/, '$1（$2）');
  const pctRaw = Number(inv.completion);
  const pct = Number.isFinite(pctRaw) ? Math.floor(Math.max(0, Math.min(100, pctRaw))) : 0;

  const head = document.createElement('div');
  head.className = 'invasion-head';
  const nodeEl = document.createElement('span');
  nodeEl.className = 'invasion-node';
  nodeEl.textContent = displayNode;
  const pctEl = document.createElement('span');
  pctEl.className = 'invasion-pct';
  pctEl.textContent = `${pct}%`;
  head.appendChild(nodeEl);
  head.appendChild(pctEl);
  card.appendChild(head);

  const vs = document.createElement('div');
  vs.className = 'invasion-vs';
  const createSide = (side, label, cls) => {
    const box = document.createElement('div');
    box.className = `invasion-side ${cls}`;
    const labelEl = document.createElement('div');
    labelEl.className = 'invasion-side-label';
    labelEl.textContent = label;
    const factionEl = document.createElement('div');
    factionEl.className = 'invasion-faction';
    factionEl.textContent = localizeFaction(side.faction || side.factionKey || '') || '未知';
    const rewardEl = document.createElement('div');
    rewardEl.className = 'invasion-reward';
    rewardEl.textContent = formatInvasionReward(side.reward) || '无奖励';
    const topRow = document.createElement('div');
    topRow.className = 'invasion-side-top';
    topRow.appendChild(labelEl);
    topRow.appendChild(factionEl);
    box.appendChild(topRow);
    box.appendChild(rewardEl);
    return box;
  };
  vs.appendChild(createSide(inv.attacker || {}, '进攻方', 'attacker'));
  const mark = document.createElement('div');
  mark.className = 'invasion-vs-mark';
  mark.textContent = 'VS';
  vs.appendChild(mark);
  vs.appendChild(createSide(inv.defender || {}, '防守方', 'defender'));
  card.appendChild(vs);

  const bar = document.createElement('div');
  bar.className = 'invasion-bar';
  const fill = document.createElement('div');
  fill.className = 'invasion-bar-fill';
  fill.style.width = `${pct}%`;
  bar.appendChild(fill);
  card.appendChild(bar);

  return card;
}

function renderInvasions(invasions) {
  const panel = panelRow?.querySelector('.event-panel[data-panel="invasions"]');
  const listEl = document.getElementById('invasionList');
  if (!panel || !listEl) return;
  const items = (invasions || []).filter((inv) => {
    if (!inv) return false;
    if (inv.completed) return false;
    const pct = Number(inv.completion);
    return !Number.isFinite(pct) || pct < 100;
  });
  if (!items.length) {
    panel.hidden = true;
    scheduleMasonryLayout();
    return;
  }
  panel.hidden = false;
  listEl.textContent = '';
  items.forEach((inv) => listEl.appendChild(createInvasionCard(inv)));
  scheduleMasonryLayout();
}

// ---------- 首页每日钢铁入侵 ----------
function localizeIncursionMission(type) {
  const m = String(type || '').match(/^(.*?)\s*\(Archwing\)$/i);
  if (m) return `${localizeMissionType(m[1])}（Archwing）`;
  return localizeMissionType(type);
}

function localizeIncursionNode(raw) {
  return localizeFissureNode({ node: raw });
}

function renderSteelIncursions(data) {
  const panel = panelRow?.querySelector('.event-panel[data-panel="steel-incursions"]');
  const listEl = document.getElementById('steelIncursionsList');
  if (!panel || !listEl) return;
  const nodes = Array.isArray(data?.nodes) ? data.nodes : [];
  const expiry = Number.isFinite(Number(data?.epoch))
    ? new Date((Number(data.epoch) + 86400) * 1000).toISOString()
    : '';
  if (!nodes.length || (expiry && isExpired(expiry))) {
    panel.hidden = true;
    scheduleMasonryLayout();
    return;
  }
  panel.hidden = false;
  listEl.textContent = '';
  nodes.forEach((node) => {
    const [nodeRaw = '', missionRaw = '', factionRaw = ''] = Array.isArray(node?.en) ? node.en : [];
    const nodeText = localizeIncursionNode(nodeRaw);
    const mission = localizeIncursionMission(missionRaw);
    const faction = localizeFaction(factionRaw);
    const title = [mission, nodeText, faction].filter(Boolean).join(' · ');
    listEl.appendChild(createMiniCard(title || node.id || '钢铁入侵', '', expiry, true));
  });
  scheduleMasonryLayout();
}

function lookupTermsZh(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  if (/[\u4e00-\u9fff]/.test(raw)) return raw;
  return itemNameIndex?.get(raw.toLowerCase()) || raw;
}

// ---------- 首页每日特惠 ----------
function renderDailyDeals(deals) {
  const listEl = document.getElementById('dailyDealsList');
  if (!listEl) return;
  listEl.textContent = '';
  const items = (Array.isArray(deals) ? deals : []).filter((d) => d && !isExpired(d.expiry));
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无每日特惠';
    empty.appendChild(b);
    listEl.appendChild(empty);
    return;
  }
  items.forEach((deal) => {
    const card = document.createElement('div');
    card.className = 'mini-card deal-card';

    const head = document.createElement('div');
    head.className = 'deal-head';
    const title = document.createElement('span');
    title.className = 'mini-title-text';
    title.textContent = translateTraderItemName({ item: deal.item || deal.itemName || deal.name || '' });
    head.appendChild(title);
    if (Number(deal.discount) > 0) {
      const badge = document.createElement('span');
      badge.className = 'deal-discount';
      badge.textContent = `-${deal.discount}%`;
      head.appendChild(badge);
    }
    card.appendChild(head);

    const price = document.createElement('div');
    price.className = 'deal-price';
    const sale = document.createElement('b');
    sale.textContent = `${deal.salePrice ?? '—'} 白金`;
    price.appendChild(sale);
    if (
      deal.originalPrice !== null && deal.originalPrice !== undefined
      && Number(deal.originalPrice) !== Number(deal.salePrice)
    ) {
      const orig = document.createElement('s');
      orig.textContent = `${deal.originalPrice} 白金`;
      price.appendChild(orig);
    }
    card.appendChild(price);

    const meta = document.createElement('div');
    meta.className = 'mini-sub deal-meta';
    if (deal.total !== null && deal.total !== undefined) {
      const sold = document.createElement('span');
      sold.textContent = `已售 ${deal.sold ?? 0}/${deal.total}`;
      meta.appendChild(sold);
    }
    if (deal.expiry && !isExpired(deal.expiry)) {
      const remain = document.createElement('span');
      remain.appendChild(document.createTextNode('剩余 '));
      const cd = document.createElement('span');
      cd.dataset.countdown = deal.expiry;
      cd.textContent = formatRemaining(deal.expiry);
      remain.appendChild(cd);
      meta.appendChild(remain);
    }
    if (meta.childElementCount) card.appendChild(meta);

    if (Number(deal.total) > 0) {
      const bar = document.createElement('div');
      bar.className = 'deal-progress';
      const fill = document.createElement('div');
      fill.className = 'deal-progress-fill';
      const pct = Math.max(0, Math.min(100, ((Number(deal.sold) || 0) / Number(deal.total)) * 100));
      fill.style.width = `${pct}%`;
      bar.appendChild(fill);
      card.appendChild(bar);
    }
    listEl.appendChild(card);
  });
}

// ---------- 首页科研 ----------
function getArchimedeaKind(arch) {
  const raw = `${arch?.typeKey || ''} ${arch?.type || ''}`.toUpperCase().replace(/\s+/g, '');
  return raw.includes('HEX') ? 'temporal' : 'deep';
}

function renderArchimedeaList(listEl, items, emptyText) {
  if (!listEl) return;
  listEl.textContent = '';
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = emptyText;
    empty.appendChild(b);
    listEl.appendChild(empty);
    return;
  }
  items.forEach((arch) => {
    const block = document.createElement('div');
    block.className = 'arch-block';

    if (arch.expiry && !isExpired(arch.expiry)) {
      const meta = document.createElement('div');
      meta.className = 'arch-block-meta';
      const label = document.createElement('span');
      label.textContent = '剩余时间';
      const cd = document.createElement('span');
      cd.dataset.countdown = arch.expiry;
      cd.textContent = formatRemaining(arch.expiry);
      meta.appendChild(label);
      meta.appendChild(cd);
      block.appendChild(meta);
    }

    const missions = document.createElement('div');
    missions.className = 'arch-missions';
    (arch.missions || []).forEach((mission) => {
      const card = document.createElement('div');
      card.className = 'mini-card arch-mission';

      const missionTypeRaw = mission.missionType || mission.missionTypeKey || '';
      const missionType = localizeMissionType(missionTypeRaw, mission.missionTypeKey)
        || lookupTermsZh(missionTypeRaw);
      const factionRaw = mission.faction || mission.factionKey || '';
      const faction = localizeFaction(factionRaw) || lookupTermsZh(factionRaw);
      const mHead = document.createElement('div');
      mHead.className = 'arch-mission-head';
      mHead.textContent = [missionType, faction].filter(Boolean).join(' · ') || '任务';
      card.appendChild(mHead);

      if (mission.deviation) {
        const line = document.createElement('div');
        line.className = 'arch-line';
        const tag = document.createElement('span');
        tag.className = 'arch-tag deviation';
        tag.textContent = '异变';
        const text = document.createElement('span');
        text.className = 'arch-text';
        text.textContent = lookupTermsZh(mission.deviation.name || mission.deviation.key || '');
        line.appendChild(tag);
        line.appendChild(text);
        if (mission.deviation.description) line.title = lookupTermsZh(mission.deviation.description);
        card.appendChild(line);
      }

      const risks = (mission.risks || []).filter((r) => r && (r.name || r.key));
      if (risks.length) {
        const line = document.createElement('div');
        line.className = 'arch-line arch-risks';
        const tag = document.createElement('span');
        tag.className = 'arch-tag risk';
        tag.textContent = '威胁';
        line.appendChild(tag);
        risks.forEach((risk) => {
          const chip = document.createElement('span');
          chip.className = 'arch-risk';
          if (risk.isHard) chip.classList.add('hard');
          chip.textContent = lookupTermsZh(risk.name || risk.key || '');
          if (risk.description) chip.title = lookupTermsZh(risk.description);
          line.appendChild(chip);
        });
        card.appendChild(line);
      }
      missions.appendChild(card);
    });
    block.appendChild(missions);

    const mods = (arch.personalModifiers || []).filter((p) => p && (p.name || p.key));
    if (mods.length) {
      const line = document.createElement('div');
      line.className = 'arch-mods';
      const label = document.createElement('span');
      label.className = 'arch-tag mod';
      label.textContent = '个人修正';
      line.appendChild(label);
      mods.forEach((mod) => {
        const chip = document.createElement('span');
        chip.className = 'arch-mod-chip';
        chip.textContent = lookupTermsZh(mod.name || mod.key || '');
        if (mod.description) chip.title = lookupTermsZh(mod.description);
        line.appendChild(chip);
      });
      block.appendChild(line);
    }
    listEl.appendChild(block);
  });
}

function renderArchimedeas(list) {
  const all = (Array.isArray(list) ? list : []).filter((a) => a && !isExpired(a.expiry));
  const deep = all.filter((a) => getArchimedeaKind(a) === 'deep');
  const temporal = all.filter((a) => getArchimedeaKind(a) === 'temporal');
  renderArchimedeaList(document.getElementById('archimedeasDeepList'), deep, '暂无深层科研任务');
  renderArchimedeaList(document.getElementById('archimedeasTemporalList'), temporal, '暂无时光科研任务');
}

// ---------- 首页沉沦之地 ----------
const DESCENDIA_TYPE_ZH = {
  DT_EXCAVATION: '挖掘',
  DT_MIMICS: '拟态',
  DT_BREAK_TARGETS: '破坏目标',
  DT_PRESURE_GAUGE: '压力计',
  DT_RACE: '竞速',
  DT_EXTERMINATE: '歼灭',
  DT_PROTOFRAME: '原型战甲',
  DT_INTERCEPTION: '拦截',
  DT_BOSS: '首领',
  DT_NETRACELLS: '衰退室',
  DT_ALCHEMY: '元素转换',
  DT_LOOT: '搜刮',
  DT_SHRINE_DEFENSE: '圣殿防御',
  DT_SABOTAGE_DEFENSE: '破坏防御',
  DT_DEFENSE: '防御',
  DT_CAPTURE: '捕获',
};

function renderDescendia(data) {
  const listEl = document.getElementById('descendiaList');
  if (!listEl) return;
  listEl.textContent = '';
  const challenges = Array.isArray(data?.challenges) ? [...data.challenges] : [];
  if (!challenges.length || (data?.expiry && isExpired(data.expiry))) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无沉沦之地挑战';
    empty.appendChild(b);
    listEl.appendChild(empty);
    return;
  }
  challenges.sort((a, b) => (a?.index ?? 0) - (b?.index ?? 0));
  challenges.forEach((challenge) => {
    const card = document.createElement('div');
    card.className = 'mini-card descendia-card';
    const row = document.createElement('div');
    row.className = 'mini-title inline';
    const typeLabel = DESCENDIA_TYPE_ZH[challenge.typeKey]
      || lookupTermsZh(challenge.typeKey || challenge.type || '');
    const challengeText = lookupTermsZh(challenge.challenge || challenge.challengeKey || '');
    const text = document.createElement('span');
    text.className = 'mini-title-text';
    text.textContent = `${challenge.index ?? ''}. ${[typeLabel, challengeText].filter(Boolean).join(' · ')}`.trim();
    row.appendChild(text);
    card.appendChild(row);
    const extras = [
      ...(challenge.auras || []).map((a) => a?.name),
      ...(challenge.specs || []).map((s) => s?.name),
    ].filter(Boolean);
    if (extras.length) card.title = extras.join(' · ');
    listEl.appendChild(card);
  });
}

// ---------- 首页仲裁 ----------
const ARB_RANGE_OPTIONS = [
  ['all', '全部排期'],
  ['6', '未来 6 小时'],
  ['12', '未来 12 小时'],
  ['24', '未来 24 小时'],
  ['72', '未来 3 天'],
  ['168', '未来 7 天'],
  ['720', '未来 30 天'],
];

function getArbRangeValue() {
  const v = arbRangeFilterEl?.value;
  if (v) return v;
  return prefs?.arbRange || '72';
}

function getArbRangeHours(value) {
  return value === 'all' || !value ? 0 : Number(value);
}

function applyArbRangePref(value) {
  const v = String(value ?? 'all');
  const valid = ARB_RANGE_OPTIONS.some(([val]) => val === v) ? v : 'all';
  if (typeof prefs === 'object') {
    prefs.arbRange = valid;
    savePrefs();
  }
  if (arbRangeFilterEl && arbRangeFilterEl.value !== valid) arbRangeFilterEl.value = valid;
  return valid;
}

function isArbitrationActive(arb) {
  if (!arb || arb.expired) return false;
  if (isExpired(arb.expiry)) return false;
  const typeKey = String(arb.typeKey || arb.type || '').toLowerCase();
  if (!arb.info && (typeKey === 'unknown' || /^solnode0+$/i.test(arb.nodeKey || arb.node || ''))) {
    return false;
  }
  return true;
}

function buildTierInfo(tier) {
  const wrap = document.createElement('div');
  wrap.className = 'mini-sub arb-tier';
  if (!tier) return wrap;
  if (tier.grade) {
    const tag = document.createElement('span');
    tag.className = 'arb-grade';
    tag.textContent = `${tier.grade} 级`;
    if (tier.color) {
      tag.style.color = tier.color;
      tag.style.borderColor = tier.color;
    }
    wrap.appendChild(tag);
  }
  const bits = [];
  if (tier.label) bits.push(tier.label);
  if (tier.efficiency !== null && tier.efficiency !== undefined && tier.efficiency !== '') {
    bits.push(`效率 ${tier.efficiency}`);
  }
  if (bits.length) {
    const text = document.createElement('span');
    text.className = 'arb-tier-text';
    text.textContent = bits.join(' · ');
    wrap.appendChild(text);
  }
  if (tier.notes) wrap.title = tier.notes;
  return wrap;
}

function createArbitrationCard(arb) {
  const info = arb.info || {};
  const card = document.createElement('div');
  card.className = 'mini-card';

  const typeRaw = /[\u4e00-\u9fff]/.test(arb.type || '')
    ? arb.type
    : (info.missionType || arb.type || '');
  const missionType = localizeMissionType(typeRaw, arb.typeKey);

  let nodeText = info.name
    ? (info.planet ? `${info.name} (${info.planet})` : info.name)
    : (arb.node || arb.nodeKey || '');
  if (nodeText && !/[\u4e00-\u9fff]/.test(nodeText)) {
    nodeText = localizeFissureNode({ node: nodeText });
  }

  const row = document.createElement('div');
  row.className = 'mini-title inline';
  const text = document.createElement('span');
  text.className = 'mini-title-text';
  text.textContent = [missionType, nodeText].filter(Boolean).join(' · ');
  row.appendChild(text);
  if (arb.expiry) {
    const cd = document.createElement('span');
    cd.dataset.localCountdown = arb.expiry;
    cd.textContent = formatRemaining(arb.expiry, true);
    row.appendChild(cd);
  }
  card.appendChild(row);

  const enemy = localizeFaction(info.enemy || arb.enemy);
  if (enemy) {
    const sub = document.createElement('div');
    sub.className = 'mini-sub';
    sub.textContent = `敌人：${enemy}`;
    card.appendChild(sub);
  }

  if (arb.tier) card.appendChild(buildTierInfo(arb.tier));

  const next = arb.next;
  if (next) {
    const nextInfo = next.info || {};
    const nextType = localizeMissionType(
      nextInfo.missionType || next.type || '',
      next.typeKey,
    );
    let nextNode = nextInfo.name
      ? (nextInfo.planet ? `${nextInfo.name} (${nextInfo.planet})` : nextInfo.name)
      : (next.name || '');
    if (nextNode && !/[\u4e00-\u9fff]/.test(nextNode)) {
      nextNode = localizeFissureNode({ node: nextNode });
    }
    const nextTime = new Date(nextInfo.start ? nextInfo.start * 1000 : next.activation);
    const timeText = Number.isNaN(nextTime.getTime())
      ? ''
      : nextTime.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const parts = [`下一个：${[nextType, nextNode].filter(Boolean).join(' · ')}`];
    if (next.tier) {
      const tierText = [next.tier.grade && `${next.tier.grade} 级`, next.tier.label]
        .filter(Boolean)
        .join(' ');
      if (tierText) parts.push(tierText);
    }
    if (timeText) parts.push(`${timeText} 开始`);
    const nextRow = document.createElement('div');
    nextRow.className = 'mini-sub arb-next';
    nextRow.textContent = parts.join(' · ');
    card.appendChild(nextRow);
  }

  return card;
}

function createUpcomingArbitrationCard(item) {
  const info = item.info || {};
  const card = document.createElement('div');
  card.className = 'mini-card';

  const row = document.createElement('div');
  row.className = 'mini-title inline';
  const text = document.createElement('span');
  text.className = 'mini-title-text';
  const itemType = localizeMissionType(info.missionType || item.type || '', item.typeKey);
  let itemNode = info.name
    ? (info.planet ? `${info.name} (${info.planet})` : info.name)
    : '';
  if (itemNode && !/[\u4e00-\u9fff]/.test(itemNode)) {
    itemNode = localizeFissureNode({ node: itemNode });
  }
  text.textContent = [itemType, itemNode].filter(Boolean).join(' · ');
  row.appendChild(text);

  const when = new Date(info.start ? info.start * 1000 : item.activation);
  if (!Number.isNaN(when.getTime())) {
    const clock = when.toLocaleTimeString('zh-CN', {
      hour: '2-digit', minute: '2-digit', hour12: false,
    });
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    let day = '';
    if (when.toDateString() === tomorrow.toDateString()) day = '明天 ';
    else if (when.toDateString() !== now.toDateString()) {
      day = `${when.getMonth() + 1}/${when.getDate()} `;
    }
    const timeEl = document.createElement('span');
    timeEl.className = 'arb-time';
    timeEl.textContent = `${day}${clock}`;
    row.appendChild(timeEl);
  }
  card.appendChild(row);

  if (item.tier) card.appendChild(buildTierInfo(item.tier));

  return card;
}

function renderArbitration(arb) {
  const listEl = document.getElementById('arbitrationList');
  if (!listEl) return;
  listEl.textContent = '';
  if (!isArbitrationActive(arb)) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无仲裁';
    empty.appendChild(b);
    listEl.appendChild(empty);
    return;
  }
  listEl.appendChild(createArbitrationCard(arb));
  const upcoming = Array.isArray(arb.upcoming) ? arb.upcoming : [];
  if (upcoming.length) {
    const head = document.createElement('div');
    head.className = 'duviri-cat arb-range';
    const title = document.createElement('span');
    title.textContent = '未来效率任务';
    head.appendChild(title);
    const select = document.createElement('select');
    select.className = 'arb-range-select';
    ARB_RANGE_OPTIONS.forEach(([value, label]) => {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = label;
      select.appendChild(opt);
    });
    const current = getArbRangeValue();
    select.value = ARB_RANGE_OPTIONS.some(([val]) => val === current) ? current : 'all';
    select.addEventListener('change', async () => {
      applyArbRangePref(select.value);
      await Promise.all([loadArbitration(), loadArbTiersByRange()]);
      applyArbFilters();
    });
    head.appendChild(select);
    listEl.appendChild(head);
    upcoming.forEach((item) => listEl.appendChild(createUpcomingArbitrationCard(item)));
  }
}

async function loadArbitration() {
  try {
    const arb = await window.api?.arbitration?.(getArbRangeHours(getArbRangeValue()));
    latestArbitration = arb || null;
    arbitrationExpiryMs = arb?.expiry ? Date.parse(arb.expiry) : 0;
    renderArbitration(arb);
    renderArbSummary();
  } catch {
    latestArbitration = null;
    arbitrationExpiryMs = 0;
    renderArbSummary();
    const listEl = document.getElementById('arbitrationList');
    if (!listEl) return;
    listEl.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '仲裁加载失败';
    empty.appendChild(b);
    listEl.appendChild(empty);
  }
}

// ---------- 仲裁页面 ----------
const arbTableEl = document.getElementById('arbTable');
const arbSearchEl = document.getElementById('arbSearch');
const arbGradeFilterEl = document.getElementById('arbGradeFilter');
const arbPlanetFilterEl = document.getElementById('arbPlanetFilter');
const arbTypeFilterEl = document.getElementById('arbTypeFilter');
const arbRangeFilterEl = document.getElementById('arbRangeFilter');
const arbFilterResetEl = document.getElementById('arbFilterReset');
const arbCountEl = document.getElementById('arbCount');
const arbPagerEl = document.getElementById('arbPager');
const arbPrevPageEl = document.getElementById('arbPrevPage');
const arbNextPageEl = document.getElementById('arbNextPage');
const arbPageInfoEl = document.getElementById('arbPageInfo');
const ARB_PAGE_SIZE = 10;
let arbPage = 1;
let arbTierData = null;
let latestArbitration = null;

function displayNodeName(name) {
  if (!name) return '';
  if (/[\u4e00-\u9fff]/.test(name)) return name;
  return localizeNodePart(name, nodeIndex);
}

function displayPlanet(planet) {
  if (!planet) return '';
  if (/[\u4e00-\u9fff]/.test(planet)) return planet;
  return localizeNodePart(planet, regionIndex);
}

function formatNextStart(sec) {
  if (!sec) return '';
  const d = new Date(sec * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const clock = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.toDateString() === now.toDateString()) return `今天 ${clock}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${clock}`;
}

function buildArbSummaryTitle(item) {
  const info = item?.info || {};
  const type = localizeMissionType(info.missionType || item?.type || '', item?.typeKey);
  const name = displayNodeName(info.name || item?.name || '');
  const planet = displayPlanet(info.planet || item?.planet || '');
  return [type, name && planet ? `${name} (${planet})` : name].filter(Boolean).join(' · ') || '未知任务';
}

function appendArbSummaryEmpty(container, text) {
  container.textContent = '';
  const empty = document.createElement('div');
  empty.className = 'arb-sum-empty';
  empty.textContent = text;
  container.appendChild(empty);
}

function appendArbSummaryContent(container, { title, tier, enemy, timeText, timeNode }) {
  container.textContent = '';
  const titleEl = document.createElement('div');
  titleEl.className = 'arb-sum-title';
  titleEl.textContent = title;
  if (tier?.notes) titleEl.title = tier.notes;
  container.appendChild(titleEl);

  const meta = document.createElement('div');
  meta.className = 'arb-sum-meta';
  if (tier?.grade) {
    const tag = document.createElement('span');
    tag.className = 'arb-grade';
    tag.textContent = `${tier.grade} 级`;
    if (tier.color) {
      tag.style.color = tier.color;
      tag.style.borderColor = tier.color;
    }
    meta.appendChild(tag);
  }
  const parts = [];
  if (tier?.label) parts.push(tier.label);
  if (tier && tier.efficiency !== null && tier.efficiency !== undefined && tier.efficiency !== '') {
    parts.push(`效率 ${tier.efficiency}`);
  }
  if (parts.length) {
    const span = document.createElement('span');
    span.textContent = parts.join(' · ');
    meta.appendChild(span);
  }
  if (enemy) {
    const span = document.createElement('span');
    span.textContent = `敌人：${enemy}`;
    meta.appendChild(span);
  }
  if (meta.childElementCount) container.appendChild(meta);

  if (timeNode) {
    container.appendChild(timeNode);
  } else if (timeText) {
    const time = document.createElement('div');
    time.className = 'arb-sum-time';
    time.textContent = timeText;
    container.appendChild(time);
  }
}

function renderArbSummary() {
  const curEl = document.getElementById('arbCurrentTask');
  const nextEl = document.getElementById('arbNextTask');
  const effEl = document.getElementById('arbNextEffTask');
  if (!curEl || !nextEl || !effEl) return;

  const arb = latestArbitration;
  if (!isArbitrationActive(arb)) {
    appendArbSummaryEmpty(curEl, '暂无仲裁');
    appendArbSummaryEmpty(nextEl, '暂无');
  } else {
    const curTime = document.createElement('div');
    curTime.className = 'arb-sum-time';
    curTime.appendChild(document.createTextNode('剩余 '));
    const cd = document.createElement('span');
    cd.dataset.localCountdown = arb.expiry;
    cd.textContent = formatRemaining(arb.expiry, true);
    curTime.appendChild(cd);
    appendArbSummaryContent(curEl, {
      title: buildArbSummaryTitle(arb),
      tier: arb.tier,
      enemy: localizeFaction(arb.info?.enemy || arb.enemy),
      timeNode: curTime,
    });

    const next = arb.next;
    if (!next) {
      appendArbSummaryEmpty(nextEl, '暂无');
    } else {
      const startSec = next.info?.start
        || (next.activation ? Math.floor(Date.parse(next.activation) / 1000) : 0);
      const startText = formatNextStart(startSec);
      appendArbSummaryContent(nextEl, {
        title: buildArbSummaryTitle(next),
        tier: next.tier,
        enemy: localizeFaction(next.info?.enemy || next.enemy),
        timeText: startText ? `开始 ${startText}` : '即将开始',
      });
    }
  }

  const items = Array.isArray(arbTierData?.items) ? arbTierData.items : [];
  const nextEff = items.find(
    (it) => it?.grade && it.efficiency !== null && it.efficiency !== undefined && it.efficiency !== '',
  );
  if (!nextEff) {
    appendArbSummaryEmpty(effEl, '当前范围内暂无效率任务');
    return;
  }
  appendArbSummaryContent(effEl, {
    title: buildArbSummaryTitle(nextEff),
    tier: {
      grade: nextEff.grade,
      label: nextEff.label,
      color: nextEff.color,
      efficiency: nextEff.efficiency,
      notes: nextEff.notes,
    },
    enemy: localizeFaction(nextEff.enemy || ''),
    timeText: `开始 ${formatNextStart(nextEff.start)}`,
  });
}

function buildArbRow(item) {
  const row = document.createElement('div');
  row.className = 'arb-row';

  const grade = document.createElement('span');
  grade.className = 'arb-grade arb-row-grade';
  grade.textContent = item.grade ? `${item.grade} 级` : '未评级';
  if (item.color) {
    grade.style.color = item.color;
    grade.style.borderColor = item.color;
  } else {
    grade.style.color = 'var(--muted)';
    grade.style.borderColor = 'var(--line)';
  }
  row.appendChild(grade);

  const main = document.createElement('div');
  main.className = 'arb-row-main';
  const title = document.createElement('div');
  title.className = 'arb-row-title';
  const type = localizeMissionType(item.type || '');
  const name = displayNodeName(item.name);
  const planet = displayPlanet(item.planet);
  title.textContent = [type, name && planet ? `${name} (${planet})` : name]
    .filter(Boolean)
    .join(' · ');
  main.appendChild(title);

  const subParts = [];
  if (item.label) subParts.push(item.label);
  if (item.enemy) subParts.push(localizeFaction(item.enemy));
  if (item.notes) subParts.push(item.notes);
  const sub = document.createElement('div');
  sub.className = 'arb-row-sub';
  sub.textContent = subParts.join(' · ');
  main.appendChild(sub);
  row.appendChild(main);

  const eff = document.createElement('div');
  eff.className = 'arb-row-eff';
  const hasEff = item.efficiency !== null && item.efficiency !== undefined && item.efficiency !== '';
  eff.textContent = hasEff ? `效率 ${item.efficiency}` : (item.grade === 'SP' ? '特殊' : '—');
  row.appendChild(eff);

  const time = document.createElement('div');
  time.className = 'arb-row-next';
  time.textContent = formatNextStart(item.start);
  row.appendChild(time);

  if (item.notes) row.title = item.notes;
  return row;
}

function renderArbTable() {
  if (!arbTierData) return;
  const items = Array.isArray(arbTierData.items) ? arbTierData.items : [];
  const keyword = (arbSearchEl?.value || '').trim().toLowerCase();
  const grade = arbGradeFilterEl?.value || '';
  const planet = arbPlanetFilterEl?.value || '';
  const type = arbTypeFilterEl?.value || '';

  const filtered = items.filter((item) => {
    if (grade === '__none__') {
      if (item.grade) return false;
    } else if (grade && item.grade !== grade) {
      return false;
    }
    if (planet && displayPlanet(item.planet) !== planet) return false;
    if (type && localizeMissionType(item.type || '') !== type) return false;
    if (keyword) {
      const hay = [
        item.name, displayNodeName(item.name), item.planet, displayPlanet(item.planet),
        item.type, localizeMissionType(item.type || ''), item.enemy, localizeFaction(item.enemy || ''),
        item.grade, item.label, item.notes,
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });

  if (arbCountEl) arbCountEl.textContent = `共 ${filtered.length} 项`;
  if (!arbTableEl) return;
  arbTableEl.textContent = '';
  if (!filtered.length) {
    if (arbPagerEl) arbPagerEl.hidden = true;
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '没有符合条件的仲裁排期';
    empty.appendChild(b);
    arbTableEl.appendChild(empty);
    return;
  }
  const totalPages = Math.max(1, Math.ceil(filtered.length / ARB_PAGE_SIZE));
  if (arbPage > totalPages) arbPage = totalPages;
  if (arbPage < 1) arbPage = 1;
  const start = (arbPage - 1) * ARB_PAGE_SIZE;
  filtered.slice(start, start + ARB_PAGE_SIZE).forEach((item) => arbTableEl.appendChild(buildArbRow(item)));
  arbTableEl.scrollTop = 0;
  if (arbPagerEl) arbPagerEl.hidden = filtered.length <= ARB_PAGE_SIZE;
  if (arbPageInfoEl) arbPageInfoEl.textContent = `第 ${arbPage} / ${totalPages} 页`;
  if (arbPrevPageEl) arbPrevPageEl.disabled = arbPage <= 1;
  if (arbNextPageEl) arbNextPageEl.disabled = arbPage >= totalPages;
}

function applyArbFilters() {
  arbPage = 1;
  renderArbTable();
}

function fillArbFilterOptions(data) {
  const items = Array.isArray(data?.items) ? data.items : [];
  const rules = Array.isArray(data?.rules) ? data.rules : [];
  if (arbGradeFilterEl) {
    const current = arbGradeFilterEl.value;
    arbGradeFilterEl.textContent = '';
    const all = document.createElement('option');
    all.value = '';
    all.textContent = '全部等级';
    arbGradeFilterEl.appendChild(all);
    (rules.length ? rules.map((r) => r.grade) : [...new Set(items.map((n) => n.grade))])
      .filter(Boolean)
      .forEach((g) => {
        const rule = rules.find((r) => r.grade === g) || {};
        const opt = document.createElement('option');
        opt.value = g;
        opt.textContent = `${g}${rule.label ? ` · ${rule.label}` : ''}`;
        arbGradeFilterEl.appendChild(opt);
      });
    const unrated = document.createElement('option');
    unrated.value = '__none__';
    unrated.textContent = '未评级';
    arbGradeFilterEl.appendChild(unrated);
    arbGradeFilterEl.value = current;
    if (arbGradeFilterEl.value !== current) arbGradeFilterEl.value = '';
  }
  const fillSelect = (el, placeholder, values) => {
    if (!el) return;
    const current = el.value;
    el.textContent = '';
    const all = document.createElement('option');
    all.value = '';
    all.textContent = placeholder;
    el.appendChild(all);
    values.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      el.appendChild(opt);
    });
    el.value = values.includes(current) ? current : '';
  };
  fillSelect(
    arbPlanetFilterEl,
    '全部星球',
    [...new Set(items.map((n) => displayPlanet(n.planet)).filter(Boolean))],
  );
  fillSelect(
    arbTypeFilterEl,
    '全部任务',
    [...new Set(items.map((n) => localizeMissionType(n.type || '')).filter(Boolean))],
  );
}

async function loadArbTiersByRange() {
  const rawRange = arbRangeFilterEl?.value || 'all';
  const hours = rawRange === 'all' ? 0 : Number(rawRange);
  try {
    const data = await window.api?.arbitrationTiers?.(hours);
    if (data && Array.isArray(data.items)) {
      arbTierData = data;
      fillArbFilterOptions(data);
      renderArbSummary();
    }
  } catch (err) {
    console.error('[arb] 加载评级列表失败：', err);
  }
}

function openArbitrationPage() {
  switchView('arbitration');
}

async function loadArbitrationPage() {
  if (arbTableEl && !arbTierData) {
    arbTableEl.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '加载中…';
    empty.appendChild(b);
    arbTableEl.appendChild(empty);
  }
  await Promise.all([loadArbTiersByRange(), loadArbitration()]);
  renderArbSummary();
  renderArbTable();
}

document.getElementById('btnOpenArbList')?.addEventListener('click', openArbitrationPage);
document.getElementById('btnArbBack')?.addEventListener('click', () => switchView('home'));
document.getElementById('btnCategoryBack')?.addEventListener('click', () => switchView('home'));
document.getElementById('btnFollowedBack')?.addEventListener('click', () => switchView('home'));
document.getElementById('btnAddFollowed')?.addEventListener('click', openFollowedPicker);
document.getElementById('followedPickerClose')?.addEventListener('click', closeFollowedPicker);
document.getElementById('followedPickerModal')?.addEventListener('click', (e) => {
  if (e.target.id === 'followedPickerModal') closeFollowedPicker();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeFollowedPicker();
});
arbSearchEl?.addEventListener('input', applyArbFilters);
arbGradeFilterEl?.addEventListener('change', applyArbFilters);
arbPlanetFilterEl?.addEventListener('change', applyArbFilters);
arbTypeFilterEl?.addEventListener('change', applyArbFilters);
arbRangeFilterEl?.addEventListener('change', async () => {
  applyArbRangePref(arbRangeFilterEl.value);
  await Promise.all([loadArbTiersByRange(), loadArbitration()]);
  applyArbFilters();
});
arbPrevPageEl?.addEventListener('click', () => {
  if (arbPage > 1) {
    arbPage -= 1;
    renderArbTable();
  }
});
arbNextPageEl?.addEventListener('click', () => {
  arbPage += 1;
  renderArbTable();
});
arbFilterResetEl?.addEventListener('click', async () => {
  if (arbSearchEl) arbSearchEl.value = '';
  if (arbGradeFilterEl) arbGradeFilterEl.value = '';
  if (arbPlanetFilterEl) arbPlanetFilterEl.value = '';
  if (arbTypeFilterEl) arbTypeFilterEl.value = '';
  applyArbRangePref('all');
  await Promise.all([loadArbTiersByRange(), loadArbitration()]);
  applyArbFilters();
});

async function loadMiscData() {
  try {
    const ws = await window.api?.worldState();
    if (!ws) return;
    serverOffset = (Date.parse(ws.timestamp) - Date.now()) || 0;
    tickResetCountdowns();
    renderFissureList(ws.fissures);
    renderInvasions(ws.invasions);
    renderSyndicateMissions(ws.syndicateMissions);
    renderSteelPath(ws.steelPath);
    renderSteelRotation(ws.steelPath);
    let steelIncursions = null;
    try {
      steelIncursions = await window.api?.steelIncursions?.();
    } catch {
      steelIncursions = null;
    }
    if (!steelIncursions?.nodes?.length && ws.steelPath?.incursions?.nodes?.length) {
      steelIncursions = ws.steelPath.incursions;
    }
    renderSteelIncursions(steelIncursions);
    await preloadTraderTranslations({
      inventory: (ws.dailyDeals || []).map((deal) => ({
        item: deal?.item || deal?.itemName || deal?.name || '',
      })),
    });
    renderDailyDeals(ws.dailyDeals);
    renderArchimedeas(ws.archimedeas);
    renderDescendia(ws.descendia);
    renderCycleList(ws);
    renderNightwave(ws.nightwave);
    await renderDuviriCycle(ws.duviriCycle);
  } catch {
    // 单块加载失败不影响其它区域
  }
}

// ---------- 商人页面（虚空商人 / Vault宝库） ----------
const traderOverviewEl = document.getElementById('traderOverview');
const traderInventoryEl = document.getElementById('traderInventory');
const traderCountEl = document.getElementById('traderCount');
const vaultOverviewEl = document.getElementById('vaultOverview');
const vaultInventoryEl = document.getElementById('vaultInventory');
const vaultCountEl = document.getElementById('vaultCount');

function localizeTraderLocation(location) {
  const raw = String(location || '').trim();
  if (!raw) return '未知地点';
  if (/[\u4e00-\u9fff]/.test(raw)) return raw;
  const m = raw.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (m) {
    const base = localizeNodePart(m[1], nodeIndex);
    const regionRaw = m[2].trim();
    const region = NODE_REGION_ZH[regionRaw.toLowerCase()] || localizeNodePart(regionRaw, regionIndex);
    return `${base} (${region})`;
  }
  return localizeNodePart(raw, nodeIndex) || raw;
}

function isTraderActive(trader) {
  if (!trader) return false;
  if (typeof trader.active === 'boolean') return trader.active;
  const now = Date.now() + serverOffset;
  const act = Date.parse(trader.activation);
  const exp = Date.parse(trader.expiry);
  if (Number.isFinite(act) && now < act) return false;
  if (Number.isFinite(exp) && now >= exp) return false;
  return Number.isFinite(act) || Number.isFinite(exp);
}

function formatTraderDateTime(value) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleString('zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function createTraderOverviewCard(label, valueEl, subText, highlight) {
  const card = document.createElement('div');
  card.className = 'trader-o-card';
  if (highlight) card.classList.add('active');
  const labelEl = document.createElement('div');
  labelEl.className = 'trader-o-label';
  labelEl.textContent = label;
  card.appendChild(labelEl);
  card.appendChild(valueEl);
  if (subText) {
    const sub = document.createElement('div');
    sub.className = 'trader-o-sub';
    sub.textContent = subText;
    card.appendChild(sub);
  }
  return card;
}

const traderNameTranslations = new Map();

function collectTraderLookupNames(rawText) {
  const raw = String(rawText || '').trim();
  const names = new Set();
  const add = (value) => {
    const text = String(value || '').trim();
    if (text) names.add(text);
  };
  const addWithBase = (value) => {
    const text = String(value || '').trim();
    if (!text) return;
    add(text);
    const base = text.replace(/\s+Prime$/i, '').trim();
    if (base) add(base);
  };
  add(raw);

  const relic = raw.match(/^T(\d)\s+Void\s+Projection\s+(.+?)\s+Vault\s+[A-Z]\s+(?:Bronze|Silver|Gold)$/i);
  if (relic) relic[2].trim().split(/\s+/).forEach(addWithBase);

  const pack = raw.match(/^M\s*P\s*V\s+(.+?)\s+(Single|Dual)\s+Pack$/i);
  if (pack) {
    addWithBase(pack[1]);
    const base = pack[1].trim().replace(/\s+Prime$/i, '');
    base.split(/\s+/).forEach((w) => {
      addWithBase(w);
      add(`${w} Prime`);
    });
  }

  const accessories = raw.match(/^M\s*P\s*V\s+(.+?)\s+Sent\s+Accessories$/i);
  if (accessories) addWithBase(accessories[1]);

  const armorSet = raw.match(/^M\s*P\s*V\s+(.+?)\s+Armor\s+Set$/i);
  if (armorSet) addWithBase(armorSet[1]);

  const bobble = raw.match(/^(.+?)\s+Bobble\s*Head$/i);
  if (bobble) addWithBase(bobble[1]);

  const sentinel = raw.match(/^(.+?)\s+Sentinel\s+Power\s+Suit$/i);
  if (sentinel) addWithBase(sentinel[1]);

  const sidearm = raw.match(/^Prime\s+(.+?)\s+Sidearm\s+Weapon$/i);
  if (sidearm) addWithBase(sidearm[1]);

  const halo = raw.match(/^Prime\s+(.+?)\s+Halo\s+Crown$/i);
  if (halo) addWithBase(halo[1]);

  const primePrefix = raw.match(/^Prime\s+(.+)$/i);
  if (primePrefix) addWithBase(primePrefix[1]);

  raw.split(/\s+/).forEach((w) => {
    if (/^[A-Za-z][A-Za-z-]*$/.test(w) && w.length > 1) add(w);
  });
  return [...names];
}

async function preloadTraderTranslations(trader) {
  const inventory = Array.isArray(trader?.inventory) ? trader.inventory : [];
  const names = new Set();
  inventory.forEach((item) => {
    const raw = item?.item || item?.itemName || item?.name || '';
    collectTraderLookupNames(raw).forEach((n) => names.add(n));
  });
  if (!names.size) return;
  try {
    const map = await window.api?.translateItems?.([...names]);
    if (map && typeof map === 'object') {
      Object.entries(map).forEach(([en, zh]) => {
        const key = String(en).trim().toLowerCase();
        if (key && typeof zh === 'string' && zh && zh.trim().toLowerCase() !== key) {
          traderNameTranslations.set(key, zh);
        }
      });
    }
  } catch {
    // 翻译失败时回退为原名
  }
}

function translateTraderPrimeName(name) {
  const raw = String(name || '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  const wfZh = traderNameTranslations.get(lower);
  if (wfZh) return wfZh;
  const term = itemNameIndex?.get(lower);
  if (term) return term;
  const primeSuffix = raw.match(/^(.+?)\s+Prime$/i);
  if (primeSuffix) {
    const base = translateTraderPrimeName(primeSuffix[1]);
    return /Prime$/i.test(base) ? base : `${base} Prime`;
  }
  if (/\s/.test(raw)) {
    return raw.split(/\s+/).map((w) => translateTraderPrimeName(w)).join(' / ');
  }
  return raw;
}

// 通过物品内部资源路径（uniqueName 末段）查官方中文名，与参考站 warframe-nexus 的 localize.js 一致
function lookupTraderInternalName(uniqueName) {
  const text = String(uniqueName || '').trim();
  if (!text || !itemInternalNameIndex?.size) return '';
  const leaf = text.split('/').filter(Boolean).pop() || '';
  const id = leaf.replace(/[^A-Za-z0-9_']/g, '').toLowerCase();
  return id ? (itemInternalNameIndex.get(id) || '') : '';
}

function translateTraderItemName(item) {
  const raw = String(item?.item || item?.itemName || item?.name || '').trim();
  if (!raw) return '未知商品';
  const internalZh = lookupTraderInternalName(item?.uniqueName);
  if (internalZh) return internalZh;
  if (/[\u4e00-\u9fff]/.test(raw)) return raw;
  const lower = raw.toLowerCase();
  const wfDirect = traderNameTranslations.get(lower);
  if (wfDirect) return wfDirect;
  const direct = itemNameIndex?.get(lower);
  if (direct) return direct;

  const relic = raw.match(/^T(\d)\s+Void\s+Projection\s+(.+?)\s+Vault\s+[A-Z]\s+(?:Bronze|Silver|Gold)$/i);
  if (relic) {
    const names = relic[2].trim().split(/\s+/)
      .map((w) => translateTraderPrimeName(w))
      .join(' / ');
    return `${names} 遗物T${relic[1]}`;
  }

  const pack = raw.match(/^M\s*P\s*V\s+(.+?)\s+(Single|Dual)\s+Pack$/i);
  if (pack) {
    const core = pack[1].trim();
    if (/^single$/i.test(pack[2])) {
      return `${translateTraderPrimeName(core)} 全装包`;
    }
    const hasPrime = /\s+Prime$/i.test(core);
    const base = hasPrime ? core.replace(/\s+Prime$/i, '') : core;
    const names = base.split(/\s+/).map((w) => translateTraderPrimeName(w)).join(' / ');
    return `${names}${hasPrime ? ' Prime' : ''} 双甲全装包`;
  }

  const accessories = raw.match(/^M\s*P\s*V\s+(.+?)\s+Sent\s+Accessories$/i);
  if (accessories) return `${translateTraderPrimeName(accessories[1])} 守护配件`;

  const armorSet = raw.match(/^M\s*P\s*V\s+(.+?)\s+Armor\s+Set$/i);
  if (armorSet) return `${translateTraderPrimeName(armorSet[1])} 护甲套装`;

  const bobble = raw.match(/^(.+?)\s+Bobble\s*Head$/i);
  if (bobble) return `${translateTraderPrimeName(bobble[1])} 摇头娃娃`;

  const sentinel = raw.match(/^(.+?)\s+Sentinel\s+Power\s+Suit$/i);
  if (sentinel) return translateTraderPrimeName(sentinel[1]);

  const sidearm = raw.match(/^Prime\s+(.+?)\s+Sidearm\s+Weapon$/i);
  if (sidearm) return `${translateTraderPrimeName(sidearm[1])} Prime`;

  const halo = raw.match(/^Prime\s+(.+?)\s+Halo\s+Crown$/i);
  if (halo) return `${translateTraderPrimeName(halo[1])} Prime 光环头冠`;

  const meleeDangle = raw.match(/^Prime\s+.+?\s+Melee\s+Dangle$/i);
  if (meleeDangle) return 'Prime 近战挂饰';

  const primePrefix = raw.match(/^Prime\s+(.+)$/i);
  if (primePrefix) return `${translateTraderPrimeName(primePrefix[1])} Prime`;

  return translateTraderPrimeName(raw) || raw;
}

function getVaultRotationWarframes(trader) {
  const inventory = Array.isArray(trader?.inventory) ? trader.inventory : [];
  const dualNames = [];
  const singleNames = [];
  for (const item of inventory) {
    const raw = String(item?.item || item?.itemName || item?.name || '').trim();
    if (!raw) continue;
    const dual = raw.match(/^M\s*P\s*V\s+(.+?)\s+Dual\s+Pack$/i);
    if (dual) {
      const core = dual[1].trim();
      const hasPrime = /\s+Prime$/i.test(core);
      const base = hasPrime ? core.replace(/\s+Prime$/i, '') : core;
      const names = base.split(/\s+/).map((w) => translateTraderPrimeName(w)).join(' / ');
      const text = `${names}${hasPrime ? ' Prime' : ''}`;
      if (text && !dualNames.includes(text)) dualNames.push(text);
      continue;
    }
    const single = raw.match(/^M\s*P\s*V\s+(.+?)\s+Single\s+Pack$/i);
    if (single) {
      const name = translateTraderPrimeName(single[1].trim());
      if (name && !singleNames.includes(name)) singleNames.push(name);
    }
  }
  if (dualNames.length) return dualNames.join(' / ');
  return singleNames.join(' / ');
}

function formatVoidTraderPrices(item) {
  const prices = [];
  if (item.ducats !== null && item.ducats !== undefined && item.ducats !== '') {
    prices.push({ text: `${item.ducats} 杜卡德`, className: 'ducats' });
  }
  if (item.credits !== null && item.credits !== undefined && item.credits !== '') {
    const n = Number(item.credits);
    prices.push({
      text: `${Number.isFinite(n) ? n.toLocaleString('zh-CN') : item.credits} 星币`,
      className: 'credits',
    });
  }
  return prices;
}

function formatVaultTraderPrices(item) {
  const prices = [];
  if (item.ducats !== null && item.ducats !== undefined && item.ducats !== '') {
    prices.push({ text: `使用${item.ducats}个御品阿耶精华`, className: 'ducats' });
  }
  if (item.credits !== null && item.credits !== undefined && item.credits !== '') {
    prices.push({ text: `使用${item.credits}个阿耶精华`, className: 'credits' });
  }
  return prices;
}

function renderTraderPage(trader, cfg) {
  const { overviewEl, inventoryEl, countEl } = cfg;
  if (!overviewEl || !inventoryEl) return;
  overviewEl.textContent = '';
  inventoryEl.textContent = '';
  if (countEl) countEl.textContent = '';

  const data = trader && typeof trader === 'object' ? trader : null;
  const active = isTraderActive(data);
  const now = Date.now() + serverOffset;
  const actMs = Date.parse(data?.activation);
  const expMs = Date.parse(data?.expiry);
  const upcoming = !active && Number.isFinite(actMs) && now < actMs;
  const ended = !active && Number.isFinite(expMs) && now >= expMs;

  // 状态
  const stateValue = document.createElement('div');
  stateValue.className = 'trader-o-value';
  const badge = document.createElement('span');
  badge.className = 'trader-state-badge';
  if (active) badge.classList.add('on');
  badge.textContent = active
    ? cfg.activeLabel
    : upcoming ? cfg.upcomingLabel : ended ? cfg.endedLabel : cfg.inactiveLabel;
  stateValue.appendChild(badge);
  const charName = document.createElement('span');
  charName.className = 'trader-o-char';
  const rotationWarframes = data && cfg.getRotationWarframes
    ? cfg.getRotationWarframes(data)
    : '';
  charName.textContent = rotationWarframes || data?.character || cfg.defaultCharacter;
  stateValue.appendChild(charName);
  overviewEl.appendChild(
    createTraderOverviewCard('状态', stateValue, data ? '' : cfg.noDataText, active),
  );

  // 地点
  const rawLocation = data?.location || '';
  const location = localizeTraderLocation(rawLocation);
  const locationValue = document.createElement('div');
  locationValue.className = 'trader-o-value trader-o-location';
  locationValue.textContent = location;
  locationValue.title = rawLocation || location;
  const locationSub = [
    data ? (active ? cfg.locationActiveLabel : cfg.locationUpcomingLabel) : '',
    location !== rawLocation && rawLocation ? rawLocation : '',
  ].filter(Boolean).join(' · ');
  overviewEl.appendChild(createTraderOverviewCard('地点', locationValue, locationSub, false));

  // 时间
  const timeLabel = active ? cfg.activeTimeLabel : upcoming ? cfg.upcomingTimeLabel : '周期时间';
  const timeValue = document.createElement('div');
  timeValue.className = 'trader-o-value trader-o-time';
  if ((active && Number.isFinite(expMs)) || (upcoming && Number.isFinite(actMs))) {
    const target = active ? data.expiry : data.activation;
    const cd = document.createElement('span');
    cd.dataset.countdown = target;
    cd.textContent = formatRemaining(target);
    timeValue.appendChild(cd);
  } else if (active && data?.endString) {
    timeValue.textContent = `剩余 ${data.endString}`;
  } else {
    timeValue.textContent = ended ? cfg.endedLabel : '—';
  }
  const rangeParts = [formatTraderDateTime(data?.activation), formatTraderDateTime(data?.expiry)].filter(Boolean);
  const timeSub = rangeParts.length === 2
    ? `${rangeParts[0]} ~ ${rangeParts[1]}`
    : rangeParts[0] || '';
  overviewEl.appendChild(createTraderOverviewCard(timeLabel, timeValue, timeSub, false));

  // 商品列表
  const inventory = Array.isArray(data?.inventory)
    ? data.inventory.filter((it) => it && (it.item || it.itemName || it.name))
    : [];
  if (countEl) countEl.textContent = inventory.length ? `共 ${inventory.length} 件` : '';
  if (!inventory.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = data
      ? (active ? cfg.activeEmptyText : cfg.inactiveInventoryText)
      : cfg.noDataText;
    empty.appendChild(b);
    inventoryEl.appendChild(empty);
    return;
  }

  inventory.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'trader-item';

    const rawName = item.item || item.itemName || item.name || '未知商品';
    const displayName = translateTraderItemName(item);
    const name = document.createElement('div');
    name.className = 'trader-item-name';
    name.textContent = displayName;
    name.title = displayName === rawName ? rawName : `${displayName}（${rawName}）`;
    row.appendChild(name);

    const prices = document.createElement('div');
    prices.className = 'trader-item-prices';
    const priceItems = cfg.formatPrices(item);
    priceItems.forEach((price) => {
      const el = document.createElement('span');
      el.className = `trader-price ${price.className}`;
      el.textContent = price.text;
      prices.appendChild(el);
    });
    if (!prices.childElementCount) {
      const none = document.createElement('span');
      none.className = 'trader-price';
      none.textContent = '—';
      prices.appendChild(none);
    }
    row.appendChild(prices);
    inventoryEl.appendChild(row);
  });
}

const VOID_TRADER_CONFIG = {
  overviewEl: traderOverviewEl,
  inventoryEl: traderInventoryEl,
  countEl: traderCountEl,
  defaultCharacter: "Baro Ki'Teer",
  activeLabel: '到访中',
  upcomingLabel: '即将到访',
  endedLabel: '已离开',
  inactiveLabel: '未到访',
  noDataText: '暂无虚空商人数据',
  inactiveInventoryText: '虚空商人尚未到访，商品列表暂未公布',
  activeEmptyText: '暂无商品数据',
  locationActiveLabel: '当前所在地点',
  locationUpcomingLabel: '到访地点',
  activeTimeLabel: '离开倒计时',
  upcomingTimeLabel: '到达倒计时',
  formatPrices: formatVoidTraderPrices,
};

const VAULT_TRADER_CONFIG = {
  overviewEl: vaultOverviewEl,
  inventoryEl: vaultInventoryEl,
  countEl: vaultCountEl,
  defaultCharacter: 'Varzia',
  activeLabel: '轮换中',
  upcomingLabel: '即将轮换',
  endedLabel: '已结束',
  inactiveLabel: '未开放',
  noDataText: '暂无 Vault宝库数据',
  inactiveInventoryText: 'Vault宝库尚未开放，商品列表暂未公布',
  activeEmptyText: '暂无商品数据',
  locationActiveLabel: '当前所在地点',
  locationUpcomingLabel: '所在地点',
  activeTimeLabel: '轮换倒计时',
  upcomingTimeLabel: '轮换开始倒计时',
  getRotationWarframes: getVaultRotationWarframes,
  formatPrices: formatVaultTraderPrices,
};

function renderVoidTrader(trader) {
  renderTraderPage(trader, VOID_TRADER_CONFIG);
}

function renderVaultTrader(trader) {
  renderTraderPage(trader, VAULT_TRADER_CONFIG);
}

async function loadTraderData(ipcName, wsKey, renderFn, errorText, inventoryEl) {
  try {
    let trader = null;
    if (window.api?.[ipcName]) {
      trader = await window.api[ipcName]();
    } else {
      trader = (await window.api?.worldState?.())?.[wsKey] || null;
    }
    await preloadTraderTranslations(trader);
    renderFn(trader);
  } catch (err) {
    console.error(`[${ipcName}] 加载失败：`, err);
    renderFn(null);
    if (inventoryEl) {
      inventoryEl.textContent = '';
      const empty = document.createElement('div');
      empty.className = 'empty';
      const b = document.createElement('b');
      b.textContent = errorText;
      empty.appendChild(b);
      inventoryEl.appendChild(empty);
    }
  }
}

function loadVoidTrader() {
  return loadTraderData(
    'voidTrader', 'voidTrader', renderVoidTrader, '虚空商人数据加载失败', traderInventoryEl,
  );
}

function loadVaultTrader() {
  return loadTraderData(
    'vaultTrader', 'vaultTrader', renderVaultTrader, 'Vault宝库数据加载失败', vaultInventoryEl,
  );
}

// ---------- 日历页面 ----------
const calendarOverviewEl = document.getElementById('calendarOverview');
const calendarDaysEl = document.getElementById('calendarDays');
const calendarCountEl = document.getElementById('calendarCount');

function formatCalendarDate(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[2]}-${m[3]}` : String(dateStr || '');
}

function renderCalendarPage(calendar) {
  if (!calendarOverviewEl || !calendarDaysEl) return;
  calendarOverviewEl.textContent = '';
  calendarDaysEl.textContent = '';
  if (calendarCountEl) calendarCountEl.textContent = '';

  if (!calendar) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无日历数据';
    empty.appendChild(b);
    calendarDaysEl.appendChild(empty);
    return;
  }

  const seasonVal = document.createElement('div');
  seasonVal.className = 'trader-o-value';
  seasonVal.textContent = lookupTermsZh(calendar.season || '') || '—';
  calendarOverviewEl.appendChild(createTraderOverviewCard('季节', seasonVal, '', true));

  const yearVal = document.createElement('div');
  yearVal.className = 'trader-o-value';
  yearVal.textContent = calendar.yearIteration !== null && calendar.yearIteration !== undefined
    ? `第 ${calendar.yearIteration} 年`
    : '—';
  calendarOverviewEl.appendChild(createTraderOverviewCard('轮次', yearVal, '', false));

  const timeVal = document.createElement('div');
  timeVal.className = 'trader-o-value trader-o-time';
  if (calendar.expiry && !isExpired(calendar.expiry)) {
    const cd = document.createElement('span');
    cd.dataset.countdown = calendar.expiry;
    cd.textContent = formatRemaining(calendar.expiry);
    timeVal.appendChild(cd);
  } else {
    timeVal.textContent = '—';
  }
  const range = [
    formatTraderDateTime(calendar.activation),
    formatTraderDateTime(calendar.expiry),
  ].filter(Boolean).join(' ~ ');
  calendarOverviewEl.appendChild(createTraderOverviewCard('剩余时间', timeVal, range, false));

  const days = (Array.isArray(calendar.days) ? calendar.days : [])
    .slice()
    .sort((a, b) => Date.parse(a?.date) - Date.parse(b?.date));
  if (!days.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无日历事件';
    empty.appendChild(b);
    calendarDaysEl.appendChild(empty);
    return;
  }

  let totalEvents = 0;
  days.forEach((day) => {
    const card = document.createElement('div');
    card.className = 'calendar-day';
    const head = document.createElement('div');
    head.className = 'calendar-day-head';
    const date = document.createElement('b');
    date.className = 'calendar-date';
    date.textContent = formatCalendarDate(day.date);
    date.title = String(day.date || '');
    head.appendChild(date);
    card.appendChild(head);

    const events = (Array.isArray(day.events) ? day.events : [])
      .filter((ev) => ev && typeof ev === 'object');
    if (!events.length) {
      const none = document.createElement('div');
      none.className = 'calendar-empty';
      none.textContent = '无事件';
      card.appendChild(none);
    } else {
      const evWrap = document.createElement('div');
      evWrap.className = 'calendar-events';
      events.forEach((ev) => {
        totalEvents += 1;
        const row = document.createElement('div');
        row.className = 'calendar-event';
        const lowerType = String(ev.type || '').toLowerCase();
        const tag = document.createElement('span');
        tag.className = 'calendar-event-type';
        if (lowerType.includes('to do')) tag.classList.add('type-todo');
        else if (lowerType.includes('override')) tag.classList.add('type-override');
        else if (lowerType.includes('prize')) tag.classList.add('type-prize');
        tag.textContent = lookupTermsZh(ev.type || '') || ev.type || '事件';
        row.appendChild(tag);

        const body = ev.challenge || ev.upgrade || null;
        const titleText = body
          ? lookupTermsZh(body.title || '')
          : (ev.reward ? lookupTermsZh(ev.reward) : '');
        if (titleText) {
          const t = document.createElement('div');
          t.className = 'calendar-event-title';
          t.textContent = titleText;
          row.appendChild(t);
        }
        if (body?.description) {
          const d = document.createElement('div');
          d.className = 'calendar-event-desc';
          d.textContent = lookupTermsZh(body.description);
          row.appendChild(d);
        }
        evWrap.appendChild(row);
      });
      card.appendChild(evWrap);
    }
    calendarDaysEl.appendChild(card);
  });

  if (calendarCountEl) {
    calendarCountEl.textContent = `共 ${days.length} 天 · ${totalEvents} 项事件`;
  }
}

async function loadCalendar() {
  try {
    const ws = await window.api?.worldState();
    renderCalendarPage(ws?.calendar || null);
  } catch {
    renderCalendarPage(null);
  }
}

// ---------- 刷新与倒计时 ----------
const btnRefresh = document.getElementById('btnRefresh');
const lastRefreshEl = document.getElementById('lastRefresh');
const AUTO_REFRESH_MS = 30 * 60 * 1000;
let refreshing = false;

function markRefreshed() {
  if (!lastRefreshEl) return;
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  lastRefreshEl.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const toastContainer = document.getElementById('toastContainer');
function showToast(message, type = 'success') {
  if (!toastContainer) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('hide');
    setTimeout(() => toast.remove(), 220);
  }, 2600);
}

async function refreshAll() {
  if (refreshing) return;
  refreshing = true;
  btnRefresh.disabled = true;
  btnRefresh.classList.add('spinning');
  try {
    await window.api?.refresh();
    await Promise.all([
      loadNews(),
      loadEvents(),
      loadAlerts(),
      loadSortie(),
      loadArchonHunt(),
      loadVoidTrader(),
      loadVaultTrader(),
      loadCalendar(),
      loadArbitration(),
      loadMiscData(),
      loadWeaponStores(true),
    ]);
    markRefreshed();
    showToast('刷新成功', 'success');
  } catch (err) {
    console.error('[refresh] 刷新失败：', err);
    showToast('刷新失败，请检查网络后重试', 'error');
  } finally {
    refreshing = false;
    btnRefresh.disabled = false;
    btnRefresh.classList.remove('spinning');
  }
}
btnRefresh.addEventListener('click', refreshAll);

// ---------- 偏好存储 ----------
function loadPrefs() {
  try {
    const data = window.api?.getPrefs?.();
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

const prefs = loadPrefs();
(function initArbRange() {
  const saved = String(prefs.arbRange || '72');
  if (arbRangeFilterEl && ARB_RANGE_OPTIONS.some(([val]) => val === saved)) {
    arbRangeFilterEl.value = saved;
  }
})();

function savePrefs() {
  try {
    window.api?.setPrefs?.(prefs);
  } catch {
    // 忽略存储异常
  }
}

// ---------- 首次启动免责声明 ----------
(function initDisclaimer() {
  const modal = document.getElementById('disclaimerModal');
  if (!modal) return;
  if (prefs.disclaimerAccepted) return;
  modal.classList.add('open');
  document.getElementById('disclaimerAgree')?.addEventListener('click', () => {
    prefs.disclaimerAccepted = true;
    prefs.disclaimerAcceptedAt = new Date().toISOString();
    savePrefs();
    modal.classList.remove('open');
  });
  document.getElementById('disclaimerQuit')?.addEventListener('click', () => window.winCtl?.close?.());
})();

// ---------- 主题 ----------
const THEME_KEY = 'wf-theme';
const btnTheme = document.getElementById('btnTheme');
const themeLabel = document.getElementById('themeLabel');

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  if (themeLabel) themeLabel.textContent = theme === 'light' ? '浅色' : '深色';
  prefs.theme = theme;
  savePrefs();
}

(function initTheme() {
  let theme = prefs.theme;
  if (!theme) {
    try {
      theme = localStorage.getItem(THEME_KEY);
    } catch {
      // 忽略存储异常
    }
  }
  applyTheme(theme === 'light' ? 'light' : 'dark');
})();

if (btnTheme) {
  btnTheme.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
  });
}

// ---------- 首页模块布局（拖拽排序） ----------
const LAYOUT_KEY = 'wf-layout';
const panelRow = document.getElementById('panelRow');
let dragPanel = null;
const MASONRY_COLS = 3;
const MASONRY_GAP = 16;
let masonryRaf = 0;

function getPanels() {
  return panelRow ? [...panelRow.querySelectorAll('.event-panel')] : [];
}

// ---------- 卡片关注 ----------
const followedPanels = new Set(
  Array.isArray(prefs?.followedPanels) ? prefs.followedPanels : [],
);

function saveFollowedPanels() {
  prefs.followedPanels = [...followedPanels];
  savePrefs();
}

function renderFollowedPicker() {
  const listEl = document.getElementById('followedPickerList');
  if (!listEl) return;
  listEl.textContent = '';
  const panels = getPanels().filter((panel) => !panel.hidden);
  if (!panels.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = '暂无可添加的卡片';
    empty.appendChild(b);
    listEl.appendChild(empty);
    return;
  }
  panels.forEach((panel) => {
    const id = panel.dataset.panel;
    if (!id) return;
    const title = panel.querySelector('.card-head h2')?.textContent?.trim() || id;
    const followed = followedPanels.has(id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'followed-picker-item';
    if (followed) btn.classList.add('active');
    const titleEl = document.createElement('span');
    titleEl.className = 'followed-picker-item-title';
    titleEl.textContent = title;
    btn.appendChild(titleEl);
    const stateEl = document.createElement('span');
    stateEl.className = 'followed-picker-state';
    stateEl.textContent = followed ? '已关注' : '添加';
    btn.appendChild(stateEl);
    btn.addEventListener('click', () => {
      if (followedPanels.has(id)) {
        followedPanels.delete(id);
        saveFollowedPanels();
        renderFollowedPicker();
        applyHomeFilter();
        return;
      }
      followedPanels.add(id);
      saveFollowedPanels();
      renderFollowedPicker();
      applyHomeFilter();
      closeFollowedPicker();
    });
    listEl.appendChild(btn);
  });
}

function ensurePanelRemoveControl(panel) {
  if (!panel) return;
  const tools = panel.querySelector('.panel-tools');
  if (!tools || tools.querySelector('.followed-remove-btn')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'followed-remove-btn';
  btn.title = '从关注移除';
  btn.textContent = '✕';
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const id = panel.dataset.panel;
    if (!id) return;
    followedPanels.delete(id);
    saveFollowedPanels();
    applyHomeFilter();
  });
  tools.insertBefore(btn, tools.firstChild);
}

function openFollowedPicker() {
  renderFollowedPicker();
  document.getElementById('followedPickerModal')?.classList.add('open');
}

function closeFollowedPicker() {
  document.getElementById('followedPickerModal')?.classList.remove('open');
}

// 卡片按列向上堆叠（自动粘到最短列）
function layoutPanelMasonry() {
  if (!panelRow) return;
  const width = panelRow.clientWidth;
  if (!width) return;
  const colCount = MASONRY_COLS;
  const gap = MASONRY_GAP;
  const colWidth = (width - gap * (colCount - 1)) / colCount;
  const colHeights = new Array(colCount).fill(0);
  const panels = getPanels().filter((p) => !p.hidden && p.style.display !== 'none');
  const measured = panels.map((panel) => ({ panel, height: panel.offsetHeight }));
  measured.forEach(({ panel, height }) => {
    let targetCol = 0;
    for (let i = 1; i < colCount; i += 1) {
      if (colHeights[i] < colHeights[targetCol]) targetCol = i;
    }
    panel.style.position = 'absolute';
    panel.style.left = `${targetCol * (colWidth + gap)}px`;
    panel.style.top = `${colHeights[targetCol]}px`;
    panel.style.width = `${colWidth}px`;
    panel.style.maxWidth = `${colWidth}px`;
    colHeights[targetCol] += height + gap;
  });
  const maxHeight = colHeights.length ? Math.max(...colHeights) : 0;
  panelRow.style.height = panels.length ? `${Math.max(0, maxHeight - gap)}px` : '0px';
}

function scheduleMasonryLayout() {
  if (masonryRaf) return;
  masonryRaf = requestAnimationFrame(() => {
    masonryRaf = 0;
    layoutPanelMasonry();
  });
}

function saveLayout() {
  if (!panelRow) return;
  prefs.layout = { order: getPanels().map((p) => p.dataset.panel) };
  savePrefs();
}

function applySavedLayoutOrder() {
  if (!panelRow) return;
  let saved = prefs.layout || null;
  if (!saved) {
    try {
      saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null');
    } catch {
      // 忽略存储异常
    }
  }
  if (!saved || !Array.isArray(saved.order)) return;
  const ordered = saved.order
    .map((id) => panelRow.querySelector(`.event-panel[data-panel="${id}"]`))
    .filter(Boolean);
  const rest = getPanels().filter((p) => !ordered.includes(p));
  [...ordered, ...rest].forEach((panel) => panelRow.appendChild(panel));
}

function bindPanelDrag(panel) {
  if (!panel || panel.dataset.dragBound === '1') return;
  panel.dataset.dragBound = '1';
  const handle = panel.querySelector('.drag-handle');
  if (!handle) return;
  handle.addEventListener('mousedown', () => {
    panel.draggable = true;
  });
  panel.addEventListener('dragstart', (e) => {
    if (!panel.draggable) return;
    dragPanel = panel;
    panel.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', panel.dataset.panel || '');
    } catch {
      // 忽略
    }
  });
  panel.addEventListener('dragend', () => {
    panel.classList.remove('dragging');
    panel.draggable = false;
    dragPanel = null;
    saveLayout();
    scheduleMasonryLayout();
  });
}

function initLayout() {
  if (!panelRow) return;
  applySavedLayoutOrder();
  getPanels().forEach(bindPanelDrag);
  document.addEventListener('mouseup', () => {
    if (!dragPanel) getPanels().forEach((p) => { p.draggable = false; });
  });
  panelRow.addEventListener('dragover', (e) => {
    if (!dragPanel) return;
    e.preventDefault();
    const target = e.target.closest('.event-panel');
    if (!target || target === dragPanel) return;
    const rect = target.getBoundingClientRect();
    const before = e.clientY < rect.top + rect.height / 2;
    panelRow.insertBefore(dragPanel, before ? target : target.nextSibling);
    layoutPanelMasonry();
  });
  panelRow.addEventListener('drop', (e) => {
    if (dragPanel) e.preventDefault();
  });
}

initLayout();

// ---------- 首页横向子选项栏 ----------
const homeSubnav = document.getElementById('homeSubnav');
const FISSURE_PANEL_IDS = ['fissures-normal', 'fissures-hard', 'fissures-storm'];
const HOME_SUBNAV_GROUPS = [
  {
    filter: 'events-alerts',
    label: '世界状态',
    match: (id) => [
      'events', 'alerts', 'sortie', 'duviri', 'nightwave', 'invasions',
      'daily-deals', 'archimedeas-deep', 'archimedeas-temporal', 'descendia',
      'tenet-store', 'coda-store',
    ].includes(id),
  },
  { filter: 'fissures', label: '裂缝', match: (id) => FISSURE_PANEL_IDS.includes(id) },
  { filter: 'bounties', label: '赏金', match: (id) => id.startsWith('syndicate-') },
  {
    filter: 'steel-path-group',
    label: '钢铁之路奖励',
    match: (id) => id === 'steel-path' || id === 'steel-rotation' || id === 'steel-incursions',
  },
];
const homeGroupMap = new Map(HOME_SUBNAV_GROUPS.map((g) => [g.filter, g]));

function homeGroupMatches(group, panelId) {
  return Boolean(group && group.match && group.match(panelId));
}

let homeSubnavRaf = 0;
let homeFilter = 'all';

function isPanelVisibleByFilter(panel) {
  if (homeFilter === 'all') return true;
  if (homeFilter === 'followed') return followedPanels.has(panel.dataset.panel);
  const group = homeGroupMap.get(homeFilter);
  if (group) return homeGroupMatches(group, panel.dataset.panel);
  return panel.dataset.panel === homeFilter;
}

function applyHomeFilter() {
  if (!panelRow) return;
  const panels = getPanels();
  const visiblePanels = panels.filter((p) => !p.hidden);
  let exists = false;
  if (homeFilter === 'all') {
    exists = true;
  } else if (homeFilter === 'followed') {
    exists = true;
  } else {
    const group = homeGroupMap.get(homeFilter);
    exists = group
      ? visiblePanels.some((p) => homeGroupMatches(group, p.dataset.panel))
      : visiblePanels.some((p) => p.dataset.panel === homeFilter);
  }
  if (!exists) homeFilter = 'all';
  if (homeFilter === 'followed') panels.forEach(ensurePanelRemoveControl);
  panels.forEach((panel) => {
    panel.style.display = isPanelVisibleByFilter(panel) ? '' : 'none';
  });
  updateFollowedEmpty();
  updateHomeSubnavActive();
  scheduleMasonryLayout();
}

function updateHomeSubnavActive() {
  if (!homeSubnav) return;
  const onArb = document.getElementById('view-arbitration')?.classList.contains('active');
  const onVoid = document.getElementById('view-voidTrader')?.classList.contains('active');
  const onVault = document.getElementById('view-vaultTrader')?.classList.contains('active');
  const onCalendar = document.getElementById('view-calendar')?.classList.contains('active');
  const onFollowed = document.getElementById('view-followed')?.classList.contains('active');
  const onCategory = document.getElementById('view-category')?.classList.contains('active');
  const activeFilter = onVault
    ? 'vaultTrader'
    : onCalendar
      ? 'calendar'
      : onVoid
        ? 'voidTrader'
        : onFollowed ? 'followed' : onArb ? 'arbitration' : (onCategory ? homeFilter : 'all');
  homeSubnav.querySelectorAll('.home-subnav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.filter === activeFilter);
  });
}

function openCategoryPage(filter, label) {
  const mount = document.getElementById('categoryMount');
  const title = document.getElementById('categoryTitle');
  if (title) title.textContent = label || '分类';
  homeFilter = filter;
  if (mount && panelRow && panelRow.parentElement !== mount) mount.appendChild(panelRow);
  applyHomeFilter();
  switchView('category');
  if (filter === 'fissures') renderFilteredFissures();
  document.getElementById('view-category')?.scrollTo({ top: 0 });
}

function openFollowedPage() {
  const mount = document.getElementById('followedMount');
  homeFilter = 'followed';
  if (mount && panelRow && panelRow.parentElement !== mount) mount.appendChild(panelRow);
  applyHomeFilter();
  switchView('followed');
  document.getElementById('view-followed')?.scrollTo({ top: 0 });
}

function updateFollowedEmpty() {
  const empty = document.getElementById('followedEmpty');
  if (!empty) return;
  const hasFollowed = getPanels().some(
    (panel) => !panel.hidden && followedPanels.has(panel.dataset.panel),
  );
  empty.hidden = !(homeFilter === 'followed' && !hasFollowed);
}

let homeSubnavSignature = '';

function refreshHomeSubnav() {
  if (!homeSubnav || !panelRow) return;
  const signature = getPanels()
    .map((panel) => `${panel.dataset.panel}:${panel.hidden ? 0 : 1}:${panel.querySelector('.card-head h2')?.textContent?.trim() || ''}`)
    .join('|');
  if (signature === homeSubnavSignature) {
    updateHomeSubnavActive();
    return;
  }
  homeSubnavSignature = signature;
  homeSubnav.textContent = '';
  const addButton = (label, filter, onClick) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'home-subnav-item';
    btn.dataset.filter = filter;
    btn.textContent = label;
    btn.title = onClick ? `打开${label}` : (filter === 'all' ? '显示全部卡片' : `只显示${label}`);
    btn.addEventListener('click', onClick || (() => {
      if (filter === 'all') {
        if (!document.getElementById('view-home')?.classList.contains('active')) {
          switchView('home');
        } else {
          homeFilter = 'all';
          applyHomeFilter();
          layoutPanelMasonry();
        }
        document.getElementById('view-home')?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      openCategoryPage(filter, label);
    }));
    homeSubnav.appendChild(btn);
  };
  addButton('全部', 'all');
  addButton('关注', 'followed', () => openFollowedPage());
  const addedGroups = new Set();
  getPanels().forEach((panel) => {
    if (panel.hidden) return;
    if (panel.dataset.panel === 'arbitration') return;
    const group = HOME_SUBNAV_GROUPS.find((g) => homeGroupMatches(g, panel.dataset.panel));
    if (group) {
      if (!addedGroups.has(group.filter)) {
        addButton(group.label, group.filter);
        addedGroups.add(group.filter);
      }
      return;
    }
    const title = panel.querySelector('.card-head h2')?.textContent?.trim();
    if (!title) return;
    addButton(title, panel.dataset.panel);
  });
  addButton('虚空商人', 'voidTrader', () => switchView('voidTrader'));
  addButton('Vault宝库', 'vaultTrader', () => switchView('vaultTrader'));
  addButton('日历', 'calendar', () => switchView('calendar'));
  applyHomeFilter();
}

function scheduleHomeSubnavRefresh() {
  if (homeSubnavRaf) return;
  homeSubnavRaf = requestAnimationFrame(() => {
    homeSubnavRaf = 0;
    refreshHomeSubnav();
  });
}

document.querySelectorAll('.fissure-mark-btn').forEach((btn) => {
  btn.addEventListener('click', () => openFissureMarkModal(btn.dataset.diff));
});
document.getElementById('fissureMarkClose')?.addEventListener('click', closeFissureMarkModal);
document.getElementById('fissureMarkModal')?.addEventListener('click', (e) => {
  if (e.target.id === 'fissureMarkModal') closeFissureMarkModal();
});
document.getElementById('fissureMarkClear')?.addEventListener('click', () => {
  draftFissureCombos.clear();
  renderFissureMarkModal();
});
document.getElementById('fissureMarkApply')?.addEventListener('click', applyFissureMarks);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.getElementById('fissureMarkModal')?.classList.contains('open')) {
    closeFissureMarkModal();
  }
});

if (panelRow && homeSubnav) {
  new MutationObserver(scheduleHomeSubnavRefresh).observe(panelRow, {
    childList: true,
    subtree: true,
    characterData: true,
  });
}
refreshHomeSubnav();

// ---------- Warframe Market ----------
const WFM_PLATFORMS = ['pc', 'ps4', 'xbox', 'switch', 'mobile'];
const WFM_STATUS_ZH = { ingame: '游戏中', online: '在线', offline: '离线', invisible: '离线' };
const WFM_WEAPON_TAGS = new Set(['weapon', 'primary', 'secondary', 'melee', 'arch-gun', 'arch-melee', 'archwing', 'sentinel-weapon']);

let wfmCurrentPlatform = WFM_PLATFORMS.includes(prefs?.wfmPlatform) ? prefs.wfmPlatform : 'pc';
let wfmCrossplay = prefs?.wfmCrossplay !== false;
let wfmToken = typeof prefs?.wfmToken === 'string' ? prefs.wfmToken : '';
let wmCurrentPage = 'market';

let wfmItems = [];
let wfmItemsById = new Map();
let wfmItemsBySlug = new Map();
let wfmItemsLoaded = false;
let wfmItemsPromise = null;
let wfmItemsError = '';
let wfmSelectedSlug = '';
let wfmSearch = '';
let wfmCategory = 'all';
let wfmShownItems = 80;
let wfmSearchTimer = null;

let wfmOrderRaw = null;
let wfmOrderShown = 60;
let wfmOrderLoading = false;
let wfmOrderUpdatedAt = 0;
let wfmOrderFetchSeq = 0;
let wfmOrderFilter = {
  side: 'sell',
  status: 'ingame',
  minPrice: '',
  maxPrice: '',
  rank: 'all',
};

let wfmRecentRaw = [];
let wfmRecentLoaded = false;
let wfmRecentLoading = false;
let wfmRecentError = '';
let wfmRecentFilter = 'all';
let wfmRecentShown = 60;

let wfmRivenWeaponCache = new Map(); // slug -> auctions[]，仅内存缓存，不持久化
const WFM_RIVEN_CACHE_TTL = 3 * 60 * 1000; // 拍卖列表缓存 3 分钟，过期后重新拉取
const wfmRivenWeaponCacheAt = new Map(); // slug -> fetchedAt ms
function wfmRivenCacheFresh(slug) {
  const at = wfmRivenWeaponCacheAt.get(slug) || 0;
  return Date.now() - at < WFM_RIVEN_CACHE_TTL;
}
function wfmRivenCacheStore(slug, list) {
  wfmRivenWeaponCache.set(slug, list);
  wfmRivenWeaponCacheAt.set(slug, Date.now());
}
let wfmRivenPosQuery = '';
let wfmRivenWeapons = [];
let wfmRivenAttributes = [];
let wfmRivenAuctions = [];
let wfmRivenWeaponMap = new Map();
let wfmRivenAttrMap = new Map();
let wfmRivenLoaded = false;
let wfmRivenLoading = false;
let wfmRivenError = '';
let wfmRivenShown = 60;

let wfmRivenBaseAuctions = [];
let wfmRivenWeaponSlug = '';
let wfmRivenSearching = false;
let wfmRivenSearchSeq = 0;
let wfmRivenFilter = {
  query: '',
  type: 'all',
  positives: [],
  negative: 'any',
  negMode: 'all',
  polarity: 'all',
  trade: 'all',
  status: 'all',
  sort: 'price_desc',
  minPrice: '',
  maxPrice: '',
  minRerolls: '',
  maxRerolls: '',
};

// 赤毒玄骸 / 帕尔沃斯姐妹拍卖
let wfmLichKind = 'lich';
let wfmLichMarket = { lich: null, sister: null };
let wfmLichMarketLoading = {};
let wfmLichAuctionCache = new Map(); // `${kind}:${slug}` -> auctions[]
let wfmLichSelectedSlug = '';
let wfmLichAuctions = [];
let wfmLichSearching = false;
let wfmLichShown = 60;
let wfmLichFilter = {
  query: '',
  element: 'all',
  ephemera: 'all',
  quirk: 'all',
  status: 'all',
  sort: 'price_asc',
  minPrice: '',
  maxPrice: '',
};

const WFM_LICH_ELEMENT_ZH = {
  impact: '冲击',
  puncture: '穿刺',
  slash: '切割',
  cold: '冰冻',
  heat: '火焰',
  electricity: '电击',
  toxin: '毒素',
  magnetic: '磁力',
  radiation: '辐射',
  viral: '病毒',
  gas: '毒气',
  corrosive: '腐蚀',
  blast: '爆炸',
};
const WFM_LICH_ELEMENTS = ['impact', 'cold', 'heat', 'electricity', 'toxin', 'magnetic', 'radiation'];

let wfmMyRaw = [];
let wfmMyAuctions = [];
let wfmMyLoaded = false;
let wfmMyLoading = false;
let wfmMyError = '';
let wfmMyAuctionError = '';
let wfmAuctionEditTarget = null;
let wfmAuctionEditType = 'riven';
let wfmAuctionEditVisibleState = true;
let wfmAuctionCloseTarget = null;
let wfmMyFilter = 'all';
let wfmCreateItem = null;
let wfmCreateType = 'sell';
let wfmCreateVisible = true;
let wfmCreateItemOrders = [];
let wfmCreateOrderFetchSeq = 0;
let wfmCreateOpenSeq = 0;
let wfmCreatePriceHint = '';
let wfmEditOrder = null;
let wfmCloseOrderTarget = null;

let wfmMeProfile = null;

let wfmPresenceState = 'disconnected';
let wfmPresenceStatus = '';
let wfmPresenceActivity = null;
let wfmPresencePendingStatus = '';
let wfmPresenceAuthError = false;
let wfmPresenceReconnectTimer = null;
let wfmPresenceSeq = 0;

function wfmErrorText(err) {
  return String(err?.message || err || '未知错误')
    .replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '')
    .replace(/^Error:\s*/i, '');
}

function wfmEmptyBlock(title, desc) {
  const wrap = document.createElement('div');
  wrap.className = 'empty';
  const b = document.createElement('b');
  b.textContent = title;
  wrap.appendChild(b);
  if (desc) {
    const p = document.createElement('p');
    p.textContent = desc;
    wrap.appendChild(p);
  }
  return wrap;
}

function wfmEmptyMini(text) {
  const el = document.createElement('div');
  el.className = 'wm-empty-mini';
  el.textContent = text;
  return el;
}

const wfmImgDataCache = new Map();
const wfmImgPending = new Map();
const wfmImgQueue = [];
let wfmImgObserver = null;
let wfmImgProcessing = false;

function getWfmImgObserver() {
  if (wfmImgObserver) return wfmImgObserver;
  if (typeof IntersectionObserver !== 'function') return null;
  wfmImgObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const img = entry.target;
      wfmImgObserver.unobserve(img);
      const src = img.dataset.wfmSrc;
      if (src) enqueueWfmImg(img, src);
    });
  }, { rootMargin: '200px 0px' });
  return wfmImgObserver;
}

function applyWfmImgSrc(img, dataUrl) {
  img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
  img.src = dataUrl;
}

function enqueueWfmImg(img, src) {
  if (wfmImgDataCache.has(src)) {
    applyWfmImgSrc(img, wfmImgDataCache.get(src));
    return;
  }
  if (wfmImgPending.has(src)) {
    wfmImgPending.get(src).push(img);
    return;
  }
  const imgs = [img];
  const entry = { src, imgs };
  wfmImgPending.set(src, imgs);
  wfmImgQueue.push(entry);
  processWfmImgQueue();
}

async function processWfmImgQueue() {
  if (wfmImgProcessing) return;
  wfmImgProcessing = true;
  while (wfmImgQueue.length) {
    let entry = null;
    while (wfmImgQueue.length) {
      const next = wfmImgQueue.shift();
      const imgs = wfmImgPending.get(next.src) || next.imgs;
      wfmImgPending.delete(next.src);
      const connected = imgs.filter((img) => img.isConnected);
      if (connected.length) {
        entry = { src: next.src, imgs: connected };
        break;
      }
    }
    if (!entry) break;
    try {
      const dataUrl = await window.api?.wfmImage?.(entry.src);
      if (!dataUrl) throw new Error('empty image');
      wfmImgDataCache.set(entry.src, dataUrl);
      entry.imgs.forEach((img) => applyWfmImgSrc(img, dataUrl));
    } catch {
      entry.imgs.forEach((img) => { img.style.visibility = 'hidden'; });
    }
  }
  wfmImgProcessing = false;
  if (wfmImgQueue.length) processWfmImgQueue();
}

function createWfmImg(src, alt) {
  const img = document.createElement('img');
  img.alt = alt || '';
  img.loading = 'lazy';
  img.decoding = 'async';
  if (!src) return img;
  img.dataset.wfmSrc = src;
  const observer = getWfmImgObserver();
  if (observer) observer.observe(img);
  else enqueueWfmImg(img, src);
  return img;
}

function saveWfmPrefs() {
  prefs.wfmPlatform = wfmCurrentPlatform;
  prefs.wfmCrossplay = wfmCrossplay;
  prefs.wfmToken = wfmToken || '';
  window.api?.setPrefs?.(prefs);
}

function wfmOrderRequestOptions() {
  return { platform: wfmCurrentPlatform, crossplay: wfmCrossplay };
}

function wfmFormatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function wfmFormatPlatinum(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toLocaleString('zh-CN') : '—';
}

function wfmItemMatchesCategory(item, category) {
  if (category === 'all') return true;
  const tags = (item?.tags || []).map((tag) => String(tag).toLowerCase());
  const haystack = `${item?.name || ''} ${item?.nameEn || ''} ${item?.slug || ''}`.toLowerCase();
  if (category === 'warframe') return tags.includes('warframe');
  if (category === 'weapon') return tags.some((tag) => WFM_WEAPON_TAGS.has(tag));
  if (category === 'mod') return tags.includes('mod');
  if (category === 'arcane') return tags.includes('arcane');
  if (category === 'prime') return tags.includes('prime') || /\bprime\b/i.test(haystack) || haystack.includes('_prime');
  if (category === 'relic') return tags.includes('relic');
  if (category === 'other') {
    return !['warframe', 'weapon', 'mod', 'arcane', 'prime', 'relic']
      .some((key) => wfmItemMatchesCategory(item, key));
  }
  return true;
}

function wfmIndexItems() {
  wfmItemsById = new Map();
  wfmItemsBySlug = new Map();
  wfmItems.forEach((item) => {
    if (item.id) wfmItemsById.set(item.id, item);
    if (item.slug) wfmItemsBySlug.set(item.slug, item);
  });
}

// 后台静默预热：只拉数据并写入缓存，不触发 WM 页面渲染，也不弹错误 toast
async function preloadWfmData() {
  try {
    await Promise.all([
      (async () => {
        if (wfmItemsLoaded || wfmItemsPromise) return;
        const items = await window.api?.wfmItems?.(false);
        if (!Array.isArray(items) || wfmItemsLoaded) return;
        wfmItems = items;
        wfmIndexItems();
        wfmItemsLoaded = true;
      })(),
      (async () => {
        if (wfmRivenLoaded || wfmRivenLoading) return;
        wfmRivenLoading = true;
        try {
          const data = await window.api.wfmRivenMarket(wfmOrderRequestOptions());
          if (wfmRivenLoaded) return;
          wfmRivenWeapons = Array.isArray(data?.weapons) ? data.weapons : [];
          wfmRivenAttributes = Array.isArray(data?.attributes) ? data.attributes : [];
          wfmRivenBaseAuctions = Array.isArray(data?.auctions) ? data.auctions.slice() : [];
          wfmRivenAuctions = wfmRivenBaseAuctions.slice();
          wfmIndexRiven();
          wfmRivenLoaded = true;
        } finally {
          wfmRivenLoading = false;
        }
      })(),
    ]);
  } catch {
    // 预热失败静默忽略，切到 WM 页面时会按需重新加载
  }
}

function loadWfmItems(force = false) {
  if (wfmItemsLoaded && !force) return Promise.resolve();
  if (wfmItemsPromise) return wfmItemsPromise;
  wfmItemsError = '';
  if (!wfmItems.length) renderWfmItems();
  wfmItemsPromise = (async () => {
    try {
      const items = await window.api?.wfmItems?.(Boolean(force));
      wfmItems = Array.isArray(items) ? items : [];
      wfmIndexItems();
      wfmItemsLoaded = true;
      wfmItemsError = '';
      if (force) showToast(`物品库已更新（${wfmItems.length} 件）`, 'success');
    } catch (err) {
      wfmItemsError = wfmErrorText(err);
      if (!wfmItems.length) wfmItemsLoaded = false;
      showToast(`加载物品库失败：${wfmItemsError}`, 'error');
    } finally {
      wfmItemsPromise = null;
      renderWfmItems();
    }
  })();
  return wfmItemsPromise;
}

function createWfmItemRow(item) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'wm-item-row';
  if (item.slug === wfmSelectedSlug) row.classList.add('active');

  const info = document.createElement('div');
  info.className = 'wm-item-info';
  const name = document.createElement('b');
  name.textContent = item.name || item.slug;
  const sub = document.createElement('span');
  const tagText = (item.tags || []).slice(0, 2).join(' / ');
  sub.textContent = tagText ? `${item.slug} · ${tagText}` : item.slug;
  info.appendChild(name);
  info.appendChild(sub);
  row.appendChild(info);

  if (item.rarity) {
    const badge = document.createElement('span');
    badge.className = 'wm-item-badge';
    badge.textContent = item.rarity;
    row.appendChild(badge);
  }

  row.addEventListener('click', () => selectWfmItem(item.slug));
  return row;
}

function renderWfmItems() {
  const listEl = document.getElementById('wfmItemList');
  if (!listEl) return;
  const countEl = document.getElementById('wfmItemCount');
  const moreBtn = document.getElementById('wfmItemMore');
  listEl.textContent = '';

  if (!wfmItems.length) {
    if (wfmItemsError) listEl.appendChild(wfmEmptyBlock('物品库加载失败', wfmItemsError));
    else listEl.appendChild(wfmEmptyBlock('加载中…', '正在获取 Warframe Market 物品库'));
    if (countEl) countEl.textContent = '';
    if (moreBtn) moreBtn.hidden = true;
    return;
  }

  const query = wfmSearch.trim().toLowerCase();
  const filtered = wfmItems.filter((item) => {
    if (!wfmItemMatchesCategory(item, wfmCategory)) return false;
    if (!query) return true;
    return `${item.name || ''} ${item.nameEn || ''} ${item.slug || ''}`.toLowerCase().includes(query);
  });

  if (countEl) countEl.textContent = `${filtered.length} / ${wfmItems.length} 件`;
  if (!filtered.length) {
    listEl.appendChild(wfmEmptyBlock('没有匹配的物品', '尝试更换关键词或分类'));
    if (moreBtn) moreBtn.hidden = true;
    return;
  }

  filtered.slice(0, wfmShownItems).forEach((item) => listEl.appendChild(createWfmItemRow(item)));
  if (moreBtn) moreBtn.hidden = filtered.length <= wfmShownItems;
}

function wfmFindItemByOrder(order) {
  const id = order?.itemId || order?.item?.id || '';
  return id ? wfmItemsById.get(id) || null : null;
}

function createWfmStatusBadge(status) {
  const key = WFM_STATUS_ZH[status] ? status : 'offline';
  const span = document.createElement('span');
  span.className = `wm-status ${key}`;
  span.textContent = WFM_STATUS_ZH[status] || '离线';
  return span;
}

async function copyWfmText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('已复制私聊内容', 'success');
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      showToast('已复制私聊内容', 'success');
    } catch {
      showToast('复制失败，请手动复制', 'error');
    }
  }
}

function createWfmOrderRow(order, item, side) {
  const row = document.createElement('div');
  row.className = 'wm-order-row';

  const price = document.createElement('b');
  price.className = 'wm-order-price';
  const priceValue = document.createElement('span');
  priceValue.textContent = wfmFormatPlatinum(order.platinum);
  const priceUnit = document.createElement('i');
  priceUnit.textContent = '白金';
  price.appendChild(priceValue);
  price.appendChild(priceUnit);
  row.appendChild(price);

  const metaCell = document.createElement('div');
  metaCell.className = 'wm-order-meta-cell';
  const qty = document.createElement('span');
  qty.className = 'wm-order-qty';
  qty.textContent = `×${order.quantity ?? 1}`;
  metaCell.appendChild(qty);
  const metaParts = [];
  if (order.perTrade && order.perTrade > 1) metaParts.push(`每单 ${order.perTrade}`);
  if (order.rank !== undefined && order.rank !== null) metaParts.push(`等级 ${order.rank}`);
  if (order.charges !== undefined && order.charges !== null) metaParts.push(`充能 ${order.charges}`);
  if (metaParts.length) {
    const meta = document.createElement('span');
    meta.className = 'wm-order-meta';
    meta.textContent = metaParts.join(' · ');
    metaCell.appendChild(meta);
  }
  row.appendChild(metaCell);

  const user = order.user || {};
  const player = document.createElement('div');
  player.className = 'wm-order-player';
  const sellerName = document.createElement('span');
  sellerName.className = 'wm-order-name';
  sellerName.textContent = user.ingameName || user.slug || '未知玩家';
  sellerName.title = sellerName.textContent;
  player.appendChild(sellerName);
  row.appendChild(player);

  const statusCell = document.createElement('div');
  statusCell.className = 'wm-order-status-cell';
  statusCell.appendChild(createWfmStatusBadge(user.status));
  row.appendChild(statusCell);

  const actionCell = document.createElement('div');
  actionCell.className = 'wm-order-action';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'wm-copy-btn';
  copyBtn.textContent = '复制私聊';
  const itemName = item?.name || item?.slug || order.itemId || '物品';
  const whisper = side === 'sell'
    ? `/w ${user.ingameName || user.slug || ''} Hi! I want to buy: ${itemName} for ${order.platinum}p`
    : `/w ${user.ingameName || user.slug || ''} Hi! I want to sell: ${itemName} for ${order.platinum}p`;
  copyBtn.addEventListener('click', () => copyWfmText(whisper));
  actionCell.appendChild(copyBtn);
  row.appendChild(actionCell);

  return row;
}

function renderWfmOrderListHead() {
  const head = document.createElement('div');
  head.className = 'wm-order-list-head';
  ['价格', '数量', '玩家', '状态', '操作'].forEach((label, index) => {
    const cell = document.createElement('span');
    if (index === 4) cell.className = 'wm-order-head-action';
    cell.textContent = label;
    head.appendChild(cell);
  });
  return head;
}

function createWfmOrderColumn(title, orders, item, side, totalCount = orders.length) {
  const col = document.createElement('div');
  col.className = 'wm-order-col';
  const head = document.createElement('h3');
  const label = document.createElement('span');
  label.textContent = title;
  const count = document.createElement('span');
  count.className = 'wm-order-count';
  count.textContent = totalCount > orders.length
    ? `${orders.length} / ${totalCount} 条`
    : `${orders.length} 条`;
  head.appendChild(label);
  head.appendChild(count);
  col.appendChild(head);

  const list = document.createElement('div');
  list.className = 'wm-order-list';
  if (!orders.length) {
    list.appendChild(wfmEmptyMini('暂无符合条件的订单'));
  } else {
    list.appendChild(renderWfmOrderListHead());
    orders.forEach((order) => list.appendChild(createWfmOrderRow(order, item, side)));
  }
  col.appendChild(list);
  return col;
}

function defaultWfmOrderFilter() {
  return {
    side: 'sell',
    status: 'ingame',
    minPrice: '',
    maxPrice: '',
    rank: 'all',
  };
}

function getWfmOrderMaxRank(item, sell, buy) {
  const itemMax = Number(item?.maxRank);
  if (Number.isFinite(itemMax) && itemMax > 0) return itemMax;
  const ranks = [...(sell || []), ...(buy || [])]
    .map((order) => Number(order?.rank))
    .filter((rank) => Number.isFinite(rank));
  return ranks.length ? Math.max(...ranks) : null;
}

function filterWfmOrders(orders) {
  const minText = String(wfmOrderFilter.minPrice ?? '').trim();
  const maxText = String(wfmOrderFilter.maxPrice ?? '').trim();
  const min = minText === '' ? null : Number(minText);
  const max = maxText === '' ? null : Number(maxText);
  const hasMin = min !== null && Number.isFinite(min);
  const hasMax = max !== null && Number.isFinite(max);
  const maxRank = wfmOrderRaw?.maxRank ?? getWfmOrderMaxRank(wfmOrderRaw?.item, wfmOrderRaw?.sell, wfmOrderRaw?.buy);
  return (orders || []).filter((order) => {
    const status = order?.user?.status;
    if (wfmOrderFilter.status === 'online' && status !== 'online') return false;
    if (wfmOrderFilter.status === 'ingame' && status !== 'ingame') return false;
    if (wfmOrderFilter.status === 'offline' && status !== 'offline') return false;
    const price = Number(order?.platinum);
    if (hasMin && (!Number.isFinite(price) || price < min)) return false;
    if (hasMax && (!Number.isFinite(price) || price > max)) return false;
    if (wfmOrderFilter.rank === 'max' && maxRank !== null && Number(order?.rank) !== maxRank) {
      return false;
    }
    return true;
  });
}

function createWfmSegmented(filterKey, options, ctx = {}) {
  const seg = document.createElement('div');
  seg.className = 'wm-seg';
  const target = ctx.target || wfmOrderFilter;
  const onApply = ctx.onApply || (() => {
    wfmOrderShown = 60;
    renderWfmOrderResults();
  });
  options.forEach(([value, label]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wm-seg-btn';
    btn.dataset.value = value;
    btn.textContent = label;
    btn.classList.toggle('active', target[filterKey] === value);
    btn.addEventListener('click', () => {
      target[filterKey] = value;
      [...seg.children].forEach((item) => item.classList.toggle('active', item.dataset.value === value));
      onApply();
    });
    seg.appendChild(btn);
  });
  return seg;
}

function createWfmFilterGroup(labelText, control) {
  const group = document.createElement('div');
  group.className = 'wm-filter-group';
  const label = document.createElement('span');
  label.className = 'wm-filter-label';
  label.textContent = labelText;
  group.appendChild(label);
  group.appendChild(control);
  return group;
}

function createWfmOrderFilterBar() {
  const bar = document.createElement('div');
  bar.className = 'wm-filter-bar';

  bar.appendChild(createWfmFilterGroup('订单种类', createWfmSegmented('side', [
    ['sell', '卖家'],
    ['buy', '买家'],
  ])));
  bar.appendChild(createWfmFilterGroup('在线状态', createWfmSegmented('status', [
    ['all', '全部'],
    ['offline', '离线'],
    ['online', '在线'],
    ['ingame', '游戏中'],
  ])));

  const priceRange = document.createElement('div');
  priceRange.className = 'wm-price-range';
  const makePriceRow = (placeholder, key) => {
    const row = document.createElement('label');
    row.className = 'wm-price-row';
    const label = document.createElement('span');
    label.textContent = key === 'maxPrice' ? '最高价格' : '最低价格';
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.className = 'wm-price-input';
    input.placeholder = placeholder;
    input.value = wfmOrderFilter[key];
    input.addEventListener('input', () => {
      wfmOrderFilter[key] = input.value;
      wfmOrderShown = 60;
      renderWfmOrderResults();
    });
    const unit = document.createElement('span');
    unit.className = 'wm-price-unit';
    unit.textContent = '白金';
    row.appendChild(label);
    row.appendChild(input);
    row.appendChild(unit);
    return row;
  };
  priceRange.appendChild(makePriceRow('最大', 'maxPrice'));
  priceRange.appendChild(makePriceRow('0', 'minPrice'));
  bar.appendChild(createWfmFilterGroup('价格', priceRange));

  bar.appendChild(createWfmFilterGroup('Mod 等级', createWfmSegmented('rank', [
    ['all', '全部'],
    ['max', '满级'],
  ])));

  return bar;
}

function sortWfmOrders(orders, side) {
  return [...(orders || [])].sort((a, b) => {
    const pa = Number(a?.platinum);
    const pb = Number(b?.platinum);
    if (!Number.isFinite(pa) || !Number.isFinite(pb)) return 0;
    if (pa !== pb) return side === 'buy' ? pb - pa : pa - pb;
    const qa = Number(a?.quantity);
    const qb = Number(b?.quantity);
    if (!Number.isFinite(qa) || !Number.isFinite(qb)) return 0;
    return qb - qa;
  });
}

function getWfmGoodSellAverage(sellOrders) {
  const maxRank = wfmOrderRaw?.maxRank ?? getWfmOrderMaxRank(wfmOrderRaw?.item, wfmOrderRaw?.sell, wfmOrderRaw?.buy);
  const ingameOrders = (sellOrders || [])
    .filter((order) => {
      if (order?.user?.status !== 'ingame') return false;
      if (wfmOrderFilter.rank === 'max' && maxRank !== null && Number(order?.rank) !== maxRank) return false;
      return Number.isFinite(Number(order?.platinum));
    })
    .sort((a, b) => Number(a.platinum) - Number(b.platinum))
    .slice(0, 5);
  if (!ingameOrders.length) return null;
  return ingameOrders.reduce((sum, order) => sum + Number(order.platinum), 0) / ingameOrders.length;
}

function renderWfmOrderResults() {
  const resultsEl = document.getElementById('wfmOrderResults');
  if (!resultsEl || !wfmOrderRaw) return;
  const { item, sell, buy } = wfmOrderRaw;
  const filteredSell = sortWfmOrders(filterWfmOrders(sell), 'sell');
  const filteredBuy = sortWfmOrders(filterWfmOrders(buy), 'buy');
  resultsEl.textContent = '';

  const currentLowest = filteredSell.reduce((min, order) => {
    const value = Number(order.platinum);
    return Number.isFinite(value) && (min === null || value < min) ? value : min;
  }, null);
  const goodSellAverage = getWfmGoodSellAverage(sell);

  const summary = document.createElement('div');
  summary.className = 'wm-price-summary';
  const makeBox = (label, value, cls, formatter) => {
    const box = document.createElement('div');
    box.className = `wm-price-box ${cls}`;
    const span = document.createElement('span');
    span.textContent = label;
    const b = document.createElement('b');
    b.textContent = value === null ? '—' : (formatter ? formatter(value) : wfmFormatPlatinum(value));
    if (value !== null) {
      const unit = document.createElement('i');
      unit.textContent = '白金';
      b.appendChild(unit);
    }
    box.appendChild(span);
    box.appendChild(b);
    return box;
  };
  summary.appendChild(makeBox('好卖价', goodSellAverage, 'sell', (value) => wfmFormatPlatinum(Math.floor(value))));
  summary.appendChild(makeBox('当前最低价', currentLowest, 'buy'));
  resultsEl.appendChild(summary);

  const side = wfmOrderFilter.side === 'buy' ? 'buy' : 'sell';
  const orders = side === 'sell' ? filteredSell : filteredBuy;
  const visibleOrders = orders.slice(0, wfmOrderShown);
  const columns = document.createElement('div');
  columns.className = 'wm-order-columns single';
  columns.appendChild(createWfmOrderColumn(
    side === 'sell' ? '出售订单' : '收购订单',
    visibleOrders,
    item,
    side,
    orders.length,
  ));
  resultsEl.appendChild(columns);

  if (orders.length > visibleOrders.length) {
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'btn-sm wm-order-more';
    moreBtn.textContent = `显示更多（剩余 ${orders.length - visibleOrders.length} 条）`;
    moreBtn.addEventListener('click', () => {
      wfmOrderShown += 60;
      renderWfmOrderResults();
    });
    resultsEl.appendChild(moreBtn);
  }
}

function renderWfmOrderPanel(item, sell, buy) {
  const panel = document.getElementById('wfmOrderPanel');
  if (!panel) return;
  panel.textContent = '';
  wfmOrderRaw = {
    item,
    sell: sell || [],
    buy: buy || [],
    maxRank: getWfmOrderMaxRank(item, sell, buy),
  };
  panel.appendChild(createWfmOrderFilterBar());
  const results = document.createElement('div');
  results.id = 'wfmOrderResults';
  panel.appendChild(results);
  renderWfmOrderResults();
}

function wfmFormatClock(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function updateWfmOrderHeader() {
  const updatedEl = document.getElementById('wfmOrderUpdated');
  const refreshBtn = document.getElementById('wfmOrderRefresh');
  if (updatedEl) {
    if (wfmOrderUpdatedAt && wfmSelectedSlug) {
      updatedEl.hidden = false;
      updatedEl.textContent = `最后更新 ${wfmFormatClock(wfmOrderUpdatedAt)}`;
      updatedEl.title = `订单拉取时间：${new Date(wfmOrderUpdatedAt).toLocaleString('zh-CN', { hour12: false })}（不会自动刷新，点击「刷新订单」重新获取实时订单）`;
    } else {
      updatedEl.hidden = true;
      updatedEl.textContent = '';
      updatedEl.title = '';
    }
  }
  if (refreshBtn) {
    refreshBtn.hidden = !wfmSelectedSlug;
    refreshBtn.disabled = wfmOrderLoading;
    refreshBtn.textContent = wfmOrderLoading ? '刷新中…' : '刷新订单';
  }
}

async function loadWfmOrders(slug, { resetView = false } = {}) {
  if (!slug) return;
  const seq = ++wfmOrderFetchSeq;
  wfmOrderLoading = true;
  if (resetView) {
    wfmOrderRaw = null;
    wfmOrderShown = 60;
    wfmOrderFilter = defaultWfmOrderFilter();
    wfmOrderUpdatedAt = 0;
  }
  const item = wfmItemsBySlug.get(slug) || null;
  const panel = document.getElementById('wfmOrderPanel');
  if (resetView && panel) {
    panel.textContent = '';
    panel.appendChild(wfmEmptyBlock('加载中…', '正在获取在线订单'));
  }
  updateWfmOrderHeader();

  try {
    const orders = await window.api?.wfmItemOrders?.(slug, wfmOrderRequestOptions());
    if (wfmSelectedSlug !== slug || seq !== wfmOrderFetchSeq) return;
    const list = Array.isArray(orders) ? orders : [];
    const sell = list.filter((order) => String(order?.type || '').toLowerCase() === 'sell');
    const buy = list.filter((order) => String(order?.type || '').toLowerCase() === 'buy');
    wfmOrderLoading = false;
    wfmOrderUpdatedAt = Date.now();
    renderWfmOrderPanel(item, sell, buy);
    updateWfmOrderHeader();
  } catch (err) {
    if (wfmSelectedSlug !== slug || seq !== wfmOrderFetchSeq) return;
    wfmOrderLoading = false;
    updateWfmOrderHeader();
    if (!wfmOrderRaw && panel) {
      panel.textContent = '';
      panel.appendChild(wfmEmptyBlock('订单加载失败', wfmErrorText(err)));
    }
    showToast(`加载订单失败：${wfmErrorText(err)}`, 'error');
  }
}

async function selectWfmItem(slug) {
  if (!slug) return;
  const item = wfmItemsBySlug.get(slug) || null;
  wfmSelectedSlug = slug;
  wfmOrderRaw = null;
  wfmOrderShown = 60;
  wfmOrderUpdatedAt = 0;
  wfmOrderFilter = defaultWfmOrderFilter();
  renderWfmItems();

  const titleEl = document.getElementById('wfmOrderTitle');
  const slugEl = document.getElementById('wfmOrderSlug');
  const openWebBtn = document.getElementById('wfmOpenWeb');
  if (titleEl) titleEl.textContent = item?.name || slug;
  if (slugEl) slugEl.textContent = slug;
  if (openWebBtn) {
    openWebBtn.hidden = false;
    openWebBtn.onclick = () => {
      window.api?.openExternal?.(`https://warframe.market/zh-hans/items/${encodeURIComponent(slug)}`);
    };
  }
  await loadWfmOrders(slug, { resetView: true });
}

function createWfmTableRow(className) {
  const row = document.createElement('div');
  row.className = `wm-table-row ${className || ''}`.trim();
  return row;
}

function createWfmTableCell(content, className) {
  const cell = document.createElement('div');
  cell.className = `wm-table-cell ${className || ''}`.trim();
  if (content instanceof Node) cell.appendChild(content);
  else cell.textContent = content ?? '';
  return cell;
}

function createWfmItemLinkCell(item, fallback, order) {
  const wrap = document.createElement('div');
  wrap.className = 'wm-table-item';
  const name = document.createElement('button');
  name.type = 'button';
  name.className = 'wm-item-link';
  name.textContent = item?.name || fallback || '未知物品';
  if (item?.slug) name.dataset.slug = item.slug;
  else name.disabled = true;
  wrap.appendChild(name);
  if (order && order.rank !== undefined && order.rank !== null && Number.isFinite(Number(order.rank))) {
    const rank = document.createElement('span');
    rank.className = 'wm-table-sub';
    const rankValue = Number(order.rank);
    const maxRank = item?.maxRank !== null && item?.maxRank !== undefined ? Number(item.maxRank) : null;
    rank.textContent = maxRank ? `等级 ${rankValue}/${maxRank}` : `等级 ${rankValue}`;
    rank.title = maxRank ? `MOD 等级 ${rankValue} / ${maxRank}` : `MOD 等级 ${rankValue}`;
    wrap.appendChild(rank);
  }
  return wrap;
}

function createWfmTypeBadge(type) {
  const span = document.createElement('span');
  const isSell = type === 'sell';
  span.className = `wm-type-badge ${isSell ? 'sell' : 'buy'}`;
  span.textContent = isSell ? '出售' : '收购';
  return span;
}

function renderWfmRecentHeader(wrap) {
  const head = createWfmTableRow('wm-table-head');
  head.appendChild(createWfmTableCell('类型'));
  head.appendChild(createWfmTableCell('物品'));
  head.appendChild(createWfmTableCell('价格'));
  head.appendChild(createWfmTableCell('数量'));
  head.appendChild(createWfmTableCell('玩家'));
  head.appendChild(createWfmTableCell('状态'));
  head.appendChild(createWfmTableCell('时间'));
  wrap.appendChild(head);
}

function renderWfmRecent() {
  const wrap = document.getElementById('wfmRecentList');
  if (!wrap) return;
  const countEl = document.getElementById('wfmRecentCount');
  const moreBtn = document.getElementById('wfmRecentMore');
  wrap.textContent = '';

  if (wfmRecentLoading && !wfmRecentRaw.length) {
    wrap.appendChild(wfmEmptyBlock('加载中…', '正在获取最近订单'));
    if (countEl) countEl.textContent = '';
    if (moreBtn) moreBtn.hidden = true;
    return;
  }
  if (wfmRecentError && !wfmRecentLoaded) {
    wrap.appendChild(wfmEmptyBlock('最近订单加载失败', wfmRecentError));
    if (countEl) countEl.textContent = '';
    if (moreBtn) moreBtn.hidden = true;
    return;
  }
  if (!wfmRecentLoaded) {
    wrap.appendChild(wfmEmptyBlock('点击刷新加载最近订单'));
    if (countEl) countEl.textContent = '';
    if (moreBtn) moreBtn.hidden = true;
    return;
  }

  const list = wfmRecentRaw.filter((order) => wfmRecentFilter === 'all' || order.type === wfmRecentFilter);
  if (countEl) countEl.textContent = `${list.length} 条`;
  if (!list.length) {
    wrap.appendChild(wfmEmptyBlock('暂无最近订单'));
    if (moreBtn) moreBtn.hidden = true;
    return;
  }

  renderWfmRecentHeader(wrap);
  list.slice(0, wfmRecentShown).forEach((order) => {
    const item = wfmFindItemByOrder(order);
    const row = createWfmTableRow();
    row.appendChild(createWfmTableCell(createWfmTypeBadge(order.type)));
    row.appendChild(createWfmTableCell(createWfmItemLinkCell(item, order.itemId, order), 'wm-item-cell'));
    row.appendChild(createWfmTableCell(`${wfmFormatPlatinum(order.platinum)} 白金`, 'wm-price-cell'));
    row.appendChild(createWfmTableCell(`×${order.quantity ?? 1}`));
    const userName = document.createElement('span');
    userName.textContent = order.user?.ingameName || order.user?.slug || '—';
    row.appendChild(createWfmTableCell(userName, 'wm-user-cell'));
    row.appendChild(createWfmTableCell(createWfmStatusBadge(order.user?.status)));
    row.appendChild(createWfmTableCell(wfmFormatTime(order.createdAt), 'wm-time-cell'));
    wrap.appendChild(row);
  });
  if (moreBtn) moreBtn.hidden = list.length <= wfmRecentShown;
}

async function loadWfmRecent(force = false) {
  if (wfmRecentLoading) return;
  if (wfmRecentLoaded && !force) {
    renderWfmRecent();
    return;
  }
  wfmRecentLoading = true;
  wfmRecentError = '';
  renderWfmRecent();
  try {
    const [orders] = await Promise.all([
      window.api.wfmRecentOrders(wfmOrderRequestOptions()),
      loadWfmItems(false),
    ]);
    wfmRecentRaw = Array.isArray(orders) ? orders : [];
    wfmRecentLoaded = true;
    wfmRecentShown = 60;
  } catch (err) {
    wfmRecentError = wfmErrorText(err);
    showToast(`加载最近订单失败：${wfmRecentError}`, 'error');
  } finally {
    wfmRecentLoading = false;
    renderWfmRecent();
  }
}

const WFM_RIVEN_TYPE_ZH = {
  rifle: '步枪',
  shotgun: '霰弹枪',
  pistol: '手枪',
  melee: '近战',
  kitgun: '组合枪',
  zaw: 'Zaw',
};
const WFM_RIVEN_POLARITY_ZH = {
  madurai: 'Madurai',
  vazarin: 'Vazarin',
  naramon: 'Naramon',
  unairu: 'Unairu',
  zenurik: 'Zenurik',
};

function wfmIndexRiven() {
  wfmRivenWeaponMap = new Map();
  wfmRivenWeapons.forEach((weapon) => {
    if (weapon?.slug) wfmRivenWeaponMap.set(weapon.slug, weapon);
  });
  wfmRivenAttrMap = new Map();
  wfmRivenAttributes.forEach((attr) => {
    if (attr?.slug) wfmRivenAttrMap.set(attr.slug, attr);
  });
}

function wfmRivenWeaponName(slug) {
  const weapon = wfmRivenWeaponMap.get(slug);
  return weapon?.name || slug || '未知武器';
}

function wfmFormatRivenAttribute(attr) {
  const meta = wfmRivenAttrMap.get(attr?.url_name);
  const name = meta?.name || attr?.url_name || '未知词条';
  const value = Number(attr?.value);
  if (!Number.isFinite(value)) return name;
  const sign = value > 0 ? '+' : '';
  let suffix = '';
  if (meta?.unit === 'percent') suffix = '%';
  else if (meta?.unit === 'multiply') suffix = 'x';
  else if (meta?.unit === 'seconds') suffix = 's';
  return `${sign}${value}${suffix} ${name}`;
}

// 裂罅市场词条 → 裂罅数值列表（工具箱）属性映射
const WFM_RIVEN_TO_RV_TAG = {
  punch_through: 'WeaponPunctureDepthMod',
  slash_damage: 'WeaponSlashDamageMod',
  impact_damage: 'WeaponImpactDamageMod',
  toxin_damage: 'WeaponToxinDamageMod',
  status_duration: 'WeaponProcTimeMod',
  ammo_maximum: 'WeaponAmmoMaxMod',
  recoil: 'WeaponRecoilReductionMod',
  zoom: 'WeaponZoomFovMod',
  channeling_damage: 'WeaponMeleeComboInitialBonusMod',
  channeling_efficiency: 'WeaponMeleeComboEfficiencyMod',
  critical_chance: 'WeaponCritChanceMod',
  critical_damage: 'WeaponCritDamageMod',
  heat_damage: 'WeaponFireDamageMod',
  multishot: 'WeaponFireIterationsMod',
  reload_speed: 'WeaponReloadSpeedMod',
  range: 'WeaponMeleeRangeIncMod',
  puncture_damage: 'WeaponArmorPiercingDamageMod',
  electric_damage: 'WeaponElectricityDamageMod',
  finisher_damage: 'WeaponMeleeFinisherDamageMod',
  'fire_rate_/_attack_speed': 'WeaponFireRateMod',
  projectile_speed: 'WeaponProjectileSpeedMod',
  magazine_capacity: 'WeaponClipMaxMod',
  status_chance: 'WeaponStunChanceMod',
  cold_damage: 'WeaponFreezeDamageMod',
  combo_duration: 'ComboDurationMod',
  critical_chance_on_slide_attack: 'SlideAttackCritChanceMod',
  chance_to_gain_combo_count: 'WeaponMeleeComboPointsOnHitMod',
  chance_to_gain_extra_combo_count: 'WeaponMeleeComboBonusOnHitMod',
  ammo_efficiency: 'SpliceAmmoEfficiency',
  blast: 'SpliceBlastDamage',
  corrosive: 'SpliceCorrosiveDamage',
  damage_to_orokin: 'SpliceFactionOrokin',
  damage_to_scaldra: 'SpliceFactionScaldra',
  damage_to_techrot: 'SpliceFactionTechrot',
  gas: 'SpliceGasDamage',
  heavy_attack_wind_up_speed: 'SpliceHeavyAttackWindup',
  magazine_reloaded_s_when_holstered: 'SpliceReloadHolstered',
  magnetic: 'SpliceMagneticDamage',
  melee_damage_on_heavy_attack: 'SpliceMeleeHeavyDamage',
  parry_angle: 'SpliceParryAngle',
  radiation: 'SpliceRadiationDamage',
  slam_attack_damage: 'SpliceSlamDamage',
  status_damage: 'SpliceStatusDamage',
  viral: 'SpliceViralDamage',
  weak_point_critical_chance: 'SpliceWeakpointCritChance',
  weak_point_damage: 'SpliceWeakpointDamage',
};

function rvTagForWfmAttr(urlName, type) {
  const melee = type === 'melee' || type === 'zaw';
  if (urlName === 'base_damage_/_melee_damage') {
    return melee ? 'WeaponMeleeDamageMod' : 'WeaponDamageAmountMod';
  }
  if (urlName === 'damage_vs_corpus') {
    return melee ? 'WeaponMeleeFactionDamageCorpus' : 'WeaponFactionDamageCorpus';
  }
  if (urlName === 'damage_vs_grineer') {
    return melee ? 'WeaponMeleeFactionDamageGrineer' : 'WeaponFactionDamageGrineer';
  }
  if (urlName === 'damage_vs_infested') {
    return melee ? 'WeaponMeleeFactionDamageInfested' : 'WeaponFactionDamageInfested';
  }
  return WFM_RIVEN_TO_RV_TAG[urlName] || '';
}

// 计算词条相对数值列表平均值的比较结果
function wfmRivenAttrAvgHint(attr, weaponType, rank, buffs, curses) {
  if (!weaponType) return null;
  const tag = rvTagForWfmAttr(attr?.url_name, weaponType);
  if (!tag) return null;
  const base = rvStatsForType(weaponType)[tag];
  if (!Number.isFinite(base)) return null;
  const value = Number(attr?.value);
  if (!Number.isFinite(value)) return null;
  const negative = attr?.positive === false;
  const avgRaw = rvValue(base, { rank, buffs, curses, roll: 1, negative });
  const avg = rvDisplayNumber(tag, avgRaw);
  if (!Number.isFinite(avg)) return null;
  const diff = value - avg;
  if (Math.abs(diff) < 0.05) {
    return { dir: 'even', label: '≈ 均值', title: `数值列表平均值：${avg.toFixed(1)}` };
  }
  return diff > 0
    ? { dir: 'up', label: '↑ 高于均值', title: `数值列表平均值：${avg.toFixed(1)}` }
    : { dir: 'down', label: '↓ 低于均值', title: `数值列表平均值：${avg.toFixed(1)}` };
}

function getWfmRivenPrice(auction) {
  const buyout = Number(auction?.buyout_price);
  if (Number.isFinite(buyout) && buyout > 0) return buyout;
  const start = Number(auction?.starting_price);
  return Number.isFinite(start) ? start : 0;
}

function isPositiveRivenAttr(attr) {
  if (attr?.positive === false) return false;
  return !(Number(attr?.value) < 0);
}

// ---------- 裂罅市场：左右分栏 ----------
let wfmRivenSelectedSlug = '';
let wfmRivenWeaponSearchTimer = null;

function getWfmRivenAttrName(slug) {
  const meta = wfmRivenAttrMap.get(slug);
  return meta?.name || slug;
}

function hideWfmRivenSuggestions() {
  const box = document.getElementById('wfmRivenSuggest');
  if (!box) return;
  box.hidden = true;
  box.textContent = '';
}

function renderWfmRivenWeaponSuggestions() {
  const box = document.getElementById('wfmRivenSuggest');
  const input = document.getElementById('wfmRivenSearch');
  if (!box || !input) return;
  if (!wfmRivenLoaded && !wfmRivenLoading) loadWfmRiven(false);
  box.textContent = '';
  if (!wfmRivenWeapons.length) {
    const empty = document.createElement('div');
    empty.className = 'riven-pop-empty';
    empty.textContent = wfmRivenError ? '武器列表加载失败' : '武器列表加载中…';
    box.appendChild(empty);
    box.hidden = false;
    return;
  }
  const q = String(input.value || '').trim().toLowerCase();
  const type = wfmRivenFilter.type || 'all';
  const matches = wfmRivenWeapons.filter((weapon) => {
    if (type !== 'all' && (weapon.rivenType || '') !== type) return false;
    if (!q) return true;
    return `${weapon.name || ''} ${weapon.nameEn || ''} ${weapon.slug || ''}`.toLowerCase().includes(q);
  }).slice(0, 40);
  if (!matches.length) {
    const empty = document.createElement('div');
    empty.className = 'riven-pop-empty';
    empty.textContent = '没有匹配的武器';
    box.appendChild(empty);
    box.hidden = false;
    return;
  }
  matches.forEach((weapon) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'riven-suggest-item';
    const name = document.createElement('b');
    name.textContent = weapon.name || weapon.slug;
    btn.appendChild(name);
    const meta = document.createElement('span');
    meta.className = 'riven-suggest-meta';
    const typeLabel = WFM_RIVEN_TYPE_ZH[weapon.rivenType] || weapon.rivenType || '';
    meta.textContent = [typeLabel, weapon.slug].filter(Boolean).join(' · ');
    btn.appendChild(meta);
    btn.addEventListener('mousedown', (event) => event.preventDefault());
    btn.addEventListener('click', () => {
      const value = weapon.name || weapon.slug || '';
      input.value = value;
      wfmRivenFilter.query = value;
      hideWfmRivenSuggestions();
      selectWfmRivenWeapon(weapon.slug);
    });
    box.appendChild(btn);
  });
  box.hidden = false;
}

function filterWfmRivenAuctionsForWeapon(slug) {
  const f = wfmRivenFilter;
  const minRaw = String(f.minPrice ?? '').trim();
  const maxRaw = String(f.maxPrice ?? '').trim();
  const minPrice = minRaw === '' ? null : Number(minRaw);
  const maxPrice = maxRaw === '' ? null : Number(maxRaw);
  const minRerollsRaw = String(f.minRerolls ?? '').trim();
  const maxRerollsRaw = String(f.maxRerolls ?? '').trim();
  const minRerolls = minRerollsRaw === '' ? null : Number(minRerollsRaw);
  const maxRerolls = maxRerollsRaw === '' ? null : Number(maxRerollsRaw);
  const positives = Array.isArray(f.positives) ? f.positives : [];
  return wfmRivenAuctions
    .filter((auction) => {
      const item = auction?.item || {};
      if (item.type !== 'riven') return false;
      if (item.weapon_url_name !== slug) return false;
      const ownerStatus = auction?.owner?.status || 'offline';
      if (f.status === 'active') {
        if (ownerStatus !== 'online' && ownerStatus !== 'ingame') return false;
      } else if (f.status !== 'all' && ownerStatus !== f.status) {
        return false;
      }
      // 交易类型筛选（拍卖 / 直售）
      if (f.trade && f.trade !== 'all') {
        const isDirect = Boolean(auction?.is_direct_sell);
        if (f.trade === 'direct' && !isDirect) return false;
        if (f.trade === 'auction' && isDirect) return false;
      }
      // 极性筛选
      if (f.polarity && f.polarity !== 'all') {
        if ((item.polarity || 'none') !== f.polarity) return false;
      }
      // 循环次数筛选
      const rerollsNum = Number(item.re_rolls);
      const rerolls = Number.isFinite(rerollsNum) ? rerollsNum : 0;
      if (minRerolls !== null && Number.isFinite(minRerolls) && rerolls < minRerolls) return false;
      if (maxRerolls !== null && Number.isFinite(maxRerolls) && rerolls > maxRerolls) return false;
      // 正面词条筛选（必须全部包含）
      const attributes = Array.isArray(item.attributes) ? item.attributes : [];
      if (positives.length) {
        const hasAllPositive = positives.every((slug2) => attributes.some(
          (attr) => attr?.url_name === slug2 && isPositiveRivenAttr(attr),
        ));
        if (!hasAllPositive) return false;
      }
      // 负面词条筛选
      if (f.negative && f.negative !== 'any') {
        const hasNegative = attributes.some(
          (attr) => attr?.url_name === f.negative && !isPositiveRivenAttr(attr),
        );
        if (!hasNegative) return false;
      }
      if (f.negMode === 'has' || f.negMode === 'none') {
        const hasAnyNegative = attributes.some((attr) => !isPositiveRivenAttr(attr));
        if (f.negMode === 'has' && !hasAnyNegative) return false;
        if (f.negMode === 'none' && hasAnyNegative) return false;
      }
      const price = getWfmRivenPrice(auction);
      if (minPrice !== null && Number.isFinite(minPrice) && price < minPrice) return false;
      if (maxPrice !== null && Number.isFinite(maxPrice) && price > maxPrice) return false;
      return true;
    })
    .sort((a, b) => {
      if (f.sort === 'price_desc') return getWfmRivenPrice(b) - getWfmRivenPrice(a);
      if (f.sort === 'latest') return (new Date(b.created).getTime() || 0) - (new Date(a.created).getTime() || 0);
      if (f.sort === 'rerolls') return (Number(b.item?.re_rolls) || 0) - (Number(a.item?.re_rolls) || 0);
      return getWfmRivenPrice(a) - getWfmRivenPrice(b);
    });
}

function createWfmRivenRow(auction) {
  const item = auction.item || {};
  const owner = auction.owner || {};
  const weapon = wfmRivenWeaponMap.get(item.weapon_url_name);
  const weaponName = weapon?.name || item.weapon_url_name || '未知武器';
  const price = getWfmRivenPrice(auction);
  const row = document.createElement('div');
  row.className = 'wm-riven-row';

  const priceCell = document.createElement('div');
  priceCell.className = 'wm-riven-price';
  const priceValue = document.createElement('b');
  const priceNum = document.createElement('span');
  priceNum.textContent = wfmFormatPlatinum(price);
  const priceUnit = document.createElement('i');
  priceUnit.textContent = '白金';
  priceValue.appendChild(priceNum);
  priceValue.appendChild(priceUnit);
  priceCell.appendChild(priceValue);
  const tradeTag = document.createElement('span');
  tradeTag.className = `riven-trade-tag ${auction.is_direct_sell ? 'direct' : 'auction'}`;
  tradeTag.textContent = auction.is_direct_sell ? '直售' : '拍卖';
  priceCell.appendChild(tradeTag);
  const startPrice = Number(auction.starting_price);
  if (!auction.is_direct_sell && Number.isFinite(startPrice) && startPrice !== price) {
    const start = document.createElement('span');
    start.className = 'wm-riven-start';
    start.textContent = `起标 ${wfmFormatPlatinum(startPrice)}`;
    priceCell.appendChild(start);
  }
  row.appendChild(priceCell);

  const weaponCell = document.createElement('div');
  weaponCell.className = 'wm-riven-weapon';
  const weaponNameEl = document.createElement('b');
  weaponNameEl.textContent = weaponName;
  const modName = document.createElement('span');
  modName.className = 'wm-riven-mod-name';
  const modParts = [item.name || '—'];
  if (weapon?.disposition !== null && weapon?.disposition !== undefined) {
    modParts.push(`倾向 ${weapon.disposition}`);
  }
  modName.textContent = modParts.join(' · ');
  modName.title = modName.textContent;
  weaponCell.appendChild(weaponNameEl);
  weaponCell.appendChild(modName);
  row.appendChild(weaponCell);

  const attrsCell = document.createElement('div');
  attrsCell.className = 'wm-riven-attrs';
  const attributes = Array.isArray(item.attributes) ? item.attributes : [];
  // 曲翼枪械在 WM 中 rivenType 归为 rifle，但基础数值需按 archgun 计算
  const rivenType = weapon?.group === 'archgun' ? 'archgun' : (weapon?.rivenType || '');
  const modRank = Number.isFinite(Number(item.mod_rank)) ? Number(item.mod_rank) : 0;
  const buffs = attributes.filter((attr) => attr?.positive !== false).length;
  const curses = attributes.filter((attr) => attr?.positive === false).length;
  if (!attributes.length) {
    const empty = document.createElement('span');
    empty.className = 'wm-riven-attr-empty';
    empty.textContent = '无词条';
    attrsCell.appendChild(empty);
  } else {
    attributes.forEach((attr) => {
      const line = document.createElement('span');
      const isNeg = attr?.positive === false || Number(attr?.value) < 0;
      line.className = `wm-riven-attr ${isNeg ? 'neg' : 'pos'}`;
      const text = document.createElement('span');
      text.className = 'wm-riven-attr-text';
      text.textContent = wfmFormatRivenAttribute(attr);
      line.appendChild(text);
      const hint = wfmRivenAttrAvgHint(attr, rivenType, modRank, buffs, curses);
      if (hint) {
        const tag = document.createElement('em');
        tag.className = `wm-riven-attr-hint ${hint.dir}`;
        tag.textContent = hint.label;
        tag.title = hint.title;
        line.appendChild(tag);
      }
      line.title = text.textContent;
      attrsCell.appendChild(line);
    });
  }
  row.appendChild(attrsCell);

  const metaCell = document.createElement('div');
  metaCell.className = 'wm-riven-meta';
  const metaLine1 = document.createElement('span');
  const mastery = item.mastery_level !== undefined && item.mastery_level !== null
    ? `段位 ${item.mastery_level}`
    : '段位 —';
  metaLine1.textContent = `${mastery} · 等级 ${item.mod_rank ?? 0}`;
  const metaLine2 = document.createElement('span');
  const polarityLabel = item.polarity
    ? (WFM_RIVEN_POLARITY_ZH[item.polarity] || item.polarity)
    : '无极性';
  metaLine2.textContent = `循环 ${item.re_rolls ?? 0} · ${polarityLabel}`;
  metaCell.appendChild(metaLine1);
  metaCell.appendChild(metaLine2);
  row.appendChild(metaCell);

  const sellerCell = document.createElement('div');
  sellerCell.className = 'wm-riven-seller';
  sellerCell.appendChild(createWfmStatusBadge(owner.status));
  const sellerName = document.createElement('span');
  sellerName.className = 'wm-riven-seller-name';
  sellerName.textContent = owner.ingame_name || owner.slug || '未知玩家';
  sellerName.title = sellerName.textContent;
  sellerCell.appendChild(sellerName);
  row.appendChild(sellerCell);

  const actionsCell = document.createElement('div');
  actionsCell.className = 'wm-riven-actions';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'wm-copy-btn';
  copyBtn.textContent = '复制私聊';
  const attrSummary = attributes.map((attr) => wfmFormatRivenAttribute(attr)).join(' ');
  const whisper = `/w ${owner.ingame_name || owner.slug || ''} Hi! I want to buy your ${weaponName} ${item.name || ''} riven (${attrSummary}) for ${price}p`;
  copyBtn.addEventListener('click', () => copyWfmText(whisper));
  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'wm-copy-btn';
  openBtn.textContent = '查看';
  openBtn.addEventListener('click', () => openWfmRivenDetail(auction));
  actionsCell.appendChild(copyBtn);
  actionsCell.appendChild(openBtn);
  row.appendChild(actionsCell);

  return row;
}

// ---------- 裂罅市场：价格统计 ----------
function wfmRivenPriceSummary(prices) {
  const list = prices.filter((price) => Number.isFinite(price) && price > 0).sort((a, b) => a - b);
  if (!list.length) return null;
  const mid = Math.floor(list.length / 2);
  const median = list.length % 2 ? list[mid] : Math.round((list[mid - 1] + list[mid]) / 2);
  const avg = Math.round(list.reduce((sum, price) => sum + price, 0) / list.length);
  return { count: list.length, min: list[0], median, avg };
}

function wfmRivenComboLabel(item) {
  const attributes = Array.isArray(item?.attributes) ? item.attributes : [];
  const pos = [];
  const neg = [];
  attributes.forEach((attr) => {
    const name = getWfmRivenAttrName(attr?.url_name);
    if (isPositiveRivenAttr(attr)) pos.push(name);
    else neg.push(name);
  });
  if (!pos.length && !neg.length) return '';
  const posText = pos.length ? pos.join(' + ') : '无正面';
  return neg.length ? `${posText}（负：${neg.join(' + ')}）` : posText;
}

function buildWfmRivenStats(list) {
  const wrap = document.createElement('div');
  wrap.className = 'wm-riven-stats';
  const stat = wfmRivenPriceSummary(list.map(getWfmRivenPrice));
  if (!stat) return wrap;

  const grid = document.createElement('div');
  grid.className = 'wm-riven-stat-grid';
  [
    ['在售数量', `${stat.count} 条`, ''],
    ['最低价', `${wfmFormatPlatinum(stat.min)} 白金`, 'highlight'],
    ['中位价', `${wfmFormatPlatinum(stat.median)} 白金`, 'highlight'],
    ['均价', `${wfmFormatPlatinum(stat.avg)} 白金`, ''],
  ].forEach(([label, value, cls]) => {
    const box = document.createElement('div');
    box.className = `wm-riven-stat-box ${cls}`.trim();
    const span = document.createElement('span');
    span.textContent = label;
    const b = document.createElement('b');
    b.textContent = value;
    box.append(span, b);
    grid.appendChild(box);
  });
  wrap.appendChild(grid);

  const activeList = list.filter((auction) => {
    const status = auction?.owner?.status || 'offline';
    return status === 'online' || status === 'ingame';
  });
  const activeStat = wfmRivenPriceSummary(activeList.map(getWfmRivenPrice));
  if (activeStat) {
    const note = document.createElement('div');
    note.className = 'wm-riven-stat-note';
    note.textContent = `在线卖家：最低 ${wfmFormatPlatinum(activeStat.min)} · 中位 ${wfmFormatPlatinum(activeStat.median)} 白金（${activeStat.count} 条）`;
    wrap.appendChild(note);
  }

  const groups = new Map();
  list.forEach((auction) => {
    const label = wfmRivenComboLabel(auction?.item);
    const price = getWfmRivenPrice(auction);
    if (!label || !Number.isFinite(price) || price <= 0) return;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(price);
  });
  const topGroups = [...groups.entries()]
    .map(([label, prices]) => ({ label, stat: wfmRivenPriceSummary(prices) }))
    .filter((group) => group.stat)
    .sort((a, b) => b.stat.count - a.stat.count || a.stat.median - b.stat.median)
    .slice(0, 4);
  if (topGroups.length) {
    const combos = document.createElement('div');
    combos.className = 'wm-riven-combos';
    topGroups.forEach((group) => {
      const line = document.createElement('div');
      line.className = 'wm-riven-combo-line';
      const label = document.createElement('b');
      label.textContent = group.label;
      label.title = group.label;
      const value = document.createElement('span');
      value.textContent = `中位 ${wfmFormatPlatinum(group.stat.median)} 白金 · ${group.stat.count} 条`;
      line.append(label, value);
      combos.appendChild(line);
    });
    wrap.appendChild(combos);
  }
  return wrap;
}

// ---------- 裂罅市场：拍卖详情弹窗 ----------
function closeWfmRivenDetail() {
  document.getElementById('wfmRivenDetailModal')?.classList.remove('open');
}

function createWfmRivenDetailCell(label, value) {
  const cell = document.createElement('div');
  cell.className = 'wm-riven-detail-cell';
  const span = document.createElement('span');
  span.textContent = label;
  const b = document.createElement('b');
  b.textContent = value ?? '—';
  b.title = b.textContent;
  cell.append(span, b);
  return cell;
}

function openWfmRivenDetail(auction) {
  const modal = document.getElementById('wfmRivenDetailModal');
  const titleEl = document.getElementById('wfmRivenDetailTitle');
  const body = document.getElementById('wfmRivenDetailBody');
  if (!modal || !body || !auction) return;
  const item = auction.item || {};
  const owner = auction.owner || {};
  const weapon = wfmRivenWeaponMap.get(item.weapon_url_name);
  const weaponName = weapon?.name || item.weapon_url_name || '未知武器';
  const price = getWfmRivenPrice(auction);
  if (titleEl) titleEl.textContent = `${weaponName} · ${item.name || '裂罅 Mod'}`;
  body.textContent = '';

  const hero = document.createElement('div');
  hero.className = 'wm-riven-detail-hero';
  const priceWrap = document.createElement('div');
  priceWrap.className = 'wm-riven-detail-price';
  const priceB = document.createElement('b');
  priceB.textContent = wfmFormatPlatinum(price);
  const priceUnit = document.createElement('i');
  priceUnit.textContent = '白金';
  priceB.appendChild(priceUnit);
  priceWrap.appendChild(priceB);
  const tags = document.createElement('div');
  tags.className = 'wm-riven-detail-tags';
  const tradeTag = document.createElement('span');
  tradeTag.className = `riven-trade-tag ${auction.is_direct_sell ? 'direct' : 'auction'}`;
  tradeTag.textContent = auction.is_direct_sell ? '直售' : '拍卖';
  tags.appendChild(tradeTag);
  const startPrice = Number(auction.starting_price);
  if (!auction.is_direct_sell && Number.isFinite(startPrice) && startPrice !== price) {
    const start = document.createElement('span');
    start.className = 'wm-riven-start';
    start.textContent = `起标 ${wfmFormatPlatinum(startPrice)} 白金`;
    tags.appendChild(start);
  }
  const topBid = Number(auction.top_bid);
  if (Number.isFinite(topBid) && topBid > 0) {
    const bid = document.createElement('span');
    bid.className = 'wm-riven-start';
    bid.textContent = `最高出价 ${wfmFormatPlatinum(topBid)} 白金`;
    tags.appendChild(bid);
  }
  hero.append(priceWrap, tags);
  body.appendChild(hero);

  const attrSection = document.createElement('div');
  attrSection.className = 'wm-riven-detail-section';
  const attrLabel = document.createElement('div');
  attrLabel.className = 'wm-riven-detail-label';
  attrLabel.textContent = `词条（${weapon?.disposition !== null && weapon?.disposition !== undefined ? `倾向 ${weapon.disposition}` : weaponName}）`;
  attrSection.appendChild(attrLabel);
  const attrList = document.createElement('div');
  attrList.className = 'wm-riven-detail-attrs';
  const attributes = Array.isArray(item.attributes) ? item.attributes : [];
  const rivenType = weapon?.group === 'archgun' ? 'archgun' : (weapon?.rivenType || '');
  const modRank = Number.isFinite(Number(item.mod_rank)) ? Number(item.mod_rank) : 0;
  const buffs = attributes.filter((attr) => attr?.positive !== false).length;
  const curses = attributes.filter((attr) => attr?.positive === false).length;
  if (!attributes.length) {
    const empty = document.createElement('span');
    empty.className = 'wm-riven-attr-empty';
    empty.textContent = '无词条';
    attrList.appendChild(empty);
  } else {
    attributes.forEach((attr) => {
      const isNeg = attr?.positive === false || Number(attr?.value) < 0;
      const line = document.createElement('span');
      line.className = `wm-riven-attr ${isNeg ? 'neg' : 'pos'}`;
      const text = document.createElement('span');
      text.className = 'wm-riven-attr-text';
      text.textContent = wfmFormatRivenAttribute(attr);
      line.appendChild(text);
      const hint = wfmRivenAttrAvgHint(attr, rivenType, modRank, buffs, curses);
      if (hint) {
        const tag = document.createElement('em');
        tag.className = `wm-riven-attr-hint ${hint.dir}`;
        tag.textContent = hint.label;
        tag.title = hint.title;
        line.appendChild(tag);
      }
      attrList.appendChild(line);
    });
  }
  attrSection.appendChild(attrList);
  body.appendChild(attrSection);

  const grid = document.createElement('div');
  grid.className = 'wm-riven-detail-grid';
  const polarityLabel = item.polarity
    ? (WFM_RIVEN_POLARITY_ZH[item.polarity] || item.polarity)
    : '无极性';
  grid.appendChild(createWfmRivenDetailCell('段位要求', item.mastery_level !== undefined && item.mastery_level !== null ? `段位 ${item.mastery_level}` : '—'));
  grid.appendChild(createWfmRivenDetailCell('Mod 等级', `等级 ${item.mod_rank ?? 0}`));
  grid.appendChild(createWfmRivenDetailCell('循环次数', `${item.re_rolls ?? 0} 次`));
  grid.appendChild(createWfmRivenDetailCell('极性', polarityLabel));
  grid.appendChild(createWfmRivenDetailCell('武器类型', weapon?.group === 'archgun' ? '曲翼枪械' : (WFM_RIVEN_TYPE_ZH[weapon?.rivenType] || weapon?.rivenType || '—')));
  grid.appendChild(createWfmRivenDetailCell('发布时间', wfmFormatTime(auction.created)));
  body.appendChild(grid);

  const sellerSection = document.createElement('div');
  sellerSection.className = 'wm-riven-detail-section';
  const sellerLabel = document.createElement('div');
  sellerLabel.className = 'wm-riven-detail-label';
  sellerLabel.textContent = '卖家';
  const sellerRow = document.createElement('div');
  sellerRow.className = 'wm-riven-detail-seller';
  sellerRow.appendChild(createWfmStatusBadge(owner.status));
  const sellerName = document.createElement('span');
  sellerName.className = 'wm-riven-detail-seller-name';
  sellerName.textContent = owner.ingame_name || owner.slug || '未知玩家';
  sellerRow.appendChild(sellerName);
  const sellerMeta = [];
  if (owner.reputation !== undefined && owner.reputation !== null) sellerMeta.push(`声望 ${owner.reputation}`);
  if (owner.platform) sellerMeta.push(`平台 ${String(owner.platform).toUpperCase()}`);
  if (owner.crossplay) sellerMeta.push('跨平台');
  if (sellerMeta.length) {
    const meta = document.createElement('span');
    meta.className = 'wm-riven-detail-seller-meta';
    meta.textContent = sellerMeta.join(' · ');
    sellerRow.appendChild(meta);
  }
  sellerSection.append(sellerLabel, sellerRow);
  body.appendChild(sellerSection);

  const noteText = String(auction.note || '').replace(/<[^>]+>/g, '').trim();
  if (noteText) {
    const note = document.createElement('div');
    note.className = 'wm-riven-detail-note';
    note.textContent = `卖家留言：${noteText}`;
    body.appendChild(note);
  }

  const actions = document.createElement('div');
  actions.className = 'wm-form-actions wm-create-actions';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn-sm';
  copyBtn.textContent = '复制私聊';
  const attrSummary = attributes.map((attr) => wfmFormatRivenAttribute(attr)).join(' ');
  const whisper = `/w ${owner.ingame_name || owner.slug || ''} Hi! I want to buy your ${weaponName} ${item.name || ''} riven (${attrSummary}) for ${price}p`;
  copyBtn.addEventListener('click', () => copyWfmText(whisper));
  const webBtn = document.createElement('button');
  webBtn.type = 'button';
  webBtn.className = 'btn-sm';
  webBtn.textContent = '在官网打开';
  webBtn.addEventListener('click', () => {
    window.api?.openExternal?.(`https://warframe.market/zh-hans/auction/${encodeURIComponent(auction.id)}`);
  });
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-sm primary';
  closeBtn.textContent = '关闭';
  closeBtn.addEventListener('click', closeWfmRivenDetail);
  actions.append(copyBtn, webBtn, closeBtn);
  body.appendChild(actions);

  modal.classList.add('open');
}

function renderWfmRivenOrderPanel(slug) {
  const panel = document.getElementById('wfmRivenOrderPanel');
  const titleEl = document.getElementById('wfmRivenOrderTitle');
  const slugEl = document.getElementById('wfmRivenOrderSlug');
  const openWebBtn = document.getElementById('wfmRivenOpenWeb2');
  const refreshWeaponBtn = document.getElementById('wfmRivenRefreshWeapon');
  if (!panel) return;
  panel.textContent = '';

  if (!slug) {
    if (titleEl) titleEl.textContent = '拍卖详情';
    if (slugEl) slugEl.textContent = '';
    if (openWebBtn) openWebBtn.hidden = true;
    if (refreshWeaponBtn) refreshWeaponBtn.hidden = true;
    panel.appendChild(wfmEmptyBlock('选择左侧武器查看拍卖', '显示该武器的裂罅 Mod 拍卖订单。'));
    return;
  }

  const weapon = wfmRivenWeaponMap.get(slug);
  if (titleEl) titleEl.textContent = weapon?.name || slug;
  if (slugEl) slugEl.textContent = slug;
  if (openWebBtn) openWebBtn.hidden = false;
  if (refreshWeaponBtn) refreshWeaponBtn.hidden = false;

  if (wfmRivenSearching) {
    panel.appendChild(wfmEmptyBlock('正在搜索…', '正在从 Warframe Market 获取该武器的裂罅拍卖'));
    return;
  }

  const list = filterWfmRivenAuctionsForWeapon(slug);
  if (!list.length) {
    panel.appendChild(wfmEmptyBlock('没有该武器的裂罅拍卖', '可尝试调整卖家状态筛选，或前往官方市场查看更多'));
    return;
  }

  panel.appendChild(buildWfmRivenStats(list));

  const head = document.createElement('div');
  head.className = 'wm-riven-row wm-riven-head';
  ['价格', '裂罅', '词条', '属性', '卖家', '操作'].forEach((label, index) => {
    const cell = document.createElement('span');
    if (index === 5) cell.className = 'wm-riven-head-action';
    cell.textContent = label;
    head.appendChild(cell);
  });
  panel.appendChild(head);

  list.slice(0, wfmRivenShown).forEach((auction) => panel.appendChild(createWfmRivenRow(auction)));
}

// 常用词条快捷选择（正面词条弹窗右侧）
const WFM_RIVEN_QUICK_ATTRS = [
  {
    title: '常见',
    items: [
      ['critical_chance', '暴击率'],
      ['critical_damage', '暴击伤害'],
      ['fire_rate_/_attack_speed', '攻击速度'],
      ['range', '攻击范围'],
      ['multishot', '多重'],
    ],
  },
  {
    title: '元素',
    items: [
      ['heat_damage', '火焰'],
      ['cold_damage', '冰冻'],
      ['electric_damage', '电击'],
      ['toxin_damage', '毒素'],
      ['blast', '爆炸'],
      ['corrosive', '腐蚀'],
      ['magnetic', '磁力'],
      ['radiation', '辐射'],
      ['gas', '毒气'],
      ['viral', '病毒'],
    ],
  },
];

function toggleWfmRivenPositive(slug) {
  const selected = wfmRivenFilter.positives || (wfmRivenFilter.positives = []);
  const idx = selected.indexOf(slug);
  if (idx >= 0) {
    selected.splice(idx, 1);
  } else if (selected.length >= 3) {
    showToast('正面词条最多选择 3 个', 'error');
    return;
  } else {
    selected.push(slug);
  }
  renderWfmRivenPosList();
  renderWfmRivenQuickList();
  renderWfmRivenFilterUi();
  renderWfmRivenOrderPanel(wfmRivenSelectedSlug);
}

function renderWfmRivenQuickList() {
  const wrap = document.getElementById('wfmRivenQuickList');
  if (!wrap) return;
  wrap.textContent = '';
  const selected = wfmRivenFilter.positives || [];
  WFM_RIVEN_QUICK_ATTRS.forEach((group) => {
    const groupEl = document.createElement('div');
    groupEl.className = 'riven-quick-group';
    if (group.title !== '常见') {
      const title = document.createElement('div');
      title.className = 'riven-quick-group-title';
      title.textContent = group.title;
      groupEl.appendChild(title);
    }
    const chips = document.createElement('div');
    chips.className = 'riven-quick-chips';
    group.items.forEach(([slug, label]) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `riven-quick-chip${selected.includes(slug) ? ' selected' : ''}`;
      chip.textContent = label;
      chip.title = getWfmRivenAttrName(slug);
      chip.addEventListener('click', (event) => {
        event.stopPropagation();
        toggleWfmRivenPositive(slug);
      });
      chips.appendChild(chip);
    });
    groupEl.appendChild(chips);
    wrap.appendChild(groupEl);
  });
}

function renderWfmRivenPosList() {
  const listEl = document.getElementById('wfmRivenPosList');
  if (!listEl) return;
  listEl.textContent = '';
  if (!wfmRivenAttributes.length) {
    const empty = document.createElement('div');
    empty.className = 'riven-pop-empty';
    empty.textContent = '词条加载中…';
    listEl.appendChild(empty);
    return;
  }
  const q = (wfmRivenPosQuery || '').trim().toLowerCase();
  const selected = wfmRivenFilter.positives || [];
  const options = wfmRivenAttributes.filter((attr) => {
    if (attr.negativeOnly) return false;
    if (!q) return true;
    return `${attr.name || ''} ${attr.nameEn || ''} ${attr.slug || ''}`.toLowerCase().includes(q);
  });
  if (!options.length) {
    const empty = document.createElement('div');
    empty.className = 'riven-pop-empty';
    empty.textContent = '没有匹配的词条';
    listEl.appendChild(empty);
    return;
  }
  options.forEach((attr) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isSelected = selected.includes(attr.slug);
    btn.className = `riven-option${isSelected ? ' selected' : ''}`;
    const name = document.createElement('span');
    name.textContent = attr.name || attr.slug;
    btn.appendChild(name);
    const meta = document.createElement('span');
    meta.className = 'riven-option-meta';
    meta.textContent = isSelected ? '✓ 已选' : (attr.nameEn || '');
    btn.appendChild(meta);
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleWfmRivenPositive(attr.slug);
    });
    listEl.appendChild(btn);
  });
}

function renderWfmRivenNegList() {
  const listEl = document.getElementById('wfmRivenNegList');
  if (!listEl) return;
  listEl.textContent = '';
  const options = [{ slug: 'any', name: '任何', nameEn: '' }].concat(
    wfmRivenAttributes.filter((attr) => !attr.positiveOnly),
  );
  options.forEach((attr) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isSelected = wfmRivenFilter.negative === attr.slug;
    btn.className = `riven-option${isSelected ? ' selected' : ''}`;
    const name = document.createElement('span');
    name.textContent = attr.name || attr.slug;
    btn.appendChild(name);
    const meta = document.createElement('span');
    meta.className = 'riven-option-meta';
    meta.textContent = isSelected ? '✓ 已选' : (attr.nameEn || '');
    btn.appendChild(meta);
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      wfmRivenFilter.negative = attr.slug;
      closeWfmRivenPopovers();
      renderWfmRivenFilterUi();
      renderWfmRivenOrderPanel(wfmRivenSelectedSlug);
    });
    listEl.appendChild(btn);
  });
}

function renderWfmRivenFilterUi() {
  const f = wfmRivenFilter;
  const posText = document.getElementById('wfmRivenPosText');
  if (posText) {
    const names = (f.positives || []).map(getWfmRivenAttrName);
    posText.textContent = names.length ? names.join('、') : '未选择';
    posText.classList.toggle('placeholder', !names.length);
    posText.title = posText.textContent;
  }
  const negText = document.getElementById('wfmRivenNegText');
  if (negText) {
    const isAny = f.negative === 'any';
    negText.textContent = isAny ? '任何' : getWfmRivenAttrName(f.negative);
    negText.classList.toggle('placeholder', isAny);
    negText.title = negText.textContent;
  }
  const setSelect = (id, value) => {
    const el = document.getElementById(id);
    if (el && el.value !== String(value)) el.value = String(value);
  };
  setSelect('wfmRivenPolarity', f.polarity);
  setSelect('wfmRivenSort', f.sort);
  const setInput = (id, value) => {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el && el.value !== String(value)) el.value = String(value);
  };
  setInput('wfmRivenMinPrice', f.minPrice);
  setInput('wfmRivenMaxPrice', f.maxPrice);
  setInput('wfmRivenMinRerolls', f.minRerolls);
  setInput('wfmRivenMaxRerolls', f.maxRerolls);
  // 同步状态按钮高亮
  document.querySelectorAll('#wfmRivenStatus .wm-seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === f.status);
  });
  document.querySelectorAll('#wfmRivenNegMode .wm-seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === (f.negMode || 'all'));
  });
}

function closeWfmRivenPopovers() {
  ['wfmRivenPosMenu', 'wfmRivenNegMenu'].forEach((id) => {
    const menu = document.getElementById(id);
    if (menu) menu.hidden = true;
  });
  document.querySelectorAll('.riven-select-btn.open').forEach((btn) => btn.classList.remove('open'));
}

function positionWfmRivenPopover(box, menu) {
  const rect = box.getBoundingClientRect();
  const minWidth = menu.classList.contains('riven-popover-wide') ? 560 : 280;
  const width = Math.min(Math.max(rect.width, minWidth), window.innerWidth - 16);
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  menu.style.width = `${width}px`;
  menu.style.left = `${left}px`;
  menu.hidden = false;
  const menuHeight = menu.offsetHeight || 280;
  const spaceBelow = window.innerHeight - rect.bottom - 8;
  const spaceAbove = rect.top - 8;
  const openUp = spaceBelow < Math.min(menuHeight, 240) && spaceAbove > spaceBelow;
  menu.style.top = openUp
    ? `${Math.max(8, rect.top - menuHeight - 4)}px`
    : `${Math.min(rect.bottom + 4, window.innerHeight - menuHeight - 8)}px`;
}

function openWfmRivenPopover(kind) {
  const isPos = kind === 'pos';
  const box = document.getElementById(isPos ? 'wfmRivenPosBox' : 'wfmRivenNegBox');
  const menu = document.getElementById(isPos ? 'wfmRivenPosMenu' : 'wfmRivenNegMenu');
  if (!box || !menu) return;
  const wasOpen = !menu.hidden;
  closeWfmRivenPopovers();
  if (wasOpen) return;
  box.classList.add('open');
  if (isPos) {
    wfmRivenPosQuery = '';
    const search = document.getElementById('wfmRivenPosSearch');
    if (search) search.value = '';
    renderWfmRivenPosList();
    renderWfmRivenQuickList();
  } else {
    renderWfmRivenNegList();
  }
  // 挂到 body 上，脱离筛选容器的 overflow 裁剪
  if (menu.parentElement !== document.body) document.body.appendChild(menu);
  positionWfmRivenPopover(box, menu);
  if (isPos) {
    const search = document.getElementById('wfmRivenPosSearch');
    search?.focus();
  }
}

function resetWfmRivenFilter() {
  wfmRivenFilter.positives = [];
  wfmRivenFilter.negative = 'any';
  wfmRivenFilter.negMode = 'all';
  wfmRivenFilter.polarity = 'all';
  wfmRivenFilter.status = 'all';
  wfmRivenFilter.trade = 'all';
  wfmRivenFilter.sort = 'price_desc';
  wfmRivenFilter.minPrice = '';
  wfmRivenFilter.maxPrice = '';
  wfmRivenFilter.minRerolls = '';
  wfmRivenFilter.maxRerolls = '';
  wfmRivenPosQuery = '';
  const posSearch = document.getElementById('wfmRivenPosSearch');
  if (posSearch) posSearch.value = '';
  closeWfmRivenPopovers();
  // 更新状态按钮高亮
  document.querySelectorAll('#wfmRivenStatus .wm-seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === 'all');
  });
  document.querySelectorAll('#wfmRivenTrade .wm-seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === 'all');
  });
  renderWfmRivenFilterUi();
  renderWfmRivenOrderPanel(wfmRivenSelectedSlug);
}

function renderWfmRivenNotice(text, isError = false) {
  const notice = document.getElementById('wfmRivenNotice');
  if (!notice) return;
  if (!text) {
    notice.hidden = true;
    notice.textContent = '';
    notice.classList.remove('error');
    return;
  }
  notice.hidden = false;
  notice.textContent = text;
  notice.classList.toggle('error', isError);
}

function renderWfmRiven() {
  renderWfmRivenOrderPanel(wfmRivenSelectedSlug);
}

async function fetchWfmRivenAuctions(slug) {
  wfmRivenSearching = true;
  renderWfmRivenOrderPanel(slug);
  console.log('[WM 裂罅] 拍卖搜索:',
    `https://api.warframe.market/v1/auctions/search?type=riven&sort_by=price_asc&weapon_url_name=${encodeURIComponent(slug)}`);
  try {
    const auctions = await window.api.wfmRivenAuctionSearch({
      ...wfmOrderRequestOptions(),
      weaponUrlName: slug,
      token: wfmToken || '',
    });
    const list = Array.isArray(auctions) ? auctions : [];
    wfmRivenCacheStore(slug, list);
    return list;
  } catch (err) {
    showToast(`搜索裂罅拍卖失败：${wfmErrorText(err)}`, 'error');
    return wfmRivenWeaponCache.get(slug) || [];
  } finally {
    wfmRivenSearching = false;
    if (wfmRivenSelectedSlug === slug) renderWfmRivenOrderPanel(slug);
  }
}

async function selectWfmRivenWeapon(slug) {
  wfmRivenSelectedSlug = slug;
  wfmRivenShown = 60;

  const cached = wfmRivenCacheFresh(slug) ? wfmRivenWeaponCache.get(slug) : null;
  if (cached) {
    wfmRivenAuctions = cached.slice();
    wfmIndexRiven();
    renderWfmRivenOrderPanel(slug);
  } else {
    wfmRivenAuctions = [];
    renderWfmRivenOrderPanel(slug);
    const list = await fetchWfmRivenAuctions(slug);
    wfmRivenAuctions = list.slice();
    wfmIndexRiven();
    if (wfmRivenSelectedSlug === slug) renderWfmRivenOrderPanel(slug);
  }
}

async function loadWfmRiven(force = false) {
  if (wfmRivenLoading) {
    if (!force) {
      while (wfmRivenLoading) await new Promise((r) => setTimeout(r, 100));
      renderWfmRiven();
    }
    return;
  }
  if (wfmRivenLoaded && !force) {
    renderWfmRiven();
    return;
  }
  wfmRivenLoading = true;
  wfmRivenError = '';
  renderWfmRiven();
  console.log('[WM 裂罅] 武器列表: https://api.warframe.market/v2/riven/weapons');
  console.log('[WM 裂罅] 词条列表: https://api.warframe.market/v2/riven/attributes');
  try {
    const data = await window.api.wfmRivenMarket(wfmOrderRequestOptions());
    wfmRivenWeapons = Array.isArray(data?.weapons) ? data.weapons : [];
    wfmRivenAttributes = Array.isArray(data?.attributes) ? data.attributes : [];
    wfmRivenSearchSeq++;
    wfmRivenSearching = false;
    wfmRivenWeaponSlug = '';
    wfmRivenAuctions = [];
    wfmIndexRiven();
    wfmRivenLoaded = true;
  } catch (err) {
    wfmRivenError = wfmErrorText(err);
    showToast(`加载裂罅市场失败：${wfmRivenError}`, 'error');
  } finally {
    wfmRivenLoading = false;
    renderWfmRiven();
    renderWfmRivenFilterUi();
    if (invState.tab === 'rivens' && document.getElementById('view-inventory')?.classList.contains('active')) {
      renderInvList();
    }
  }
}

// ---------- 赤毒玄骸 / 帕尔沃斯姐妹市场 ----------
let wfmLichPriceTimer = null;

function wfmLichKindLabel(kind) {
  return kind === 'sister' ? '帕尔沃斯姐妹' : '赤毒玄骸';
}

function wfmLichElementLabel(element) {
  return WFM_LICH_ELEMENT_ZH[element] || element || '未知元素';
}

function wfmLichMarketData(kind = wfmLichKind) {
  return wfmLichMarket[kind] || { weapons: [], ephemeras: [], quirks: [] };
}

function wfmLichFindWeapon(kind, slug) {
  return wfmLichMarketData(kind).weapons.find((weapon) => weapon.slug === slug) || null;
}

function wfmLichWeaponName(kind, slug) {
  const weapon = wfmLichFindWeapon(kind, slug);
  return weapon?.name || slug || '未知武器';
}

function wfmLichQuirkName(kind, slug) {
  if (!slug || slug === 'none') return '无';
  const quirk = wfmLichMarketData(kind).quirks.find((item) => item.slug === slug);
  return quirk?.name || slug;
}

function wfmLichEphemeraName(kind, item) {
  if (!item?.having_ephemera) return '';
  if (kind === 'lich') {
    const ephemera = wfmLichMarketData(kind).ephemeras.find(
      (entry) => entry.element && entry.element === item.element,
    );
    if (ephemera?.name) return ephemera.name;
  }
  return '带幻纹';
}

function renderWfmLichNotice(text, isError = false) {
  const notice = document.getElementById('wfmLichNotice');
  if (!notice) return;
  if (!text) {
    notice.hidden = true;
    notice.textContent = '';
    notice.classList.remove('error');
    return;
  }
  notice.hidden = false;
  notice.textContent = text;
  notice.classList.toggle('error', isError);
}

function renderWfmLichWeaponList() {
  const listEl = document.getElementById('wfmLichWeaponList');
  const countEl = document.getElementById('wfmLichWeaponCount');
  if (!listEl) return;
  listEl.textContent = '';
  const data = wfmLichMarket[wfmLichKind];
  if (!data) {
    listEl.appendChild(wfmEmptyMini(wfmLichMarketLoading[wfmLichKind] ? '武器列表加载中…' : '暂无武器数据'));
    if (countEl) countEl.textContent = '';
    return;
  }
  const q = String(wfmLichFilter.query || '').trim().toLowerCase();
  const matches = data.weapons.filter((weapon) => {
    if (!q) return true;
    return `${weapon.name || ''} ${weapon.nameEn || ''} ${weapon.slug || ''}`.toLowerCase().includes(q);
  });
  if (countEl) countEl.textContent = `${matches.length} 把`;
  if (!matches.length) {
    listEl.appendChild(wfmEmptyMini('没有匹配的武器'));
    return;
  }
  matches.forEach((weapon) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `wm-item-row${weapon.slug === wfmLichSelectedSlug ? ' active' : ''}`;
    const info = document.createElement('div');
    info.className = 'wm-item-info';
    const name = document.createElement('b');
    name.textContent = weapon.name || weapon.slug;
    const sub = document.createElement('span');
    sub.textContent = [weapon.nameEn, weapon.slug].filter(Boolean).join(' · ');
    info.append(name, sub);
    btn.appendChild(info);
    if (weapon.reqMasteryRank !== null && weapon.reqMasteryRank !== undefined) {
      const meta = document.createElement('span');
      meta.className = 'wm-item-row-meta';
      meta.textContent = `段位 ${weapon.reqMasteryRank}`;
      btn.appendChild(meta);
    }
    btn.addEventListener('click', () => selectWfmLichWeapon(weapon.slug));
    listEl.appendChild(btn);
  });
}

function renderWfmLichFilterOptions() {
  const data = wfmLichMarketData();
  const elSelect = document.getElementById('wfmLichElement');
  if (elSelect) {
    const current = wfmLichFilter.element;
    elSelect.textContent = '';
    const all = document.createElement('option');
    all.value = 'all';
    all.textContent = '全部元素';
    elSelect.appendChild(all);
    WFM_LICH_ELEMENTS.forEach((element) => {
      const option = document.createElement('option');
      option.value = element;
      option.textContent = wfmLichElementLabel(element);
      elSelect.appendChild(option);
    });
    elSelect.value = WFM_LICH_ELEMENTS.includes(current) ? current : 'all';
    wfmLichFilter.element = elSelect.value;
  }
  const quirkSelect = document.getElementById('wfmLichQuirk');
  if (quirkSelect) {
    const current = wfmLichFilter.quirk;
    quirkSelect.textContent = '';
    const all = document.createElement('option');
    all.value = 'all';
    all.textContent = '全部技能';
    quirkSelect.appendChild(all);
    const none = document.createElement('option');
    none.value = 'none';
    none.textContent = '无技能';
    quirkSelect.appendChild(none);
    data.quirks
      .filter((quirk) => quirk?.slug && quirk.slug !== 'none')
      .forEach((quirk) => {
        const option = document.createElement('option');
        option.value = quirk.slug;
        option.textContent = quirk.name || quirk.slug;
        quirkSelect.appendChild(option);
      });
    const valid = [...quirkSelect.options].some((option) => option.value === current);
    quirkSelect.value = valid ? current : 'all';
    wfmLichFilter.quirk = quirkSelect.value;
  }
  const ephemeraSelect = document.getElementById('wfmLichEphemera');
  if (ephemeraSelect) ephemeraSelect.value = wfmLichFilter.ephemera;
  const sortSelect = document.getElementById('wfmLichSort');
  if (sortSelect) sortSelect.value = wfmLichFilter.sort;
  const minPriceInput = document.getElementById('wfmLichMinPrice');
  const maxPriceInput = document.getElementById('wfmLichMaxPrice');
  if (minPriceInput && document.activeElement !== minPriceInput) minPriceInput.value = wfmLichFilter.minPrice;
  if (maxPriceInput && document.activeElement !== maxPriceInput) maxPriceInput.value = wfmLichFilter.maxPrice;
  document.querySelectorAll('#wfmLichStatus .wm-seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === wfmLichFilter.status);
  });
}

async function ensureWfmLichMarket(kind, force = false) {
  if (!force && wfmLichMarket[kind]) return wfmLichMarket[kind];
  if (wfmLichMarketLoading[kind]) return wfmLichMarketLoading[kind];
  renderWfmLichWeaponList();
  const task = (async () => {
    try {
      const data = await window.api.wfmLichMarket(kind);
      wfmLichMarket[kind] = {
        weapons: Array.isArray(data?.weapons) ? data.weapons : [],
        ephemeras: Array.isArray(data?.ephemeras) ? data.ephemeras : [],
        quirks: Array.isArray(data?.quirks) ? data.quirks : [],
      };
      return wfmLichMarket[kind];
    } catch (err) {
      const message = wfmErrorText(err);
      renderWfmLichNotice(`加载${wfmLichKindLabel(kind)}数据失败：${message}`, true);
      showToast(`加载${wfmLichKindLabel(kind)}数据失败：${message}`, 'error');
      return null;
    }
  })();
  wfmLichMarketLoading[kind] = task;
  renderWfmLichWeaponList();
  try {
    return await task;
  } finally {
    delete wfmLichMarketLoading[kind];
    if (kind === wfmLichKind) {
      renderWfmLichWeaponList();
      renderWfmLichFilterOptions();
      renderWfmLichOrderPanel();
    }
  }
}

async function fetchWfmLichAuctions(kind, slug, force = false) {
  const key = `${kind}:${slug}`;
  if (!force && wfmLichAuctionCache.has(key)) return wfmLichAuctionCache.get(key);
  wfmLichSearching = true;
  renderWfmLichOrderPanel();
  try {
    const auctions = await window.api.wfmLichAuctionSearch({
      ...wfmOrderRequestOptions(),
      type: kind,
      weaponUrlName: slug,
      sortBy: 'price_asc',
      token: wfmToken || '',
    });
    const list = Array.isArray(auctions) ? auctions : [];
    wfmLichAuctionCache.set(key, list);
    return list;
  } catch (err) {
    showToast(`搜索${wfmLichKindLabel(kind)}拍卖失败：${wfmErrorText(err)}`, 'error');
    return wfmLichAuctionCache.get(key) || [];
  } finally {
    wfmLichSearching = false;
    if (kind === wfmLichKind && slug === wfmLichSelectedSlug) renderWfmLichOrderPanel();
  }
}

async function selectWfmLichWeapon(slug) {
  if (!slug) return;
  const kind = wfmLichKind;
  wfmLichSelectedSlug = slug;
  wfmLichShown = 60;
  renderWfmLichWeaponList();
  const key = `${kind}:${slug}`;
  if (wfmLichAuctionCache.has(key)) {
    wfmLichAuctions = wfmLichAuctionCache.get(key).slice();
    wfmLichSearching = false;
    renderWfmLichOrderPanel();
    return;
  }
  wfmLichAuctions = [];
  wfmLichSearching = true;
  renderWfmLichOrderPanel();
  const list = await fetchWfmLichAuctions(kind, slug);
  if (kind !== wfmLichKind || slug !== wfmLichSelectedSlug) return;
  wfmLichAuctions = list.slice();
  renderWfmLichOrderPanel();
}

function filterWfmLichAuctions() {
  const f = wfmLichFilter;
  const minRaw = String(f.minPrice ?? '').trim();
  const maxRaw = String(f.maxPrice ?? '').trim();
  const minPrice = minRaw === '' ? null : Number(minRaw);
  const maxPrice = maxRaw === '' ? null : Number(maxRaw);
  return wfmLichAuctions
    .filter((auction) => {
      const item = auction?.item || {};
      if (f.element !== 'all' && item.element !== f.element) return false;
      if (f.ephemera === 'yes' && !item.having_ephemera) return false;
      if (f.ephemera === 'no' && item.having_ephemera) return false;
      if (f.quirk !== 'all') {
        const quirk = item.quirk || 'none';
        if (quirk !== f.quirk) return false;
      }
      const status = auction?.owner?.status || 'offline';
      if (f.status === 'active') {
        if (status !== 'online' && status !== 'ingame') return false;
      } else if (f.status !== 'all' && status !== f.status) {
        return false;
      }
      const price = getWfmRivenPrice(auction);
      if (minPrice !== null && Number.isFinite(minPrice) && price < minPrice) return false;
      if (maxPrice !== null && Number.isFinite(maxPrice) && price > maxPrice) return false;
      return true;
    })
    .sort((a, b) => {
      if (f.sort === 'price_desc') return getWfmRivenPrice(b) - getWfmRivenPrice(a);
      if (f.sort === 'latest') return (new Date(b.created).getTime() || 0) - (new Date(a.created).getTime() || 0);
      if (f.sort === 'damage') return (Number(b.item?.damage) || 0) - (Number(a.item?.damage) || 0);
      return getWfmRivenPrice(a) - getWfmRivenPrice(b);
    });
}

function createWfmLichRow(auction) {
  const item = auction.item || {};
  const owner = auction.owner || {};
  const kind = item.type === 'sister' || item.type === 'lich' ? item.type : wfmLichKind;
  const weaponName = wfmLichWeaponName(kind, item.weapon_url_name);
  const price = getWfmRivenPrice(auction);
  const element = item.element || '';
  const elementLabel = wfmLichElementLabel(element);
  const damage = Number(item.damage);
  const ephemeraName = wfmLichEphemeraName(kind, item);
  const quirkName = wfmLichQuirkName(kind, item.quirk);
  const row = document.createElement('div');
  row.className = 'wm-riven-row wfmLich-row';

  const priceCell = document.createElement('div');
  priceCell.className = 'wm-riven-price';
  const priceValue = document.createElement('b');
  const priceNum = document.createElement('span');
  priceNum.textContent = wfmFormatPlatinum(price);
  const priceUnit = document.createElement('i');
  priceUnit.textContent = '白金';
  priceValue.append(priceNum, priceUnit);
  priceCell.appendChild(priceValue);
  const tradeTag = document.createElement('span');
  tradeTag.className = `riven-trade-tag ${auction.is_direct_sell ? 'direct' : 'auction'}`;
  tradeTag.textContent = auction.is_direct_sell ? '直售' : '拍卖';
  priceCell.appendChild(tradeTag);
  const startPrice = Number(auction.starting_price);
  if (!auction.is_direct_sell && Number.isFinite(startPrice) && startPrice !== price) {
    const start = document.createElement('span');
    start.className = 'wm-riven-start';
    start.textContent = `起标 ${wfmFormatPlatinum(startPrice)}`;
    priceCell.appendChild(start);
  }
  row.appendChild(priceCell);

  const weaponCell = document.createElement('div');
  weaponCell.className = 'wm-riven-weapon';
  const weaponNameEl = document.createElement('b');
  weaponNameEl.textContent = weaponName;
  const sub = document.createElement('span');
  sub.className = 'wm-riven-mod-name';
  const weapon = wfmLichFindWeapon(kind, item.weapon_url_name);
  sub.textContent = [wfmLichKindLabel(kind), weapon?.nameEn || item.weapon_url_name].filter(Boolean).join(' · ');
  sub.title = sub.textContent;
  weaponCell.append(weaponNameEl, sub);
  row.appendChild(weaponCell);

  const attrsCell = document.createElement('div');
  attrsCell.className = 'wfmLich-attrs';
  const attrLine = document.createElement('div');
  attrLine.className = 'wfmLich-attr-line';
  const elementTag = document.createElement('span');
  elementTag.className = `wfmLich-element el-${element || 'unknown'}`;
  elementTag.textContent = elementLabel;
  attrLine.appendChild(elementTag);
  const damageEl = document.createElement('span');
  damageEl.className = 'wfmLich-damage';
  damageEl.textContent = Number.isFinite(damage) ? `${damage}% 伤害` : '伤害 —';
  attrLine.appendChild(damageEl);
  attrsCell.appendChild(attrLine);
  const ephemeraLine = document.createElement('div');
  ephemeraLine.className = 'wfmLich-attr-line';
  const ephemeraEl = document.createElement('span');
  ephemeraEl.className = `wfmLich-ephemera${ephemeraName ? '' : ' none'}`;
  ephemeraEl.textContent = ephemeraName ? `幻纹：${ephemeraName}` : '无幻纹';
  ephemeraEl.title = ephemeraEl.textContent;
  ephemeraLine.appendChild(ephemeraEl);
  attrsCell.appendChild(ephemeraLine);
  row.appendChild(attrsCell);

  const quirkCell = document.createElement('div');
  quirkCell.className = 'wfmLich-quirk';
  const quirkLabel = document.createElement('span');
  quirkLabel.textContent = '技能';
  const quirkValue = document.createElement('b');
  if (quirkName === '无') quirkValue.className = 'none';
  quirkValue.textContent = quirkName;
  quirkValue.title = quirkName;
  quirkCell.append(quirkLabel, quirkValue);
  row.appendChild(quirkCell);

  const sellerCell = document.createElement('div');
  sellerCell.className = 'wm-riven-seller';
  sellerCell.appendChild(createWfmStatusBadge(owner.status));
  const sellerName = document.createElement('span');
  sellerName.className = 'wm-riven-seller-name';
  sellerName.textContent = owner.ingame_name || owner.slug || '未知玩家';
  sellerName.title = sellerName.textContent;
  sellerCell.appendChild(sellerName);
  row.appendChild(sellerCell);

  const actionsCell = document.createElement('div');
  actionsCell.className = 'wm-riven-actions';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'wm-copy-btn';
  copyBtn.textContent = '复制私聊';
  const traits = [`${elementLabel}${Number.isFinite(damage) ? ` ${damage}%` : ''}`];
  if (ephemeraName) traits.push(ephemeraName);
  if (quirkName !== '无') traits.push(quirkName);
  const whisper = `/w ${owner.ingame_name || owner.slug || ''} Hi! I want to buy your ${weaponName} ${kind === 'sister' ? 'sister' : 'lich'} (${traits.join(', ')}) for ${price}p`;
  copyBtn.addEventListener('click', () => copyWfmText(whisper));
  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'wm-copy-btn';
  openBtn.textContent = '查看';
  openBtn.addEventListener('click', () => {
    window.api?.openExternal?.(`https://warframe.market/zh-hans/auction/${encodeURIComponent(auction.id)}`);
  });
  actionsCell.append(copyBtn, openBtn);
  row.appendChild(actionsCell);
  return row;
}

function renderWfmLichOrderPanel() {
  const panel = document.getElementById('wfmLichOrderPanel');
  const titleEl = document.getElementById('wfmLichOrderTitle');
  const slugEl = document.getElementById('wfmLichOrderSlug');
  const countEl = document.getElementById('wfmLichCount');
  const openWebBtn = document.getElementById('wfmLichOpenWeb');
  const refreshBtn = document.getElementById('wfmLichRefreshWeapon');
  if (!panel) return;
  panel.textContent = '';
  const kind = wfmLichKind;
  const slug = wfmLichSelectedSlug;

  if (!slug) {
    if (titleEl) titleEl.textContent = '拍卖列表';
    if (slugEl) slugEl.textContent = '';
    if (countEl) countEl.textContent = '';
    if (openWebBtn) openWebBtn.hidden = true;
    if (refreshBtn) refreshBtn.hidden = true;
    panel.appendChild(wfmEmptyBlock('选择左侧武器查看拍卖', '显示该武器的赤毒玄骸 / 姐妹拍卖订单。'));
    return;
  }

  const weapon = wfmLichFindWeapon(kind, slug);
  if (titleEl) titleEl.textContent = weapon?.name || slug;
  if (slugEl) slugEl.textContent = slug;
  if (openWebBtn) openWebBtn.hidden = false;
  if (refreshBtn) refreshBtn.hidden = false;

  if (wfmLichSearching) {
    if (countEl) countEl.textContent = '';
    panel.appendChild(wfmEmptyBlock('正在搜索…', `正在从 Warframe Market 获取该武器的${wfmLichKindLabel(kind)}拍卖`));
    return;
  }

  const list = filterWfmLichAuctions();
  if (countEl) countEl.textContent = `${list.length} 条`;
  if (!list.length) {
    panel.appendChild(wfmLichAuctions.length
      ? wfmEmptyBlock('没有符合条件的拍卖', '可尝试重置筛选条件或放宽价格区间')
      : wfmEmptyBlock('没有该武器的拍卖', '可尝试切换类型、调整筛选或前往官方市场查看更多'));
    return;
  }

  const stat = wfmRivenPriceSummary(list.map(getWfmRivenPrice));
  if (stat) {
    const summary = document.createElement('div');
    summary.className = 'wfmLich-summary';
    const addItem = (label, value) => {
      const span = document.createElement('span');
      span.append(`${label} `);
      const b = document.createElement('b');
      b.textContent = value;
      span.appendChild(b);
      summary.appendChild(span);
    };
    addItem('在售', `${stat.count} 条`);
    addItem('最低', `${wfmFormatPlatinum(stat.min)} 白金`);
    addItem('中位', `${wfmFormatPlatinum(stat.median)} 白金`);
    addItem('均价', `${wfmFormatPlatinum(stat.avg)} 白金`);
    panel.appendChild(summary);
  }

  const head = document.createElement('div');
  head.className = 'wm-riven-row wm-riven-head wfmLich-row';
  ['价格', '武器', '元素 / 幻纹', '技能', '卖家', '操作'].forEach((label, index) => {
    const cell = document.createElement('span');
    if (index === 5) cell.className = 'wm-riven-head-action';
    cell.textContent = label;
    head.appendChild(cell);
  });
  panel.appendChild(head);
  list.slice(0, wfmLichShown).forEach((auction) => panel.appendChild(createWfmLichRow(auction)));
  if (list.length > wfmLichShown) {
    const more = document.createElement('div');
    more.className = 'wm-list-footer';
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'btn-sm';
    moreBtn.textContent = `显示更多（剩余 ${list.length - wfmLichShown} 条）`;
    moreBtn.addEventListener('click', () => {
      wfmLichShown += 60;
      renderWfmLichOrderPanel();
    });
    more.appendChild(moreBtn);
    panel.appendChild(more);
  }
}

function resetWfmLichFilter() {
  clearTimeout(wfmLichPriceTimer);
  wfmLichFilter.element = 'all';
  wfmLichFilter.ephemera = 'all';
  wfmLichFilter.quirk = 'all';
  wfmLichFilter.status = 'all';
  wfmLichFilter.sort = 'price_asc';
  wfmLichFilter.minPrice = '';
  wfmLichFilter.maxPrice = '';
  wfmLichShown = 60;
  renderWfmLichFilterOptions();
  renderWfmLichOrderPanel();
}

async function loadWfmLich(force = false) {
  renderWfmLichWeaponList();
  renderWfmLichFilterOptions();
  renderWfmLichOrderPanel();
  await ensureWfmLichMarket(wfmLichKind, force);
}

async function setWfmLichKind(kind) {
  const next = kind === 'sister' ? 'sister' : 'lich';
  if (next === wfmLichKind) return;
  wfmLichKind = next;
  wfmLichSelectedSlug = '';
  wfmLichAuctions = [];
  wfmLichShown = 60;
  const keepSort = wfmLichFilter.sort || 'price_asc';
  wfmLichFilter = {
    query: '',
    element: 'all',
    ephemera: 'all',
    quirk: 'all',
    status: 'all',
    sort: keepSort,
    minPrice: '',
    maxPrice: '',
  };
  const searchInput = document.getElementById('wfmLichSearch');
  if (searchInput) searchInput.value = '';
  document.querySelectorAll('#wfmLichKind .wm-seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === wfmLichKind);
  });
  renderWfmLichNotice('');
  await loadWfmLich(false);
}

function setWfmCreateSegmented(containerId, value) {
  const container = document.getElementById(containerId);
  if (!container) return;
  [...container.querySelectorAll('.wm-seg-btn')].forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === String(value));
  });
}

function syncWfmCreateItemUi(resetRank = false) {
  const rankInput = document.getElementById('wfmCreateRank');
  const slugEl = document.getElementById('wfmCreateItemSlug');
  const hintEl = document.getElementById('wfmCreateHint');
  if (!rankInput || !slugEl || !hintEl) return;
  if (!wfmCreateItem) {
    slugEl.textContent = '';
    rankInput.disabled = true;
    rankInput.removeAttribute('max');
    rankInput.value = '0';
    hintEl.textContent = '';
    return;
  }
  slugEl.textContent = wfmCreateItem.slug || '';
  const hasRank = wfmCreateItem.maxRank !== null && wfmCreateItem.maxRank !== undefined;
  rankInput.disabled = !hasRank;
  if (hasRank) {
    const maxRank = Number(wfmCreateItem.maxRank);
    rankInput.max = String(maxRank);
    if (resetRank || rankInput.value === '') {
      rankInput.value = String(maxRank);
    } else {
      const current = Number(rankInput.value);
      if (!Number.isFinite(current) || current < 0 || current > maxRank) {
        rankInput.value = String(maxRank);
      }
    }
  } else {
    rankInput.removeAttribute('max');
    rankInput.value = '0';
  }
  const parts = [];
  if (wfmEditOrder) {
    if (wfmEditOrder.perTrade && wfmEditOrder.perTrade > 1) parts.push(`每单 ${wfmEditOrder.perTrade} 件`);
    if (wfmEditOrder.rank !== undefined && wfmEditOrder.rank !== null) parts.push(`等级 ${wfmEditOrder.rank}`);
    if (wfmEditOrder.charges !== undefined && wfmEditOrder.charges !== null) parts.push(`充能 ${wfmEditOrder.charges}`);
    if (wfmEditOrder.subtype) parts.push(`变体 ${wfmEditOrder.subtype}`);
  } else {
    if (wfmCreateItem.bulkTradable) parts.push('批量交易物品按每单 1 件发布');
    if (wfmCreateItem.maxCharges !== null && wfmCreateItem.maxCharges !== undefined) {
      parts.push(`充能 ${wfmCreateItem.maxCharges}`);
    }
    if (Array.isArray(wfmCreateItem.subtypes) && wfmCreateItem.subtypes.length) {
      parts.push(`变体 ${wfmCreateItem.subtypes[0]}`);
    }
  }
  if (wfmCreatePriceHint) parts.push(wfmCreatePriceHint);
  hintEl.textContent = parts.join(' · ');
}

function getWfmCreateLowestIngameSell(orders, item, rankValue) {
  const hasRank = item?.maxRank !== null && item?.maxRank !== undefined;
  const prices = (orders || [])
    .filter((order) => {
      if (String(order?.type || '').toLowerCase() !== 'sell') return false;
      if (order?.user?.status !== 'ingame') return false;
      if (hasRank && Number(order?.rank) !== Number(rankValue)) return false;
      return Number.isFinite(Number(order?.platinum));
    })
    .map((order) => Number(order.platinum));
  return prices.length ? Math.min(...prices) : null;
}

let wfmCreatePriceTouched = false; // 用户手动编辑过价格后不再自动覆盖

function applyWfmCreateAutoPrice() {
  if (wfmEditOrder || wfmCreatePriceTouched) return;
  if (!wfmCreateItem || !wfmCreateItemOrders.length) return;
  const rankInput = document.getElementById('wfmCreateRank');
  const priceInput = document.getElementById('wfmCreatePrice');
  const hasRank = wfmCreateItem.maxRank !== null && wfmCreateItem.maxRank !== undefined;
  const rankValue = hasRank ? Number(rankInput?.value) : null;
  if (hasRank && !Number.isFinite(rankValue)) return;
  const lowest = getWfmCreateLowestIngameSell(wfmCreateItemOrders, wfmCreateItem, rankValue);
  if (lowest !== null) {
    if (priceInput && !String(priceInput.value).trim()) priceInput.value = String(lowest);
    wfmCreatePriceHint = `当前游戏中的玩家出售的最低价为：${wfmFormatPlatinum(lowest)} 白金`;
  } else {
    wfmCreatePriceHint = '当前游戏中的玩家出售的最低价为：暂无';
  }
  syncWfmCreateItemUi(false);
}

async function loadWfmCreateItemOrders(item) {
  const seq = ++wfmCreateOrderFetchSeq;
  wfmCreateItemOrders = [];
  wfmCreatePriceHint = '正在获取当前游戏中的玩家出售的最低价…';
  syncWfmCreateItemUi(false);
  try {
    const list = await window.api?.wfmItemOrders?.(item.slug, wfmOrderRequestOptions());
    if (seq !== wfmCreateOrderFetchSeq || wfmCreateItem !== item) return;
    wfmCreateItemOrders = Array.isArray(list) ? list : [];
    applyWfmCreateAutoPrice();
  } catch {
    if (seq !== wfmCreateOrderFetchSeq || wfmCreateItem !== item) return;
    wfmCreateItemOrders = [];
    wfmCreatePriceHint = '当前游戏中的玩家出售的最低价获取失败';
    syncWfmCreateItemUi(false);
  }
}

function hideWfmCreateSuggestions() {
  const box = document.getElementById('wfmCreateSuggest');
  if (box) {
    box.hidden = true;
    box.textContent = '';
  }
}

function renderWfmCreateSuggestions(query) {
  const box = document.getElementById('wfmCreateSuggest');
  if (!box) return;
  box.textContent = '';
  const q = String(query || '').trim().toLowerCase();
  if (!q) {
    box.hidden = true;
    return;
  }
  if (!wfmItems.length) {
    const empty = document.createElement('div');
    empty.className = 'wm-suggest-empty';
    empty.textContent = '物品库加载中…';
    box.appendChild(empty);
    box.hidden = false;
    return;
  }
  const matches = wfmItems.filter((item) => (
    `${item.name || ''} ${item.nameEn || ''} ${item.slug || ''}`.toLowerCase().includes(q)
  )).slice(0, 40);
  if (!matches.length) {
    const empty = document.createElement('div');
    empty.className = 'wm-suggest-empty';
    empty.textContent = '没有匹配的物品';
    box.appendChild(empty);
    box.hidden = false;
    return;
  }
  matches.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wm-suggest-item';
    btn.textContent = item.name || item.slug;
    const slug = document.createElement('span');
    slug.textContent = item.slug || '';
    btn.appendChild(slug);
    btn.addEventListener('mousedown', (event) => event.preventDefault());
    btn.addEventListener('click', () => {
      wfmCreateItem = item;
      wfmCreateItemOrders = [];
      wfmCreatePriceHint = '';
      const input = document.getElementById('wfmCreateItemSearch');
      if (input) input.value = item.name || item.slug || '';
      syncWfmCreateItemUi(true);
      hideWfmCreateSuggestions();
      loadWfmCreateItemOrders(item);
    });
    box.appendChild(btn);
  });
  box.hidden = false;
}

function setWfmCreateModalMode(editing) {
  const modal = document.getElementById('wfmCreateModal');
  const title = modal?.querySelector('.modal-head h2');
  if (title) title.textContent = editing ? '编辑订单' : '上架订单';
  const submitBtn = document.getElementById('wfmCreateSubmit');
  if (submitBtn) submitBtn.textContent = editing ? '保存修改' : '发布订单';
  const search = document.getElementById('wfmCreateItemSearch');
  if (search) search.disabled = editing;
  const visibleLabel = document.getElementById('wfmCreateVisibleLabel');
  if (visibleLabel) visibleLabel.textContent = editing ? '可见状态' : '订单初始可见度';
  document.querySelectorAll('#wfmCreateType .wm-seg-btn').forEach((btn) => {
    btn.disabled = editing;
  });
}

function openWfmCreateModal(preset) {
  if (!wfmToken) {
    showToast('请先登录 Warframe Market 账号', 'error');
    return;
  }
  const presetSlug = preset?.slug || '';
  const presetName = preset?.name || '';
  const presetQuantity = Number(preset?.quantity);
  const initialQuantity = Number.isInteger(presetQuantity) && presetQuantity > 0 ? Math.min(presetQuantity, 9999) : 1;
  const presetRank = Number(preset?.rank);
  const hasPresetRank = preset?.rank !== undefined && preset?.rank !== null && Number.isFinite(presetRank);
  const seq = ++wfmCreateOpenSeq;
  wfmEditOrder = null;
  wfmCreateItem = null;
  wfmCreateType = 'sell';
  wfmCreateVisible = true;
  wfmCreateItemOrders = [];
  wfmCreatePriceHint = '';
  wfmCreatePriceTouched = false;
  wfmCreateOrderFetchSeq += 1;
  const modal = document.getElementById('wfmCreateModal');
  const input = document.getElementById('wfmCreateItemSearch');
  const priceInput = document.getElementById('wfmCreatePrice');
  const quantityInput = document.getElementById('wfmCreateQuantity');
  if (input) input.value = '';
  if (priceInput) priceInput.value = '1';
  if (quantityInput) quantityInput.value = String(initialQuantity);
  setWfmCreateSegmented('wfmCreateType', 'sell');
  setWfmCreateSegmented('wfmCreateVisible', 'true');
  setWfmCreateModalMode(false);
  syncWfmCreateItemUi();
  hideWfmCreateSuggestions();
  if (modal) modal.classList.add('open');
  loadWfmItems(false).then(() => {
    if (seq !== wfmCreateOpenSeq) return;
    if (!modal || !modal.classList.contains('open')) return;
    if (presetSlug) {
      const item = wfmItemsBySlug.get(presetSlug) || null;
      if (item) {
        wfmCreateItem = item;
        wfmCreateItemOrders = [];
        wfmCreatePriceHint = '';
        if (input) input.value = item.name || item.slug || '';
        const rankInput = document.getElementById('wfmCreateRank');
        if (hasPresetRank && rankInput) rankInput.value = String(presetRank);
        syncWfmCreateItemUi(!hasPresetRank);
        hideWfmCreateSuggestions();
        loadWfmCreateItemOrders(item);
        return;
      }
      showToast(`物品库中未找到「${presetName || presetSlug}」`, 'error');
    }
    if (input && input.value.trim()) renderWfmCreateSuggestions(input.value);
  });
}

function openWfmEditModal(order) {
  if (!wfmToken) {
    showToast('请先登录 Warframe Market 账号', 'error');
    return;
  }
  const item = wfmFindItemByOrder(order);
  wfmCreateOpenSeq += 1;
  wfmEditOrder = order;
  wfmCreateItem = item || null;
  wfmCreateType = order.type === 'buy' ? 'buy' : 'sell';
  wfmCreateVisible = Boolean(order.visible);
  wfmCreateItemOrders = [];
  wfmCreatePriceHint = '';
  wfmCreatePriceTouched = false;
  wfmCreateOrderFetchSeq += 1;

  const modal = document.getElementById('wfmCreateModal');
  const input = document.getElementById('wfmCreateItemSearch');
  const priceInput = document.getElementById('wfmCreatePrice');
  const quantityInput = document.getElementById('wfmCreateQuantity');
  const rankInput = document.getElementById('wfmCreateRank');
  if (input) input.value = item?.name || item?.slug || order.itemId || '';
  if (priceInput) priceInput.value = String(order.platinum ?? 1);
  if (quantityInput) quantityInput.value = String(order.quantity ?? 1);
  setWfmCreateSegmented('wfmCreateType', wfmCreateType);
  setWfmCreateSegmented('wfmCreateVisible', String(wfmCreateVisible));
  if (rankInput) {
    const initialRank = order.rank !== undefined && order.rank !== null
      ? order.rank
      : (item?.maxRank ?? 0);
    rankInput.value = String(initialRank);
  }
  setWfmCreateModalMode(true);
  syncWfmCreateItemUi(false);
  hideWfmCreateSuggestions();
  if (modal) modal.classList.add('open');
}

function closeWfmCreateModal() {
  const modal = document.getElementById('wfmCreateModal');
  if (modal) modal.classList.remove('open');
  wfmEditOrder = null;
  wfmCreateOrderFetchSeq += 1;
  setWfmCreateModalMode(false);
  hideWfmCreateSuggestions();
}

async function submitWfmEditOrder(order) {
  const priceInput = document.getElementById('wfmCreatePrice');
  const quantityInput = document.getElementById('wfmCreateQuantity');
  const rankInput = document.getElementById('wfmCreateRank');
  const submitBtn = document.getElementById('wfmCreateSubmit');
  const platinum = Number(priceInput?.value);
  const quantity = Number(quantityInput?.value);
  if (!Number.isInteger(platinum) || platinum < 1 || platinum > 900000) {
    showToast('单价必须是 1 到 900000 之间的整数', 'error');
    return;
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
    showToast('数量必须是 1 到 9999 之间的整数', 'error');
    return;
  }
  const perTrade = Number(order.perTrade) || 1;
  if (perTrade > 1 && quantity % perTrade !== 0) {
    showToast(`数量必须是每单数量（${perTrade}）的倍数`, 'error');
    return;
  }
  const item = wfmFindItemByOrder(order) || wfmCreateItem;
  const payload = {
    platinum,
    quantity,
    visible: Boolean(wfmCreateVisible),
  };
  if (item && item.maxRank !== null && item.maxRank !== undefined) {
    const maxRank = Number(item.maxRank);
    const rank = Number(rankInput?.value);
    if (!Number.isInteger(rank) || rank < 0 || rank > maxRank) {
      showToast(`Mod 等级必须在 0 到 ${maxRank} 之间`, 'error');
      return;
    }
    payload.rank = rank;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = '保存中…';
  }
  try {
    await window.api.wfmUpdateOrder(order.id, payload, wfmToken, wfmOrderRequestOptions());
    Object.assign(order, payload);
    order.updatedAt = new Date().toISOString();
    showToast('订单已更新', 'success');
    closeWfmCreateModal();
    renderWfmMy();
  } catch (err) {
    showToast(`更新订单失败：${wfmErrorText(err)}`, 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = wfmEditOrder ? '保存修改' : '发布订单';
    }
  }
}

function openWfmCloseModal(order) {
  if (!wfmToken) {
    showToast('请先登录 Warframe Market 账号', 'error');
    return;
  }
  wfmCloseOrderTarget = order;
  const item = wfmFindItemByOrder(order);
  const isBuy = order.type === 'buy';
  const qty = Number(order.quantity) || 1;
  const perTrade = Number(order.perTrade) || 1;
  const title = document.getElementById('wfmCloseTitle');
  const info = document.getElementById('wfmCloseInfo');
  const qtyLabel = document.getElementById('wfmCloseQtyLabel');
  const qtyInput = document.getElementById('wfmCloseQty');
  const hint = document.getElementById('wfmCloseHint');
  const submitBtn = document.getElementById('wfmCloseSubmit');
  if (title) title.textContent = isBuy ? '标记已购入' : '标记已售出';
  if (info) {
    const parts = [
      item?.name || order.itemId || '物品',
      `${wfmFormatPlatinum(order.platinum)} 白金`,
      `当前剩余 ×${qty}`,
    ];
    if (perTrade > 1) parts.push(`每单 ${perTrade} 件`);
    info.textContent = parts.join(' · ');
  }
  if (qtyLabel) qtyLabel.textContent = isBuy ? '已购入数量' : '已售出数量';
  if (qtyInput) {
    qtyInput.min = '1';
    qtyInput.max = String(qty);
    qtyInput.value = String(qty);
  }
  if (hint) {
    const notes = [`输入本次${isBuy ? '购入' : '售出'}的数量，达到剩余数量时订单将关闭并移除`];
    if (perTrade > 1) notes.push(`数量需为每单数量（${perTrade}）的倍数`);
    hint.textContent = notes.join(' · ');
  }
  if (submitBtn) submitBtn.textContent = '确认';
  const modal = document.getElementById('wfmCloseModal');
  if (modal) modal.classList.add('open');
}

function closeWfmCloseModal() {
  const modal = document.getElementById('wfmCloseModal');
  if (modal) modal.classList.remove('open');
  wfmCloseOrderTarget = null;
}

async function submitWfmCloseOrder() {
  const order = wfmCloseOrderTarget;
  if (!order) return;
  const qtyInput = document.getElementById('wfmCloseQty');
  const submitBtn = document.getElementById('wfmCloseSubmit');
  const remaining = Number(order.quantity) || 1;
  const perTrade = Number(order.perTrade) || 1;
  const closeQty = Number(qtyInput?.value);
  if (!Number.isInteger(closeQty) || closeQty < 1 || closeQty > remaining) {
    showToast(`数量必须是 1 到 ${remaining} 之间的整数`, 'error');
    return;
  }
  if (perTrade > 1 && closeQty % perTrade !== 0) {
    showToast(`数量必须是每单数量（${perTrade}）的倍数`, 'error');
    return;
  }
  const isBuy = order.type === 'buy';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = '提交中…';
  }
  try {
    await window.api.wfmCloseOrder(order.id, closeQty, wfmToken, wfmOrderRequestOptions());
    if (closeQty >= remaining) {
      wfmMyRaw = wfmMyRaw.filter((entry) => entry.id !== order.id);
      showToast(isBuy ? '订单已全部购入并关闭' : '订单已全部售出并关闭', 'success');
    } else {
      order.quantity = remaining - closeQty;
      showToast(`已${isBuy ? '购入' : '售出'} ${closeQty} 件，剩余 ${order.quantity} 件`, 'success');
    }
    closeWfmCloseModal();
    renderWfmMy();
  } catch (err) {
    showToast(`关闭订单失败：${wfmErrorText(err)}`, 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '确认';
    }
  }
}

async function submitWfmCreateOrder() {
  if (!wfmToken) {
    showToast('请先登录 Warframe Market 账号', 'error');
    return;
  }
  if (wfmEditOrder) {
    await submitWfmEditOrder(wfmEditOrder);
    return;
  }
  if (!wfmCreateItem) {
    showToast('请先选择物品', 'error');
    return;
  }
  const priceInput = document.getElementById('wfmCreatePrice');
  const quantityInput = document.getElementById('wfmCreateQuantity');
  const rankInput = document.getElementById('wfmCreateRank');
  const submitBtn = document.getElementById('wfmCreateSubmit');
  const platinum = Number(priceInput?.value);
  const quantity = Number(quantityInput?.value);
  if (!Number.isInteger(platinum) || platinum < 1 || platinum > 900000) {
    showToast('单价必须是 1 到 900000 之间的整数', 'error');
    return;
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
    showToast('数量必须是 1 到 9999 之间的整数', 'error');
    return;
  }
  const item = wfmCreateItem;
  const payload = {
    itemId: item.id,
    type: wfmCreateType === 'buy' ? 'buy' : 'sell',
    platinum,
    quantity,
    visible: Boolean(wfmCreateVisible),
  };
  if (item.maxRank !== null && item.maxRank !== undefined) {
    const maxRank = Number(item.maxRank);
    const rank = Number(rankInput?.value);
    if (!Number.isInteger(rank) || rank < 0 || rank > maxRank) {
      showToast(`Mod 等级必须在 0 到 ${maxRank} 之间`, 'error');
      return;
    }
    payload.rank = rank;
  }
  if (item.maxCharges !== null && item.maxCharges !== undefined) {
    payload.charges = Number(item.maxCharges) || 0;
  }
  if (Array.isArray(item.subtypes) && item.subtypes.length) {
    payload.subtype = item.subtypes[0];
  }
  if (item.maxAmberStars !== null && item.maxAmberStars !== undefined) payload.amberStars = 0;
  if (item.maxCyanStars !== null && item.maxCyanStars !== undefined) payload.cyanStars = 0;
  if (item.bulkTradable) payload.perTrade = 1;

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = '发布中…';
  }
  try {
    await window.api.wfmCreateOrder(payload, wfmToken, wfmOrderRequestOptions());
    showToast('订单已发布', 'success');
    closeWfmCreateModal();
    wfmMyLoaded = false;
    await loadWfmMy(true);
  } catch (err) {
    showToast(`发布失败：${wfmErrorText(err)}`, 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '发布订单';
    }
  }
}

function renderWfmMyNotice(text, isError = false) {
  const notice = document.getElementById('wfmMyNotice');
  if (!notice) return;
  if (!text) {
    notice.hidden = true;
    notice.textContent = '';
    notice.classList.remove('error');
    return;
  }
  notice.hidden = false;
  notice.textContent = text;
  notice.classList.toggle('error', isError);
}

function renderWfmMyHeader(wrap) {
  const head = createWfmTableRow('wm-table-head wm-my-row');
  head.appendChild(createWfmTableCell('状态'));
  head.appendChild(createWfmTableCell('类型'));
  head.appendChild(createWfmTableCell('物品'));
  head.appendChild(createWfmTableCell('价格'));
  head.appendChild(createWfmTableCell('数量'));
  head.appendChild(createWfmTableCell('更新时间'));
  head.appendChild(createWfmTableCell('操作'));
  wrap.appendChild(head);
}

const WFM_MY_AUCTION_TYPE_ZH = { riven: '紫卡', lich: '赤毒', sister: '信条' };

function wfmMyEntryTime(entry) {
  const raw = entry?.raw || {};
  const value = entry?.kind === 'auction'
    ? (raw.updated || raw.created)
    : (raw.updatedAt || raw.createdAt);
  return new Date(value).getTime() || 0;
}

function invalidateWfmAuctionCaches() {
  wfmRivenWeaponCache.clear();
  wfmRivenWeaponCacheAt.clear();
  wfmLichAuctionCache.clear();
}

function wfmAuctionTypeLabel(type) {
  return WFM_MY_AUCTION_TYPE_ZH[type] || '拍卖';
}

function wfmAuctionTitle(auction, type) {
  const item = auction?.item || {};
  if (type === 'riven') {
    const weaponName = wfmRivenWeaponMap.get(item.weapon_url_name)?.name || item.weapon_url_name || '未知武器';
    return `${weaponName} · ${item.name || '裂罅 Mod'}`;
  }
  return wfmLichWeaponName(type, item.weapon_url_name);
}

function wfmAuctionDesc(auction, type) {
  const item = auction?.item || {};
  if (type === 'riven') {
    const attrs = Array.isArray(item.attributes) ? item.attributes : [];
    const attrText = attrs.map((attr) => wfmFormatRivenAttribute(attr)).join(' / ');
    const parts = [`紫卡 · 循环 ${item.re_rolls ?? 0}`, `段位 ${item.mastery_level ?? '—'}`];
    if (attrText) parts.push(attrText);
    return parts.join(' · ');
  }
  const damage = Number(item.damage);
  const parts = [`${wfmLichKindLabel(type)} · ${wfmLichElementLabel(item.element)}${Number.isFinite(damage) ? ` ${damage}%` : ''}`];
  const ephemera = wfmLichEphemeraName(type, item);
  parts.push(ephemera ? `幻纹：${ephemera}` : '无幻纹');
  const quirk = wfmLichQuirkName(type, item.quirk);
  if (quirk !== '无') parts.push(`技能：${quirk}`);
  return parts.join(' · ');
}

function wfmAuctionNoteText(auction) {
  if (typeof auction?.note_raw === 'string') return auction.note_raw;
  return String(auction?.note || '').replace(/<[^>]+>/g, '');
}

function wfmAuctionUpdatePayload(auction, overrides = {}) {
  const startingRaw = Number(overrides.starting_price ?? auction?.starting_price ?? 0);
  const buyoutRaw = Number(overrides.buyout_price ?? auction?.buyout_price ?? startingRaw);
  const repRaw = Number(overrides.minimal_reputation ?? auction?.minimal_reputation ?? 0);
  return {
    starting_price: Number.isFinite(startingRaw) ? Math.max(0, Math.round(startingRaw)) : 0,
    buyout_price: Number.isFinite(buyoutRaw) ? Math.max(0, Math.round(buyoutRaw)) : 0,
    minimal_reputation: Number.isFinite(repRaw) ? Math.max(0, Math.round(repRaw)) : 0,
    visible: overrides.visible !== undefined ? Boolean(overrides.visible) : Boolean(auction?.visible),
    note: overrides.note !== undefined ? String(overrides.note ?? '') : wfmAuctionNoteText(auction),
  };
}

function openWfmAuctionEditModal(auction, type) {
  if (!wfmToken) {
    showToast('请先登录 Warframe Market 账号', 'error');
    return;
  }
  wfmAuctionEditTarget = auction;
  wfmAuctionEditType = type;
  wfmAuctionEditVisibleState = Boolean(auction.visible);
  const titleEl = document.getElementById('wfmAuctionEditTitle');
  const nameEl = document.getElementById('wfmAuctionEditName');
  const descEl = document.getElementById('wfmAuctionEditDesc');
  const startInput = document.getElementById('wfmAuctionEditStart');
  const buyoutInput = document.getElementById('wfmAuctionEditBuyout');
  const repInput = document.getElementById('wfmAuctionEditRep');
  const noteInput = document.getElementById('wfmAuctionEditNote');
  if (titleEl) titleEl.textContent = `编辑${wfmAuctionTypeLabel(type)}拍卖`;
  if (nameEl) nameEl.textContent = wfmAuctionTitle(auction, type);
  if (descEl) descEl.textContent = wfmAuctionDesc(auction, type);
  if (startInput) startInput.value = String(Number(auction.starting_price) || 0);
  if (buyoutInput) buyoutInput.value = String(Number(auction.buyout_price) || 0);
  if (repInput) repInput.value = String(Number(auction.minimal_reputation) || 0);
  if (noteInput) noteInput.value = wfmAuctionNoteText(auction);
  document.querySelectorAll('#wfmAuctionEditVisible .wm-seg-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.value === 'true') === wfmAuctionEditVisibleState);
  });
  document.getElementById('wfmAuctionEditModal')?.classList.add('open');
}

function closeWfmAuctionEditModal() {
  document.getElementById('wfmAuctionEditModal')?.classList.remove('open');
  wfmAuctionEditTarget = null;
}

async function submitWfmAuctionEdit() {
  const auction = wfmAuctionEditTarget;
  if (!auction) return;
  const startInput = document.getElementById('wfmAuctionEditStart');
  const buyoutInput = document.getElementById('wfmAuctionEditBuyout');
  const repInput = document.getElementById('wfmAuctionEditRep');
  const noteInput = document.getElementById('wfmAuctionEditNote');
  const submitBtn = document.getElementById('wfmAuctionEditSave');
  const starting = Number(startInput?.value);
  const buyout = Number(buyoutInput?.value);
  const rep = Number(repInput?.value || 0);
  if (!Number.isInteger(starting) || starting < 1 || starting > 900000) {
    showToast('起标价格必须是 1 到 900000 之间的整数', 'error');
    return;
  }
  if (!Number.isInteger(buyout) || buyout < starting || buyout > 900000) {
    showToast('一口价必须是不低于起标价的整数（最高 900000）', 'error');
    return;
  }
  if (!Number.isInteger(rep) || rep < 0 || rep > 100000) {
    showToast('最低声望要求必须是 0 到 100000 之间的整数', 'error');
    return;
  }
  const payload = wfmAuctionUpdatePayload(auction, {
    starting_price: starting,
    buyout_price: buyout,
    minimal_reputation: rep,
    visible: wfmAuctionEditVisibleState,
    note: String(noteInput?.value || ''),
  });
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = '保存中…';
  }
  try {
    const result = await window.api.wfmUpdateAuction(auction.id, payload, wfmToken, wfmOrderRequestOptions());
    const updated = result?.auction;
    if (updated) Object.assign(auction, updated);
    else Object.assign(auction, payload);
    if (updated?.updated) auction.updated = updated.updated;
    else auction.updated = new Date().toISOString();
    showToast('拍卖已更新', 'success');
    invalidateWfmAuctionCaches();
    closeWfmAuctionEditModal();
    renderWfmMy();
  } catch (err) {
    showToast(`更新拍卖失败：${wfmErrorText(err)}`, 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '保存修改';
    }
  }
}

async function toggleWfmAuctionVisible(auction, btn) {
  if (!wfmToken) {
    showToast('请先登录 Warframe Market 账号', 'error');
    return;
  }
  const nextVisible = !auction.visible;
  const payload = wfmAuctionUpdatePayload(auction, { visible: nextVisible });
  if (btn) btn.disabled = true;
  try {
    const result = await window.api.wfmUpdateAuction(auction.id, payload, wfmToken, wfmOrderRequestOptions());
    const updated = result?.auction;
    if (updated) Object.assign(auction, updated);
    auction.visible = updated ? Boolean(updated.visible) : nextVisible;
    if (updated?.updated) auction.updated = updated.updated;
    showToast(auction.visible ? '拍卖已设为可见' : '拍卖已隐藏', 'success');
    invalidateWfmAuctionCaches();
    renderWfmMy();
  } catch (err) {
    if (btn) btn.disabled = false;
    showToast(`更新拍卖失败：${wfmErrorText(err)}`, 'error');
  }
}

function openWfmAuctionCloseModal(auction, type) {
  if (!wfmToken) {
    showToast('请先登录 Warframe Market 账号', 'error');
    return;
  }
  wfmAuctionCloseTarget = auction;
  const titleEl = document.getElementById('wfmAuctionCloseTitle');
  const info = document.getElementById('wfmAuctionCloseInfo');
  if (titleEl) titleEl.textContent = `标记已售出 · ${wfmAuctionTypeLabel(type)}`;
  if (info) {
    const price = getWfmRivenPrice(auction);
    info.textContent = `${wfmAuctionTitle(auction, type)} · ${wfmFormatPlatinum(price)} 白金`;
  }
  document.getElementById('wfmAuctionCloseModal')?.classList.add('open');
}

function closeWfmAuctionCloseModal() {
  document.getElementById('wfmAuctionCloseModal')?.classList.remove('open');
  wfmAuctionCloseTarget = null;
}

async function submitWfmAuctionClose() {
  const auction = wfmAuctionCloseTarget;
  if (!auction) return;
  const submitBtn = document.getElementById('wfmAuctionCloseSubmit');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = '关闭中…';
  }
  try {
    await window.api.wfmCloseAuction(auction.id, wfmToken, wfmOrderRequestOptions());
    wfmMyAuctions = wfmMyAuctions.filter((entry) => entry.id !== auction.id);
    invalidateWfmAuctionCaches();
    showToast('拍卖已关闭并下架', 'success');
    closeWfmAuctionCloseModal();
    renderWfmMy();
  } catch (err) {
    showToast(`关闭拍卖失败：${wfmErrorText(err)}`, 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '确认关闭';
    }
  }
}

function createWfmMyAuctionRow(auction, type) {
  const item = auction.item || {};
  const row = createWfmTableRow('wm-my-row wm-my-auction-row');

  const isClosed = Boolean(auction.closed);
  const visible = document.createElement('span');
  visible.className = `wm-visible-badge ${!isClosed && auction.visible ? 'on' : 'off'}`;
  visible.textContent = isClosed ? '已关闭' : (auction.visible ? '显示中' : '已隐藏');
  row.appendChild(createWfmTableCell(visible));

  const badge = document.createElement('span');
  badge.className = `wm-type-badge ${type}`;
  badge.textContent = WFM_MY_AUCTION_TYPE_ZH[type] || '拍卖';
  row.appendChild(createWfmTableCell(badge));

  const itemCell = document.createElement('div');
  itemCell.className = 'wm-my-item';
  const itemTitle = document.createElement('b');
  const itemSub = document.createElement('span');
  if (type === 'riven') {
    const weaponName = wfmRivenWeaponMap.get(item.weapon_url_name)?.name || item.weapon_url_name || '未知武器';
    itemTitle.textContent = weaponName;
    itemTitle.title = weaponName;
    const attrs = Array.isArray(item.attributes) ? item.attributes : [];
    const attrText = attrs.map((attr) => wfmFormatRivenAttribute(attr)).join(' / ');
    const parts = [item.name || '裂罅 Mod', `循环 ${item.re_rolls ?? 0}`];
    if (attrText) parts.push(attrText);
    itemSub.textContent = parts.join(' · ');
  } else {
    const weaponName = wfmLichWeaponName(type, item.weapon_url_name);
    itemTitle.textContent = weaponName;
    itemTitle.title = weaponName;
    const damage = Number(item.damage);
    const parts = [`${wfmLichElementLabel(item.element)}${Number.isFinite(damage) ? ` ${damage}%` : ''}`];
    const ephemera = wfmLichEphemeraName(type, item);
    parts.push(ephemera ? `幻纹：${ephemera}` : '无幻纹');
    const quirk = wfmLichQuirkName(type, item.quirk);
    if (quirk !== '无') parts.push(`技能：${quirk}`);
    itemSub.textContent = parts.join(' · ');
  }
  itemSub.title = itemSub.textContent;
  itemCell.append(itemTitle, itemSub);
  row.appendChild(createWfmTableCell(itemCell, 'wm-item-cell'));

  const price = getWfmRivenPrice(auction);
  const priceCell = document.createElement('div');
  priceCell.className = 'wm-my-price';
  const priceValue = document.createElement('span');
  priceValue.className = 'wm-my-price-value';
  priceValue.textContent = `${wfmFormatPlatinum(price)} 白金`;
  const tradeTag = document.createElement('span');
  tradeTag.className = `riven-trade-tag ${auction.is_direct_sell ? 'direct' : 'auction'}`;
  tradeTag.textContent = auction.is_direct_sell ? '直售' : '拍卖';
  const startPrice = Number(auction.starting_price);
  if (!auction.is_direct_sell && Number.isFinite(startPrice) && startPrice !== price) {
    tradeTag.title = `起标 ${wfmFormatPlatinum(startPrice)} 白金`;
  }
  priceCell.append(priceValue, tradeTag);
  row.appendChild(createWfmTableCell(priceCell, 'wm-price-cell'));

  row.appendChild(createWfmTableCell('—'));
  row.appendChild(createWfmTableCell(wfmFormatTime(auction.updated || auction.created), 'wm-time-cell'));

  const actions = document.createElement('div');
  actions.className = 'wm-row-actions';
  const viewBtn = document.createElement('button');
  viewBtn.type = 'button';
  viewBtn.className = 'wm-mini-btn';
  viewBtn.textContent = '查看';
  viewBtn.title = type === 'riven' ? '查看紫卡详情' : '打开官网拍卖页';
  viewBtn.addEventListener('click', async () => {
    if (type === 'riven') {
      if (!wfmRivenLoaded) await loadWfmRiven(false);
      openWfmRivenDetail(auction);
    } else {
      window.api?.openExternal?.(`https://warframe.market/zh-hans/auction/${encodeURIComponent(auction.id)}`);
    }
  });
  actions.appendChild(viewBtn);
  if (!isClosed) {
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'wm-mini-btn';
    editBtn.textContent = '编辑';
    editBtn.addEventListener('click', () => openWfmAuctionEditModal(auction, type));
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = `wm-mini-btn${auction.visible ? ' active' : ''}`;
    toggleBtn.textContent = '可见状态';
    toggleBtn.title = auction.visible ? '当前显示中，点击隐藏' : '当前已隐藏，点击显示';
    toggleBtn.addEventListener('click', () => toggleWfmAuctionVisible(auction, toggleBtn));
    const soldBtn = document.createElement('button');
    soldBtn.type = 'button';
    soldBtn.className = 'wm-mini-btn sold';
    soldBtn.textContent = '已售出';
    soldBtn.title = '标记已售出并关闭拍卖';
    soldBtn.addEventListener('click', () => openWfmAuctionCloseModal(auction, type));
    actions.append(editBtn, toggleBtn, soldBtn);
  }
  row.appendChild(createWfmTableCell(actions));
  return row;
}

function renderWfmMy() {
  const wrap = document.getElementById('wfmMyList');
  if (!wrap) return;
  const countEl = document.getElementById('wfmMyCount');
  wrap.textContent = '';
  if (!wfmToken) {
    renderWfmMyNotice('');
    if (countEl) countEl.textContent = '';
    wrap.appendChild(wfmEmptyBlock('请先在“账户设置”填写访问令牌'));
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.className = 'btn-sm';
    jump.textContent = '前往账户设置';
    jump.dataset.wmJump = 'account';
    wrap.lastChild.appendChild(jump);
    return;
  }
  if (wfmMyLoading && !wfmMyRaw.length) {
    renderWfmMyNotice('');
    wrap.appendChild(wfmEmptyBlock('加载中…', '正在获取我的订单'));
    if (countEl) countEl.textContent = '';
    return;
  }
  if (wfmMyError && !wfmMyLoaded) {
    renderWfmMyNotice(wfmMyError, true);
    wrap.appendChild(wfmEmptyBlock('我的订单加载失败', wfmMyError));
    if (countEl) countEl.textContent = '';
    return;
  }
  if (!wfmMyLoaded) {
    renderWfmMyNotice('');
    wrap.appendChild(wfmEmptyBlock('加载中…', '正在获取我的订单'));
    if (countEl) countEl.textContent = '';
    return;
  }
  wfmMyAuctionError
    ? renderWfmMyNotice(`拍卖订单读取失败：${wfmMyAuctionError}`, true)
    : renderWfmMyNotice('');

  const combined = [
    ...wfmMyRaw.map((order) => ({ kind: 'order', raw: order, type: order.type })),
    ...wfmMyAuctions.map((auction) => {
      const rawType = auction?.item?.type === 'sister' || auction?.item?.type === 'lich'
        ? auction.item.type
        : 'riven';
      return { kind: 'auction', raw: auction, type: rawType };
    }),
  ].sort((a, b) => wfmMyEntryTime(b) - wfmMyEntryTime(a));
  const list = combined.filter((entry) => {
    if (wfmMyFilter === 'all') return true;
    if (wfmMyFilter === 'item') return entry.kind === 'order';
    if (wfmMyFilter === 'sell' || wfmMyFilter === 'buy') {
      return entry.kind === 'order' && entry.raw.type === wfmMyFilter;
    }
    return entry.kind === 'auction' && entry.type === wfmMyFilter;
  });
  if (countEl) countEl.textContent = `${list.length} 条`;
  if (!list.length) {
    wrap.appendChild(wfmEmptyBlock(wfmMyRaw.length || wfmMyAuctions.length ? '该筛选下暂无订单' : '暂无订单或拍卖'));
    return;
  }

  renderWfmMyHeader(wrap);
  list.forEach((entry) => {
    if (entry.kind === 'auction') {
      wrap.appendChild(createWfmMyAuctionRow(entry.raw, entry.type));
      return;
    }
    const order = entry.raw;
    const item = wfmFindItemByOrder(order);
    const row = createWfmTableRow('wm-my-row');

    const visible = document.createElement('span');
    visible.className = `wm-visible-badge ${order.visible ? 'on' : 'off'}`;
    visible.textContent = order.visible ? '显示中' : '已隐藏';
    row.appendChild(createWfmTableCell(visible));

    row.appendChild(createWfmTableCell(createWfmTypeBadge(order.type)));
    row.appendChild(createWfmTableCell(createWfmItemLinkCell(item, order.itemId, order), 'wm-item-cell'));
    row.appendChild(createWfmTableCell(`${wfmFormatPlatinum(order.platinum)} 白金`, 'wm-price-cell'));
    row.appendChild(createWfmTableCell(`×${order.quantity ?? 1}`));
    row.appendChild(createWfmTableCell(wfmFormatTime(order.updatedAt || order.createdAt), 'wm-time-cell'));

    const actions = document.createElement('div');
    actions.className = 'wm-row-actions';
    const soldBtn = document.createElement('button');
    soldBtn.type = 'button';
    soldBtn.className = 'wm-mini-btn sold';
    soldBtn.textContent = order.type === 'buy' ? '已购入' : '已售出';
    soldBtn.addEventListener('click', () => openWfmCloseModal(order));
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'wm-mini-btn';
    editBtn.textContent = '编辑';
    editBtn.addEventListener('click', () => openWfmEditModal(order));
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = `wm-mini-btn${order.visible ? ' active' : ''}`;
    toggleBtn.textContent = '可见状态';
    toggleBtn.title = order.visible ? '当前显示中，点击隐藏' : '当前已隐藏，点击显示';
    toggleBtn.addEventListener('click', async () => {
      toggleBtn.disabled = true;
      try {
        await window.api.wfmUpdateOrder(order.id, { visible: !order.visible }, wfmToken, wfmOrderRequestOptions());
        order.visible = !order.visible;
        showToast(order.visible ? '订单已设为可见' : '订单已隐藏', 'success');
        renderWfmMy();
      } catch (err) {
        toggleBtn.disabled = false;
        showToast(`更新订单失败：${wfmErrorText(err)}`, 'error');
      }
    });
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'wm-mini-btn danger';
    deleteBtn.textContent = '删除';
    deleteBtn.addEventListener('click', async () => {
      if (!window.confirm('确定要删除该订单吗？')) return;
      deleteBtn.disabled = true;
      try {
        await window.api.wfmDeleteOrder(order.id, wfmToken, wfmOrderRequestOptions());
        wfmMyRaw = wfmMyRaw.filter((entry) => entry.id !== order.id);
        showToast('订单已删除', 'success');
        renderWfmMy();
      } catch (err) {
        deleteBtn.disabled = false;
        showToast(`删除订单失败：${wfmErrorText(err)}`, 'error');
      }
    });
    actions.appendChild(soldBtn);
    actions.appendChild(editBtn);
    actions.appendChild(toggleBtn);
    actions.appendChild(deleteBtn);
    row.appendChild(createWfmTableCell(actions));
    wrap.appendChild(row);
  });
}

async function loadWfmMy(force = false) {
  if (!wfmToken) {
    wfmMyLoaded = false;
    wfmMyRaw = [];
    wfmMyAuctions = [];
    wfmMyAuctionError = '';
    renderWfmMy();
    return;
  }
  if (wfmMyLoading) return;
  if (wfmMyLoaded && !force) {
    renderWfmMy();
    return;
  }
  wfmMyLoading = true;
  wfmMyError = '';
  wfmMyAuctionError = '';
  renderWfmMy();
  try {
    const [orders, auctions] = await Promise.all([
      window.api.wfmMyOrders(wfmToken, wfmOrderRequestOptions()),
      window.api.wfmMyAuctions(wfmToken, wfmOrderRequestOptions()).catch((err) => {
        wfmMyAuctionError = wfmErrorText(err);
        return [];
      }),
      loadWfmItems(false),
    ]);
    wfmMyRaw = Array.isArray(orders) ? orders : [];
    wfmMyAuctions = Array.isArray(auctions) ? auctions : [];
    const kinds = new Set(wfmMyAuctions.map((auction) => auction?.item?.type));
    if (kinds.has('riven')) await loadWfmRiven(false);
    if (kinds.has('lich')) await ensureWfmLichMarket('lich');
    if (kinds.has('sister')) await ensureWfmLichMarket('sister');
    wfmMyLoaded = true;
  } catch (err) {
    wfmMyError = wfmErrorText(err);
    showToast(`加载我的订单失败：${wfmMyError}`, 'error');
  } finally {
    wfmMyLoading = false;
    renderWfmMy();
  }
}

function renderWfmPresence() {
  const stateEl = document.getElementById('wfmPresenceState');
  const currentEl = document.getElementById('wfmPresenceCurrent');
  const buttons = [...document.querySelectorAll('.wm-presence-btn')];
  const statusLabels = { online: '在线', ingame: '游戏中', invisible: '隐身', offline: '离线' };

  if (stateEl) {
    if (!wfmToken) stateEl.textContent = '未登录';
    else if (wfmPresenceState === 'connecting') stateEl.textContent = '连接中…';
    else if (wfmPresenceState === 'authenticating') stateEl.textContent = '验证中…';
    else if (wfmPresenceState === 'ready') stateEl.textContent = '已连接';
    else if (wfmPresenceState === 'auth-error') stateEl.textContent = '令牌无效';
    else stateEl.textContent = wfmPresenceAuthError ? '连接失败' : '未连接';
  }

  buttons.forEach((btn) => {
    const status = btn.dataset.wfmStatus;
    btn.disabled = !wfmToken || wfmPresenceState === 'auth-error';
    btn.classList.toggle('active', Boolean(wfmPresenceStatus && wfmPresenceStatus === status));
  });

  if (currentEl) {
    if (!wfmToken) {
      currentEl.textContent = '登录后可设置在线状态';
    } else if (wfmPresenceState === 'auth-error') {
      currentEl.textContent = '访问令牌无效，请重新登录';
    } else if (wfmPresencePendingStatus && wfmPresenceState !== 'ready') {
      currentEl.textContent = `准备切换为 ${statusLabels[wfmPresencePendingStatus] || wfmPresencePendingStatus}…`;
    } else if (wfmPresenceStatus) {
      const activityText = wfmPresenceActivity?.details ? `（${wfmPresenceActivity.details}）` : '';
      currentEl.textContent = '';
      const label = document.createElement('span');
      label.textContent = '当前状态：';
      const value = document.createElement('b');
      value.textContent = `${statusLabels[wfmPresenceStatus] || wfmPresenceStatus}${activityText}`;
      currentEl.appendChild(label);
      currentEl.appendChild(value);
    } else {
      currentEl.textContent = wfmPresenceState === 'ready' ? '等待服务器返回当前状态…' : '尚未连接';
    }
  }
}

function scheduleWfmPresenceReconnect() {
  if (wfmPresenceReconnectTimer) clearTimeout(wfmPresenceReconnectTimer);
  wfmPresenceReconnectTimer = setTimeout(() => {
    wfmPresenceReconnectTimer = null;
    if (wfmToken && wfmPresenceState === 'disconnected' && !wfmPresenceAuthError) {
      ensureWfmPresence();
    }
  }, 3000);
}

function closeWfmPresence() {
  if (wfmPresenceReconnectTimer) clearTimeout(wfmPresenceReconnectTimer);
  wfmPresenceReconnectTimer = null;
  wfmPresenceState = 'disconnected';
  wfmPresenceStatus = '';
  wfmPresenceActivity = null;
  wfmPresencePendingStatus = '';
  wfmPresenceAuthError = false;
  window.api?.wfmPresenceClose?.();
  renderWfmPresence();
}

function handleWfmPresenceMessage(message) {
  const route = message?.route || '';
  if (route === '@wfm|cmd/auth/signIn:ok') {
    wfmPresenceState = 'ready';
    wfmPresenceAuthError = false;
    if (wfmPresencePendingStatus) {
      const status = wfmPresencePendingStatus;
      wfmPresencePendingStatus = '';
      sendWfmPresenceStatus(status);
    } else {
      renderWfmPresence();
    }
    return;
  }
  if (route === '@wfm|cmd/auth/signIn:error') {
    wfmPresenceState = 'auth-error';
    wfmPresenceAuthError = true;
    wfmPresencePendingStatus = '';
    renderWfmPresence();
    return;
  }
  if (route === '@wfm|event/status/set' || route === '@wfm|cmd/status/set:ok') {
    const payload = message.payload || {};
    if (payload.status) wfmPresenceStatus = payload.status;
    wfmPresenceActivity = payload.activity || null;
    wfmPresencePendingStatus = '';
    if (route === '@wfm|cmd/status/set:ok') {
      showToast(`状态已更新为：${({ online: '在线', ingame: '游戏中', invisible: '隐身' }[wfmPresenceStatus] || wfmPresenceStatus)}`, 'success');
    }
    renderWfmPresence();
    return;
  }
  if (route === '@wfm|cmd/status/set:error') {
    wfmPresencePendingStatus = '';
    const reason = typeof message.payload === 'string' ? message.payload : '设置失败';
    showToast(`设置状态失败：${reason}`, 'error');
    renderWfmPresence();
  }
}

function handleWfmPresenceEvent(event) {
  if (!event || typeof event !== 'object') return;
  if (event.type === 'open') {
    wfmPresenceState = 'authenticating';
    wfmPresenceAuthError = false;
    renderWfmPresence();
    return;
  }
  if (event.type === 'message') {
    handleWfmPresenceMessage(event.message);
    return;
  }
  if (event.type === 'close') {
    const wasAuthError = wfmPresenceState === 'auth-error';
    wfmPresenceState = 'disconnected';
    renderWfmPresence();
    if (wfmToken && !wasAuthError && !wfmPresenceAuthError) scheduleWfmPresenceReconnect();
  }
}

function ensureWfmPresence() {
  if (!wfmToken) {
    renderWfmPresence();
    return;
  }
  if (wfmPresenceState === 'connecting' || wfmPresenceState === 'authenticating' || wfmPresenceState === 'ready') {
    renderWfmPresence();
    return;
  }
  if (wfmPresenceReconnectTimer) clearTimeout(wfmPresenceReconnectTimer);
  wfmPresenceReconnectTimer = null;
  wfmPresenceState = 'connecting';
  wfmPresenceAuthError = false;
  renderWfmPresence();

  Promise.resolve(window.api?.wfmPresenceOpen?.(wfmToken))
    .then((result) => {
      if (result?.ok) return;
      wfmPresenceState = 'disconnected';
      wfmPresenceAuthError = true;
      renderWfmPresence();
    })
    .catch(() => {
      wfmPresenceState = 'disconnected';
      wfmPresenceAuthError = true;
      renderWfmPresence();
    });
}

function sendWfmPresenceStatus(status) {
  if (!wfmToken) return;
  if (wfmPresenceAuthError) closeWfmPresence();
  if (wfmPresenceState !== 'ready') {
    wfmPresencePendingStatus = status;
    ensureWfmPresence();
    renderWfmPresence();
    return;
  }
  wfmPresencePendingStatus = '';
  Promise.resolve(window.api?.wfmPresenceSend?.({
    route: '@wfm|cmd/status/set',
    id: `status-${++wfmPresenceSeq}`,
    payload: { status },
  })).then((sent) => {
    if (sent === false) {
      wfmPresencePendingStatus = status;
      wfmPresenceState = 'disconnected';
      scheduleWfmPresenceReconnect();
      renderWfmPresence();
    }
  }).catch(() => {
    wfmPresencePendingStatus = status;
    wfmPresenceState = 'disconnected';
    scheduleWfmPresenceReconnect();
    renderWfmPresence();
  });
}

function renderWfmProfileEmpty(text) {
  const container = document.getElementById('wfmProfile');
  if (!container) return;
  container.textContent = '';
  container.appendChild(wfmEmptyBlock(text));
}

function renderWfmProfile(me) {
  const container = document.getElementById('wfmProfile');
  if (!container) return;
  container.textContent = '';

  const avatar = document.createElement('div');
  avatar.className = 'wm-profile-avatar';
  if (me.avatar) avatar.appendChild(createWfmImg(me.avatar, me.ingameName || me.slug));
  else avatar.textContent = (me.ingameName || me.slug || '?').slice(0, 1).toUpperCase();
  container.appendChild(avatar);

  const meta = document.createElement('div');
  meta.className = 'wm-profile-meta';
  const nameRow = document.createElement('div');
  nameRow.className = 'wm-profile-name';
  const name = document.createElement('b');
  name.textContent = me.ingameName || me.slug || '未知玩家';
  nameRow.appendChild(name);
  const slug = document.createElement('span');
  slug.className = 'wm-slug';
  slug.textContent = me.slug ? `@${me.slug}` : '';
  nameRow.appendChild(slug);
  if (me.status) nameRow.appendChild(createWfmStatusBadge(me.status));
  const openProfile = document.createElement('button');
  openProfile.type = 'button';
  openProfile.className = 'btn-sm';
  openProfile.textContent = '打开个人主页';
  openProfile.addEventListener('click', () => {
    if (me.slug) window.api?.openExternal?.(`https://warframe.market/zh-hans/profile/${encodeURIComponent(me.slug)}`);
  });
  nameRow.appendChild(openProfile);
  meta.appendChild(nameRow);

  const grid = document.createElement('div');
  grid.className = 'wm-profile-grid';
  const entries = [
    ['声望', me.reputation ?? '—'],
    ['精通段位', me.masteryRank ?? '—'],
    ['平台', String(me.platform || '—').toUpperCase()],
    ['跨平台', me.crossplay ? '是' : '否'],
    ['订阅等级', me.tier || '—'],
    ['账户角色', me.role || '—'],
  ];
  entries.forEach(([label, value]) => {
    const box = document.createElement('div');
    box.className = 'wm-profile-item';
    const span = document.createElement('span');
    span.textContent = label;
    const b = document.createElement('b');
    b.textContent = String(value);
    box.appendChild(span);
    box.appendChild(b);
    grid.appendChild(box);
  });
  meta.appendChild(grid);
  container.appendChild(meta);
}

async function refreshWfmProfile() {
  if (!wfmToken) {
    renderWfmProfileEmpty('填写令牌后保存即可查看资料');
    return;
  }
  renderWfmProfileEmpty('正在验证令牌…');
  try {
    const me = await window.api.wfmMe(wfmToken);
    wfmMeProfile = me;
    renderWfmProfile(me);
  } catch (err) {
    wfmMeProfile = null;
    renderWfmProfileEmpty(`无法获取个人资料：${wfmErrorText(err)}`);
  }
}

function loadWfmAccount() {
  const tokenInput = document.getElementById('wfmTokenInput');
  const platformSelect = document.getElementById('wfmPlatformSelect');
  const crossplayCheck = document.getElementById('wfmCrossplayCheck');
  if (tokenInput) tokenInput.value = wfmToken;
  if (platformSelect) platformSelect.value = wfmCurrentPlatform;
  if (crossplayCheck) {
    crossplayCheck.checked = wfmCrossplay && wfmCurrentPlatform !== 'switch';
    crossplayCheck.disabled = wfmCurrentPlatform === 'switch';
  }
  if (!wfmToken) {
    renderWfmProfileEmpty('填写令牌后保存即可查看资料');
    renderWfmPresence();
    return;
  }
  ensureWfmPresence();
  if (wfmMeProfile) renderWfmProfile(wfmMeProfile);
  else refreshWfmProfile();
}

function openWmPage(page) {
  const valid = ['market', 'riven', 'lich', 'recent', 'my', 'account'];
  const target = valid.includes(page) ? page : 'market';
  wmCurrentPage = target;
  document.querySelectorAll('#view-wm .wm-page').forEach((section) => {
    section.classList.toggle('active', section.dataset.wmPage === target);
  });
  document.querySelectorAll('.subgroup[data-sub="wm"] .sub-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.wmPage === target);
  });
  if (target === 'market') {
    if (!wfmItemsLoaded) loadWfmItems(false);
    else renderWfmItems();
  }
  if (target === 'riven') loadWfmRiven(false);
  if (target === 'lich') loadWfmLich(false);
  if (target === 'recent') loadWfmRecent(false);
  if (target === 'my') loadWfmMy(false);
  if (target === 'account') loadWfmAccount();
}

document.getElementById('wfmItemSearch')?.addEventListener('input', (e) => {
  wfmSearch = e.target.value;
  wfmShownItems = 80;
  clearTimeout(wfmSearchTimer);
  wfmSearchTimer = setTimeout(renderWfmItems, 120);
});
document.getElementById('wfmCategory')?.addEventListener('change', (e) => {
  wfmCategory = e.target.value || 'all';
  wfmShownItems = 80;
  renderWfmItems();
});
document.getElementById('wfmItemMore')?.addEventListener('click', () => {
  wfmShownItems += 80;
  renderWfmItems();
});
document.getElementById('wfmItemsRefresh')?.addEventListener('click', () => loadWfmItems(true));
document.getElementById('wfmOrderRefresh')?.addEventListener('click', () => {
  if (!wfmSelectedSlug || wfmOrderLoading) return;
  loadWfmOrders(wfmSelectedSlug);
});
document.getElementById('wfmRecentType')?.addEventListener('change', (e) => {
  wfmRecentFilter = e.target.value || 'all';
  wfmRecentShown = 60;
  renderWfmRecent();
});
document.getElementById('wfmRecentMore')?.addEventListener('click', () => {
  wfmRecentShown += 60;
  renderWfmRecent();
});
document.getElementById('wfmRecentRefresh')?.addEventListener('click', () => loadWfmRecent(true));
document.getElementById('wfmMyType')?.addEventListener('change', (e) => {
  wfmMyFilter = e.target.value || 'all';
  renderWfmMy();
});
document.getElementById('wfmMyRefresh')?.addEventListener('click', () => loadWfmMy(true));
document.getElementById('wfmRivenSearch')?.addEventListener('input', (event) => {
  wfmRivenFilter.query = event.target.value || '';
  clearTimeout(wfmRivenWeaponSearchTimer);
  wfmRivenWeaponSearchTimer = setTimeout(() => renderWfmRivenWeaponSuggestions(), 200);
});
document.getElementById('wfmRivenSearch')?.addEventListener('focus', () => {
  renderWfmRivenWeaponSuggestions();
});
document.getElementById('wfmRivenSearch')?.addEventListener('blur', () => {
  setTimeout(hideWfmRivenSuggestions, 150);
});
document.getElementById('wfmRivenSearchClear')?.addEventListener('click', () => {
  const input = document.getElementById('wfmRivenSearch');
  if (input) input.value = '';
  wfmRivenFilter.query = '';
  hideWfmRivenSuggestions();
});
document.getElementById('wfmRivenSuggest')?.addEventListener('mousedown', (event) => event.preventDefault());
document.getElementById('wfmRivenType')?.addEventListener('change', (event) => {
  wfmRivenFilter.type = event.target.value;
  renderWfmRivenWeaponSuggestions();
});
document.querySelectorAll('#wfmRivenStatus .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    wfmRivenFilter.status = btn.dataset.value || 'all';
    document.querySelectorAll('#wfmRivenStatus .wm-seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.value === btn.dataset.value);
    });
    wfmRivenShown = 60;
    renderWfmRivenOrderPanel(wfmRivenSelectedSlug);
  });
});
document.querySelectorAll('#wfmRivenTrade .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    wfmRivenFilter.trade = btn.dataset.value || 'all';
    document.querySelectorAll('#wfmRivenTrade .wm-seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.value === btn.dataset.value);
    });
    wfmRivenShown = 60;
    renderWfmRivenOrderPanel(wfmRivenSelectedSlug);
  });
});
// 词条筛选器事件
document.getElementById('wfmRivenPosBox')?.addEventListener('click', (event) => {
  event.stopPropagation();
  openWfmRivenPopover('pos');
});
document.getElementById('wfmRivenNegBox')?.addEventListener('click', (event) => {
  event.stopPropagation();
  openWfmRivenPopover('neg');
});
document.getElementById('wfmRivenPosSearch')?.addEventListener('input', (event) => {
  wfmRivenPosQuery = event.target.value || '';
  renderWfmRivenPosList();
});
document.getElementById('wfmRivenPosMenu')?.addEventListener('click', (event) => event.stopPropagation());
document.getElementById('wfmRivenNegMenu')?.addEventListener('click', (event) => event.stopPropagation());
document.addEventListener('click', (event) => {
  if (!event.target.closest('.riven-pop-wrap') && !event.target.closest('.riven-popover')) closeWfmRivenPopovers();
});
window.addEventListener('resize', closeWfmRivenPopovers);
document.querySelector('.riven-filter-body')?.addEventListener('scroll', closeWfmRivenPopovers, true);
document.getElementById('wfmRivenPolarity')?.addEventListener('change', (event) => {
  wfmRivenFilter.polarity = event.target.value;
  renderWfmRivenOrderPanel(wfmRivenSelectedSlug);
});
['wfmRivenMinPrice', 'wfmRivenMaxPrice'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', (event) => {
    const key = id === 'wfmRivenMinPrice' ? 'minPrice' : 'maxPrice';
    wfmRivenFilter[key] = event.target.value || '';
    clearTimeout(wfmRivenWeaponSearchTimer);
    wfmRivenWeaponSearchTimer = setTimeout(() => renderWfmRivenOrderPanel(wfmRivenSelectedSlug), 200);
  });
});
document.getElementById('wfmRivenReset')?.addEventListener('click', resetWfmRivenFilter);
document.getElementById('wfmRivenSort')?.addEventListener('change', (event) => {
  wfmRivenFilter.sort = event.target.value || 'price_desc';
  wfmRivenShown = 60;
  renderWfmRivenOrderPanel(wfmRivenSelectedSlug);
});
document.querySelectorAll('#wfmRivenNegMode .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    wfmRivenFilter.negMode = btn.dataset.value || 'all';
    document.querySelectorAll('#wfmRivenNegMode .wm-seg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    wfmRivenShown = 60;
    renderWfmRivenOrderPanel(wfmRivenSelectedSlug);
  });
});
['wfmRivenMinRerolls', 'wfmRivenMaxRerolls'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', (event) => {
    const key = id === 'wfmRivenMinRerolls' ? 'minRerolls' : 'maxRerolls';
    wfmRivenFilter[key] = event.target.value || '';
    clearTimeout(wfmRivenWeaponSearchTimer);
    wfmRivenWeaponSearchTimer = setTimeout(() => renderWfmRivenOrderPanel(wfmRivenSelectedSlug), 200);
  });
});
document.getElementById('wfmRivenDetailClose')?.addEventListener('click', closeWfmRivenDetail);
document.getElementById('wfmRivenDetailModal')?.addEventListener('click', (event) => {
  if (event.target.id === 'wfmRivenDetailModal') closeWfmRivenDetail();
});
// 拍卖编辑 / 关闭弹窗事件
document.getElementById('wfmAuctionEditX')?.addEventListener('click', closeWfmAuctionEditModal);
document.getElementById('wfmAuctionEditCancel')?.addEventListener('click', closeWfmAuctionEditModal);
document.getElementById('wfmAuctionEditSave')?.addEventListener('click', submitWfmAuctionEdit);
document.getElementById('wfmAuctionEditModal')?.addEventListener('click', (event) => {
  if (event.target.id === 'wfmAuctionEditModal') closeWfmAuctionEditModal();
});
document.querySelectorAll('#wfmAuctionEditVisible .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    wfmAuctionEditVisibleState = btn.dataset.value === 'true';
    document.querySelectorAll('#wfmAuctionEditVisible .wm-seg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
  });
});
document.getElementById('wfmAuctionCloseX')?.addEventListener('click', closeWfmAuctionCloseModal);
document.getElementById('wfmAuctionCloseCancel')?.addEventListener('click', closeWfmAuctionCloseModal);
document.getElementById('wfmAuctionCloseSubmit')?.addEventListener('click', submitWfmAuctionClose);
document.getElementById('wfmAuctionCloseModal')?.addEventListener('click', (event) => {
  if (event.target.id === 'wfmAuctionCloseModal') closeWfmAuctionCloseModal();
});
// 赤毒 / 姐妹市场事件
document.querySelectorAll('#wfmLichKind .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => setWfmLichKind(btn.dataset.value));
});
document.getElementById('wfmLichSearch')?.addEventListener('input', (event) => {
  wfmLichFilter.query = event.target.value || '';
  renderWfmLichWeaponList();
});
document.getElementById('wfmLichElement')?.addEventListener('change', (event) => {
  wfmLichFilter.element = event.target.value || 'all';
  wfmLichShown = 60;
  renderWfmLichOrderPanel();
});
document.getElementById('wfmLichEphemera')?.addEventListener('change', (event) => {
  wfmLichFilter.ephemera = event.target.value || 'all';
  wfmLichShown = 60;
  renderWfmLichOrderPanel();
});
document.getElementById('wfmLichQuirk')?.addEventListener('change', (event) => {
  wfmLichFilter.quirk = event.target.value || 'all';
  wfmLichShown = 60;
  renderWfmLichOrderPanel();
});
document.getElementById('wfmLichSort')?.addEventListener('change', (event) => {
  wfmLichFilter.sort = event.target.value || 'price_asc';
  wfmLichShown = 60;
  renderWfmLichOrderPanel();
});
document.querySelectorAll('#wfmLichStatus .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    wfmLichFilter.status = btn.dataset.value || 'all';
    document.querySelectorAll('#wfmLichStatus .wm-seg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    wfmLichShown = 60;
    renderWfmLichOrderPanel();
  });
});
['wfmLichMinPrice', 'wfmLichMaxPrice'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', (event) => {
    const key = id === 'wfmLichMinPrice' ? 'minPrice' : 'maxPrice';
    wfmLichFilter[key] = event.target.value || '';
    clearTimeout(wfmLichPriceTimer);
    wfmLichPriceTimer = setTimeout(() => {
      wfmLichShown = 60;
      renderWfmLichOrderPanel();
    }, 200);
  });
});
document.getElementById('wfmLichReset')?.addEventListener('click', resetWfmLichFilter);
document.getElementById('wfmLichOpenWeb')?.addEventListener('click', () => {
  const slug = wfmLichSelectedSlug;
  if (!slug) return;
  window.api?.openExternal?.(`https://warframe.market/zh-hans/auctions/search?type=${wfmLichKind}&weapon_url_name=${encodeURIComponent(slug)}`);
});
document.getElementById('wfmLichRefreshWeapon')?.addEventListener('click', async () => {
  const kind = wfmLichKind;
  const slug = wfmLichSelectedSlug;
  if (!slug) return;
  wfmLichAuctionCache.delete(`${kind}:${slug}`);
  const list = await fetchWfmLichAuctions(kind, slug, true);
  if (kind !== wfmLichKind || slug !== wfmLichSelectedSlug) return;
  wfmLichAuctions = list.slice();
  renderWfmLichOrderPanel();
});

let wfmAuctionEmbedAutoCreate = true;

function wfmAuctionEmbedAutoClick() {
  if (!wfmAuctionEmbedAutoCreate) return;
  const webview = document.getElementById('wfmAuctionWebview');
  if (!webview || typeof webview.executeJavaScript !== 'function') return;
  const script = `(function () {
    if (window.__wfmAutoClickStarted) return;
    window.__wfmAutoClickStarted = true;
    var tryClick = function () {
      var btn = document.querySelector('.auction-create__button-circle');
      if (!btn) return false;
      btn.click();
      return true;
    };
    if (tryClick()) return;
    var timer = setInterval(function () {
      if (tryClick()) clearInterval(timer);
    }, 400);
    setTimeout(function () { clearInterval(timer); }, 60000);
  })();`;
  webview.executeJavaScript(script, true).catch(() => {});
}

function openWfmAuctionEmbed(autoCreate = true) {
  const overlay = document.getElementById('wfmAuctionEmbed');
  const webview = document.getElementById('wfmAuctionWebview');
  if (!overlay || !webview) return;
  wfmAuctionEmbedAutoCreate = autoCreate !== false;
  const titleEl = document.getElementById('wfmAuctionEmbedTitle');
  const hintEl = document.getElementById('wfmAuctionEmbedHint');
  if (titleEl) titleEl.textContent = wfmAuctionEmbedAutoCreate ? '紫卡订单上传' : '我的紫卡';
  if (hintEl) {
    hintEl.textContent = wfmAuctionEmbedAutoCreate
      ? '未登录时请先在页面内登录，登录后会自动打开发布订单窗口'
      : '在页面内登录后即可查看并管理已发布的紫卡拍卖';
  }
  overlay.hidden = false;
  if (!webview.getAttribute('src')) {
    webview.setAttribute('src', 'https://warframe.market/zh-hans/auctions');
  } else if (typeof webview.reload === 'function') {
    webview.reload();
  }
}

document.getElementById('wfmRivenUploadOrder')?.addEventListener('click', async () => {
  await window.api?.wfmPrepareAuctionSession?.(wfmToken || '');
  openWfmAuctionEmbed(true);
});
document.getElementById('wfmRivenManage')?.addEventListener('click', async () => {
  await window.api?.wfmPrepareAuctionSession?.(wfmToken || '');
  openWfmAuctionEmbed(false);
});
document.getElementById('wfmAuctionEmbedClose')?.addEventListener('click', () => {
  const overlay = document.getElementById('wfmAuctionEmbed');
  if (overlay) overlay.hidden = true;
});
document.getElementById('wfmAuctionEmbedReload')?.addEventListener('click', () => {
  const webview = document.getElementById('wfmAuctionWebview');
  if (webview && typeof webview.reload === 'function') webview.reload();
});
{
  const webview = document.getElementById('wfmAuctionWebview');
  if (webview) {
    webview.addEventListener('dom-ready', wfmAuctionEmbedAutoClick);
    webview.addEventListener('did-finish-load', wfmAuctionEmbedAutoClick);
    webview.addEventListener('did-navigate-in-page', wfmAuctionEmbedAutoClick);
  }
}
document.getElementById('wfmRivenOpenWeb2')?.addEventListener('click', () => {
  const slug = wfmRivenSelectedSlug;
  if (slug) window.api?.openExternal?.(`https://warframe.market/zh-hans/auctions/search?type=riven&weapon_url_name=${encodeURIComponent(slug)}`);
});
document.getElementById('wfmRivenRefreshWeapon')?.addEventListener('click', async () => {
  const slug = wfmRivenSelectedSlug;
  if (!slug) return;
  wfmRivenWeaponCache.delete(slug);
  wfmRivenWeaponCacheAt.delete(slug);
  const list = await fetchWfmRivenAuctions(slug);
  wfmRivenAuctions = list.slice();
  wfmIndexRiven();
  if (wfmRivenSelectedSlug === slug) renderWfmRivenOrderPanel(slug);
});
document.getElementById('wfmMyCreate')?.addEventListener('click', () => openWfmCreateModal());
document.getElementById('wfmCreateClose')?.addEventListener('click', closeWfmCreateModal);
document.getElementById('wfmCreateCancel')?.addEventListener('click', closeWfmCreateModal);
document.getElementById('wfmCreateSubmit')?.addEventListener('click', submitWfmCreateOrder);
document.getElementById('wfmCloseX')?.addEventListener('click', closeWfmCloseModal);
document.getElementById('wfmCloseCancel')?.addEventListener('click', closeWfmCloseModal);
document.getElementById('wfmCloseSubmit')?.addEventListener('click', submitWfmCloseOrder);
document.getElementById('wfmCloseModal')?.addEventListener('click', (event) => {
  if (event.target.id === 'wfmCloseModal') closeWfmCloseModal();
});
document.getElementById('wfmCreateModal')?.addEventListener('click', (event) => {
  if (event.target.id === 'wfmCreateModal') closeWfmCreateModal();
});
document.getElementById('invRivenListClose')?.addEventListener('click', closeInvRivenListModal);
document.getElementById('invRivenListCancel')?.addEventListener('click', closeInvRivenListModal);
document.getElementById('invRivenListSubmit')?.addEventListener('click', submitInvRivenListing);
document.getElementById('invRivenListModal')?.addEventListener('click', (event) => {
  if (event.target.id === 'invRivenListModal') closeInvRivenListModal();
});
document.querySelectorAll('#invRivenListType .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    invRivenListTradeType = btn.dataset.value === 'auction' ? 'auction' : 'direct';
    setWfmCreateSegmented('invRivenListType', invRivenListTradeType);
    syncInvRivenListTypeUi();
  });
});
document.querySelectorAll('#invRivenListVisible .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    invRivenListVisible = btn.dataset.value !== 'false';
    setWfmCreateSegmented('invRivenListVisible', String(invRivenListVisible));
  });
});
document.getElementById('wfmCreateItemSearch')?.addEventListener('input', (event) => {
  const input = event.target;
  const value = input.value;
  if (wfmCreateItem && value.trim().toLowerCase() !== String(wfmCreateItem.name || '').toLowerCase()) {
    wfmCreateItem = null;
    syncWfmCreateItemUi();
  }
  renderWfmCreateSuggestions(value);
});
document.getElementById('wfmCreateItemSearch')?.addEventListener('focus', (event) => {
  if (event.target.value.trim()) renderWfmCreateSuggestions(event.target.value);
});
document.getElementById('wfmCreateRank')?.addEventListener('input', applyWfmCreateAutoPrice);
document.getElementById('wfmCreatePrice')?.addEventListener('input', () => {
  wfmCreatePriceTouched = true;
});
document.querySelectorAll('#wfmCreateType .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    wfmCreateType = btn.dataset.value === 'buy' ? 'buy' : 'sell';
    setWfmCreateSegmented('wfmCreateType', wfmCreateType);
  });
});
document.querySelectorAll('#wfmCreateVisible .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    wfmCreateVisible = btn.dataset.value !== 'false';
    setWfmCreateSegmented('wfmCreateVisible', String(wfmCreateVisible));
  });
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.wm-create-item-field')) hideWfmCreateSuggestions();
});
document.getElementById('wfmPlatformSelect')?.addEventListener('change', (e) => {
  const check = document.getElementById('wfmCrossplayCheck');
  if (!check) return;
  const isSwitch = e.target.value === 'switch';
  check.disabled = isSwitch;
  if (isSwitch) check.checked = false;
});
document.getElementById('wfmPlatformSave')?.addEventListener('click', () => {
  const select = document.getElementById('wfmPlatformSelect');
  const check = document.getElementById('wfmCrossplayCheck');
  wfmCurrentPlatform = WFM_PLATFORMS.includes(select?.value) ? select.value : 'pc';
  wfmCrossplay = wfmCurrentPlatform !== 'switch' && Boolean(check?.checked);
  if (check) check.disabled = wfmCurrentPlatform === 'switch';
  saveWfmPrefs();
  wfmRecentLoaded = false;
  wfmMyLoaded = false;
  wfmMyAuctions = [];
  wfmMyAuctionError = '';
  wfmRivenLoaded = false;
  showToast('平台设置已保存', 'success');
  if (wmCurrentPage === 'market' && wfmSelectedSlug) selectWfmItem(wfmSelectedSlug);
});
document.getElementById('wfmLoginBtn')?.addEventListener('click', async () => {
  const btn = document.getElementById('wfmLoginBtn');
  if (btn?.disabled) return;
  if (btn) {
    btn.disabled = true;
    btn.textContent = '等待官方登录…';
  }
  try {
    const result = await window.api.wfmLogin();
    if (!result?.token) {
      showToast('已取消登录', 'success');
      return;
    }
    wfmToken = result.token;
    wfmMeProfile = result.user || null;
    wfmMyLoaded = false;
    wfmMyRaw = [];
    wfmMyAuctions = [];
    wfmMyAuctionError = '';
    saveWfmPrefs();
    closeWfmPresence();
    ensureWfmPresence();
    const input = document.getElementById('wfmTokenInput');
    if (input) input.value = wfmToken;
    if (wfmMeProfile) renderWfmProfile(wfmMeProfile);
    else await refreshWfmProfile();
    showToast(`登录成功：${wfmMeProfile?.ingameName || wfmMeProfile?.slug || '已登录'}`, 'success');
  } catch (err) {
    showToast(`登录失败：${wfmErrorText(err)}`, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '打开官方登录窗口';
    }
  }
});
document.getElementById('wfmTokenSave')?.addEventListener('click', async () => {
  const input = document.getElementById('wfmTokenInput');
  const saveBtn = document.getElementById('wfmTokenSave');
  wfmToken = input?.value.trim() || '';
  wfmMeProfile = null;
  wfmMyLoaded = false;
  wfmMyRaw = [];
  wfmMyAuctions = [];
  wfmMyAuctionError = '';
  saveWfmPrefs();
  if (!wfmToken) {
    renderWfmProfileEmpty('填写令牌后保存即可查看资料');
    showToast('已清除访问令牌', 'success');
    return;
  }
  if (saveBtn) saveBtn.disabled = true;
  try {
    const me = await window.api.wfmMe(wfmToken);
    wfmMeProfile = me;
    closeWfmPresence();
    ensureWfmPresence();
    renderWfmProfile(me);
    showToast(`令牌有效：${me.ingameName || me.slug || '已登录'}`, 'success');
  } catch (err) {
    renderWfmProfileEmpty(`令牌验证失败：${wfmErrorText(err)}`);
    showToast('令牌验证失败', 'error');
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
});
document.getElementById('wfmTokenClear')?.addEventListener('click', () => {
  const input = document.getElementById('wfmTokenInput');
  if (input) input.value = '';
  wfmToken = '';
  wfmMeProfile = null;
  wfmMyRaw = [];
  wfmMyAuctions = [];
  wfmMyAuctionError = '';
  wfmMyLoaded = false;
  saveWfmPrefs();
  closeWfmPresence();
  renderWfmProfileEmpty('填写令牌后保存即可查看资料');
  renderWfmMy();
  showToast('已清除访问令牌', 'success');
});
document.querySelectorAll('.wm-presence-btn').forEach((btn) => {
  btn.addEventListener('click', () => sendWfmPresenceStatus(btn.dataset.wfmStatus));
});
window.api?.onWfmPresenceEvent?.((event) => handleWfmPresenceEvent(event));
document.getElementById('view-wm')?.addEventListener('click', (e) => {
  const jump = e.target.closest('[data-wm-jump]');
  if (jump) {
    openWmPage(jump.dataset.wmJump);
    return;
  }
  const link = e.target.closest('.wm-item-link');
  if (!link || !link.dataset.slug) return;
  openWmPage('market');
  selectWfmItem(link.dataset.slug);
});

// ---------- 工具箱：裂罅数值列表 ----------
const RV_DISPOSITION = 1.2;
const RV_STAT_META = {
  WeaponArmorPiercingDamageMod: { key: 'puncture', kind: 'percent' },
  WeaponCritChanceMod: { key: 'critChance', kind: 'percent' },
  WeaponCritDamageMod: { key: 'critDamage', kind: 'percent' },
  WeaponElectricityDamageMod: { key: 'electricity', kind: 'percent', negative: false },
  WeaponFireDamageMod: { key: 'fire', kind: 'percent', negative: false },
  WeaponFireRateMod: { key: 'fireRate', kind: 'percent' },
  WeaponFreezeDamageMod: { key: 'freeze', kind: 'percent', negative: false },
  WeaponImpactDamageMod: { key: 'impact', kind: 'percent' },
  WeaponProcTimeMod: { key: 'statusDuration', kind: 'percent' },
  WeaponSlashDamageMod: { key: 'slash', kind: 'percent' },
  WeaponStunChanceMod: { key: 'statusChance', kind: 'percent' },
  WeaponToxinDamageMod: { key: 'toxin', kind: 'percent', negative: false },
  WeaponAmmoMaxMod: { key: 'ammoMax', kind: 'percent' },
  WeaponClipMaxMod: { key: 'magazine', kind: 'percent' },
  WeaponDamageAmountMod: { key: 'damage', kind: 'percent' },
  WeaponFireIterationsMod: { key: 'multishot', kind: 'percent' },
  WeaponPunctureDepthMod: { key: 'punchThrough', kind: 'meters', negative: false, decimals: 1 },
  WeaponRecoilReductionMod: { key: 'recoil', kind: 'recoil' },
  WeaponReloadSpeedMod: { key: 'reloadSpeed', kind: 'percent' },
  WeaponFactionDamageCorpus: { key: 'damageCorpus', kind: 'multiplier' },
  WeaponFactionDamageGrineer: { key: 'damageGrineer', kind: 'multiplier' },
  WeaponFactionDamageInfested: { key: 'damageInfested', kind: 'multiplier' },
  WeaponZoomFovMod: { key: 'zoom', kind: 'percent' },
  WeaponMeleeDamageMod: { key: 'meleeDamage', kind: 'percent', negative: false },
  WeaponMeleeFactionDamageCorpus: { key: 'meleeDamageCorpus', kind: 'multiplier' },
  WeaponMeleeFactionDamageGrineer: { key: 'meleeDamageGrineer', kind: 'multiplier' },
  WeaponMeleeFactionDamageInfested: { key: 'meleeDamageInfested', kind: 'multiplier' },
  ComboDurationMod: { key: 'comboDuration', kind: 'seconds' },
  SlideAttackCritChanceMod: { key: 'slideCrit', kind: 'percent' },
  WeaponMeleeRangeIncMod: { key: 'meleeRange', kind: 'meters', decimals: 1 },
  WeaponMeleeFinisherDamageMod: { key: 'finisher', kind: 'percent' },
  WeaponMeleeComboEfficiencyMod: { key: 'comboEfficiency', kind: 'percent' },
  WeaponMeleeComboInitialBonusMod: { key: 'initialCombo', kind: 'number' },
  WeaponMeleeComboPointsOnHitMod: { key: 'comboPoints', kind: 'percent', positive: false, forceNegative: true },
  WeaponMeleeComboBonusOnHitMod: { key: 'comboBonus', kind: 'percent', negative: false },
  WeaponProjectileSpeedMod: { key: 'projectileSpeed', kind: 'percent' },
};
const RV_TYPES = {
  rifle: {
    WeaponArmorPiercingDamageMod: 0.02,
    WeaponCritChanceMod: 0.016666,
    WeaponCritDamageMod: 0.013333,
    WeaponElectricityDamageMod: 0.01,
    WeaponFireDamageMod: 0.01,
    WeaponFireRateMod: 0.00667,
    WeaponFreezeDamageMod: 0.01,
    WeaponImpactDamageMod: 0.02,
    WeaponProcTimeMod: 0.01111,
    WeaponSlashDamageMod: 0.02,
    WeaponStunChanceMod: 0.01,
    WeaponToxinDamageMod: 0.01,
    WeaponAmmoMaxMod: 0.00555,
    WeaponClipMaxMod: 0.005555,
    WeaponDamageAmountMod: 0.018333,
    WeaponFireIterationsMod: 0.01,
    WeaponProjectileSpeedMod: 0.01,
    WeaponPunctureDepthMod: 0.03,
    WeaponRecoilReductionMod: -0.01,
    WeaponReloadSpeedMod: 0.005555,
    WeaponFactionDamageCorpus: 0.005,
    WeaponFactionDamageGrineer: 0.005,
    WeaponFactionDamageInfested: 0.005,
    WeaponZoomFovMod: 0.006666,
  },
  shotgun: {
    WeaponArmorPiercingDamageMod: 0.02,
    WeaponCritChanceMod: 0.01,
    WeaponCritDamageMod: 0.01,
    WeaponElectricityDamageMod: 0.01,
    WeaponFireDamageMod: 0.01,
    WeaponFireRateMod: 0.01,
    WeaponFreezeDamageMod: 0.01,
    WeaponImpactDamageMod: 0.02,
    WeaponProcTimeMod: 0.01111,
    WeaponSlashDamageMod: 0.02,
    WeaponStunChanceMod: 0.01,
    WeaponToxinDamageMod: 0.01,
    WeaponAmmoMaxMod: 0.01,
    WeaponClipMaxMod: 0.005555,
    WeaponDamageAmountMod: 0.0183,
    WeaponFireIterationsMod: 0.0133,
    WeaponProjectileSpeedMod: 0.01,
    WeaponPunctureDepthMod: 0.03,
    WeaponRecoilReductionMod: -0.01,
    WeaponReloadSpeedMod: 0.005555,
    WeaponFactionDamageCorpus: 0.005,
    WeaponFactionDamageGrineer: 0.005,
    WeaponFactionDamageInfested: 0.005,
    WeaponZoomFovMod: 0.004666,
  },
  pistol: {
    WeaponArmorPiercingDamageMod: 0.02,
    WeaponCritChanceMod: 0.016666,
    WeaponCritDamageMod: 0.01,
    WeaponElectricityDamageMod: 0.01,
    WeaponFireDamageMod: 0.01,
    WeaponFireRateMod: 0.0083,
    WeaponFreezeDamageMod: 0.01,
    WeaponImpactDamageMod: 0.02,
    WeaponProcTimeMod: 0.01111,
    WeaponSlashDamageMod: 0.02,
    WeaponStunChanceMod: 0.01,
    WeaponToxinDamageMod: 0.01,
    WeaponAmmoMaxMod: 0.01,
    WeaponClipMaxMod: 0.005555,
    WeaponDamageAmountMod: 0.0244,
    WeaponFireIterationsMod: 0.0133,
    WeaponProjectileSpeedMod: 0.01,
    WeaponPunctureDepthMod: 0.03,
    WeaponRecoilReductionMod: -0.01,
    WeaponReloadSpeedMod: 0.005555,
    WeaponFactionDamageCorpus: 0.005,
    WeaponFactionDamageGrineer: 0.005,
    WeaponFactionDamageInfested: 0.005,
    WeaponZoomFovMod: 0.0089,
  },
  melee: {
    WeaponMeleeDamageMod: 0.0183,
    WeaponArmorPiercingDamageMod: 0.02,
    WeaponImpactDamageMod: 0.02,
    WeaponSlashDamageMod: 0.02,
    WeaponCritChanceMod: 0.02,
    WeaponCritDamageMod: 0.01,
    WeaponElectricityDamageMod: 0.01,
    WeaponFireDamageMod: 0.01,
    WeaponFreezeDamageMod: 0.01,
    WeaponToxinDamageMod: 0.01,
    WeaponProcTimeMod: 0.01111,
    WeaponMeleeFactionDamageCorpus: 0.005,
    WeaponMeleeFactionDamageGrineer: 0.005,
    WeaponMeleeFactionDamageInfested: 0.005,
    WeaponFireRateMod: 0.0061,
    WeaponStunChanceMod: 0.01,
    ComboDurationMod: 0.09,
    SlideAttackCritChanceMod: 0.013334,
    WeaponMeleeRangeIncMod: 0.02158,
    WeaponMeleeFinisherDamageMod: 0.0133,
    WeaponMeleeComboEfficiencyMod: 0.00816,
    WeaponMeleeComboInitialBonusMod: 0.27175,
    WeaponMeleeComboPointsOnHitMod: -0.01165,
    WeaponMeleeComboBonusOnHitMod: 0.00653,
  },
  archgun: {
    WeaponArmorPiercingDamageMod: 0.02,
    WeaponCritChanceMod: 0.0111,
    WeaponCritDamageMod: 0.0089,
    WeaponElectricityDamageMod: 0.0133,
    WeaponFireDamageMod: 0.0133,
    WeaponFireRateMod: 0.00667,
    WeaponFreezeDamageMod: 0.0133,
    WeaponImpactDamageMod: 0.02,
    WeaponProcTimeMod: 0.01111,
    WeaponSlashDamageMod: 0.02,
    WeaponStunChanceMod: 0.0067,
    WeaponToxinDamageMod: 0.0133,
    WeaponAmmoMaxMod: 0.0111,
    WeaponClipMaxMod: 0.0067,
    WeaponDamageAmountMod: 0.0111,
    WeaponFireIterationsMod: 0.0067,
    WeaponPunctureDepthMod: 0.03,
    WeaponRecoilReductionMod: -0.01,
    WeaponReloadSpeedMod: 0.0111,
    WeaponFactionDamageCorpus: 0.005,
    WeaponFactionDamageGrineer: 0.005,
    WeaponFactionDamageInfested: 0.005,
    WeaponZoomFovMod: 0.006666,
  },
  kitgun: {
    WeaponArmorPiercingDamageMod: 0.02,
    WeaponCritChanceMod: 0.016666,
    WeaponCritDamageMod: 0.01,
    WeaponElectricityDamageMod: 0.01,
    WeaponFireDamageMod: 0.01,
    WeaponFireRateMod: 0.0083,
    WeaponFreezeDamageMod: 0.01,
    WeaponImpactDamageMod: 0.02,
    WeaponProcTimeMod: 0.01111,
    WeaponSlashDamageMod: 0.02,
    WeaponStunChanceMod: 0.01,
    WeaponToxinDamageMod: 0.01,
    WeaponAmmoMaxMod: 0.01,
    WeaponClipMaxMod: 0.005555,
    WeaponDamageAmountMod: 0.0244,
    WeaponFireIterationsMod: 0.0133,
    WeaponProjectileSpeedMod: 0.01,
    WeaponPunctureDepthMod: 0.03,
    WeaponRecoilReductionMod: -0.01,
    WeaponReloadSpeedMod: 0.005555,
    WeaponFactionDamageCorpus: 0.005,
    WeaponFactionDamageGrineer: 0.005,
    WeaponFactionDamageInfested: 0.005,
    WeaponZoomFovMod: 0.0089,
  },
  zaw: {
    WeaponMeleeDamageMod: 0.0183,
    WeaponArmorPiercingDamageMod: 0.02,
    WeaponImpactDamageMod: 0.02,
    WeaponSlashDamageMod: 0.02,
    WeaponCritChanceMod: 0.02,
    WeaponCritDamageMod: 0.01,
    WeaponElectricityDamageMod: 0.01,
    WeaponFireDamageMod: 0.01,
    WeaponFreezeDamageMod: 0.01,
    WeaponToxinDamageMod: 0.01,
    WeaponProcTimeMod: 0.01111,
    WeaponMeleeFactionDamageCorpus: 0.005,
    WeaponMeleeFactionDamageGrineer: 0.005,
    WeaponMeleeFactionDamageInfested: 0.005,
    WeaponFireRateMod: 0.0061,
    WeaponStunChanceMod: 0.01,
    ComboDurationMod: 0.09,
    SlideAttackCritChanceMod: 0.013334,
    WeaponMeleeRangeIncMod: 0.02158,
    WeaponMeleeFinisherDamageMod: 0.0133,
    WeaponMeleeComboEfficiencyMod: 0.00816,
    WeaponMeleeComboInitialBonusMod: 0.27175,
    WeaponMeleeComboPointsOnHitMod: -0.01165,
    WeaponMeleeComboBonusOnHitMod: 0.00653,
  },
};
const RV_SPLICE_META = {
  SpliceAmmoEfficiency: { key: 'ammoEfficiency', kind: 'percent', negative: false, spliced: true },
  SpliceBlastDamage: { key: 'blastDamage', kind: 'percent', negative: false, spliced: true },
  SpliceCorrosiveDamage: { key: 'corrosiveDamage', kind: 'percent', negative: false, spliced: true },
  SpliceFactionOrokin: { key: 'damageOrokin', kind: 'multiplier', negative: false, spliced: true },
  SpliceFactionScaldra: { key: 'damageScaldra', kind: 'multiplier', negative: false, spliced: true },
  SpliceFactionTechrot: { key: 'damageTechrot', kind: 'multiplier', negative: false, spliced: true },
  SpliceGasDamage: { key: 'gasDamage', kind: 'percent', negative: false, spliced: true },
  SpliceHeavyAttackWindup: { key: 'heavyAttackWindup', kind: 'percent', negative: false, spliced: true },
  SpliceMagneticDamage: { key: 'magneticDamage', kind: 'percent', negative: false, spliced: true },
  SpliceMeleeHeavyDamage: { key: 'meleeHeavyDamage', kind: 'percent', negative: false, spliced: true },
  SpliceParryAngle: { key: 'parryAngle', kind: 'percent', negative: false, spliced: true },
  SpliceRadiationDamage: { key: 'radiationDamage', kind: 'percent', negative: false, spliced: true },
  SpliceReloadHolstered: { key: 'reloadHolstered', kind: 'percent', negative: false, spliced: true },
  SpliceSlamDamage: { key: 'slamDamage', kind: 'percent', negative: false, spliced: true },
  SpliceStatusDamage: { key: 'statusDamage', kind: 'percent', negative: false, spliced: true },
  SpliceViralDamage: { key: 'viralDamage', kind: 'percent', negative: false, spliced: true },
  SpliceWeakpointDamage: { key: 'weakpointDamage', kind: 'percent', negative: false, spliced: true },
  SpliceWeakpointCritChance: { key: 'weakpointCritChance', kind: 'percent', negative: false, spliced: true },
};
const RV_SPLICE_RANGED = {
  SpliceAmmoEfficiency: 0.005,
  SpliceBlastDamage: 0.01,
  SpliceCorrosiveDamage: 0.01,
  SpliceFactionOrokin: 0.005,
  SpliceFactionScaldra: 0.005,
  SpliceFactionTechrot: 0.005,
  SpliceGasDamage: 0.01,
  SpliceMagneticDamage: 0.01,
  SpliceRadiationDamage: 0.01,
  SpliceReloadHolstered: 0.01,
  SpliceStatusDamage: 0.01,
  SpliceViralDamage: 0.01,
  SpliceWeakpointDamage: 0.025,
  SpliceWeakpointCritChance: 0.0275,
};
const RV_SPLICE_MELEE = {
  SpliceBlastDamage: 0.01,
  SpliceCorrosiveDamage: 0.01,
  SpliceFactionOrokin: 0.005,
  SpliceFactionScaldra: 0.005,
  SpliceFactionTechrot: 0.005,
  SpliceGasDamage: 0.01,
  SpliceHeavyAttackWindup: 0.0133,
  SpliceMagneticDamage: 0.01,
  SpliceMeleeHeavyDamage: 0.0133,
  SpliceParryAngle: 0.009,
  SpliceRadiationDamage: 0.01,
  SpliceSlamDamage: 0.0133,
  SpliceStatusDamage: 0.01,
  SpliceViralDamage: 0.01,
};
const RV_SPLICE_ARCHGUN = { ...RV_SPLICE_RANGED };
delete RV_SPLICE_ARCHGUN.SpliceReloadHolstered;
const RV_SPLICE_TYPES = {
  rifle: { ...RV_SPLICE_RANGED },
  shotgun: { ...RV_SPLICE_RANGED },
  pistol: { ...RV_SPLICE_RANGED },
  kitgun: { ...RV_SPLICE_RANGED },
  melee: { ...RV_SPLICE_MELEE },
  zaw: { ...RV_SPLICE_MELEE },
  archgun: { ...RV_SPLICE_ARCHGUN },
};
const RV_STAT_LABELS = {
  puncture: '穿刺伤害',
  critChance: '暴击几率',
  critDamage: '暴击伤害',
  electricity: '电击伤害',
  fire: '火焰伤害',
  fireRate: '射速',
  freeze: '冰冻伤害',
  impact: '冲击伤害',
  statusDuration: '触发时间',
  slash: '切割伤害',
  statusChance: '触发几率',
  toxin: '毒素伤害',
  ammoMax: '弹药最大值',
  magazine: '弹匣容量',
  damage: '伤害',
  multishot: '多重射击',
  projectileSpeed: '投射物速度',
  punchThrough: '穿透',
  recoil: '武器后坐力',
  reloadSpeed: '装填速度',
  damageCorpus: '对 Corpus 的伤害',
  damageGrineer: '对 Grineer 的伤害',
  damageInfested: '对 Infested 的伤害',
  zoom: '变焦',
  meleeDamage: '近战伤害',
  meleeDamageCorpus: '对 Corpus 的伤害',
  meleeDamageGrineer: '对 Grineer 的伤害',
  meleeDamageInfested: '对 Infested 的伤害',
  comboDuration: '连击持续时间',
  slideCrit: '滑行攻击暴击几率',
  meleeRange: '近战范围',
  finisher: '处决伤害',
  comboEfficiency: '重击效率',
  initialCombo: '初始连击',
  comboPoints: '连击数几率',
  comboBonus: '额外连击数几率',
  ammoEfficiency: '弹药效率',
  blastDamage: '爆炸伤害',
  corrosiveDamage: '腐蚀伤害',
  damageOrokin: '对奥罗金的伤害',
  damageScaldra: '对炽蛇军的伤害',
  damageTechrot: '对科腐者的伤害',
  gasDamage: '毒气伤害',
  heavyAttackWindup: '重击准备速度',
  magneticDamage: '磁力伤害',
  meleeHeavyDamage: '近战重击伤害',
  parryAngle: '招架角度',
  radiationDamage: '辐射伤害',
  reloadHolstered: '收起时装填',
  slamDamage: '震地攻击伤害',
  statusDamage: '异常状态伤害',
  viralDamage: '病毒伤害',
  weakpointDamage: '弱点伤害',
  weakpointCritChance: '弱点暴击几率',
};
const RV_NORMAL_ORDER = [
  'WeaponDamageAmountMod', 'WeaponMeleeDamageMod',
  'WeaponImpactDamageMod', 'WeaponArmorPiercingDamageMod', 'WeaponSlashDamageMod',
  'WeaponElectricityDamageMod', 'WeaponFireDamageMod', 'WeaponFreezeDamageMod', 'WeaponToxinDamageMod',
  'WeaponFactionDamageGrineer', 'WeaponFactionDamageCorpus', 'WeaponFactionDamageInfested',
  'WeaponMeleeFactionDamageGrineer', 'WeaponMeleeFactionDamageCorpus', 'WeaponMeleeFactionDamageInfested',
  'WeaponCritChanceMod', 'WeaponCritDamageMod', 'SlideAttackCritChanceMod',
  'WeaponStunChanceMod', 'WeaponProcTimeMod',
  'WeaponFireRateMod', 'WeaponFireIterationsMod', 'WeaponClipMaxMod', 'WeaponAmmoMaxMod',
  'WeaponReloadSpeedMod', 'WeaponProjectileSpeedMod', 'WeaponPunctureDepthMod',
  'WeaponRecoilReductionMod', 'WeaponZoomFovMod',
  'ComboDurationMod', 'WeaponMeleeComboEfficiencyMod', 'WeaponMeleeComboInitialBonusMod',
  'WeaponMeleeComboPointsOnHitMod', 'WeaponMeleeComboBonusOnHitMod',
  'WeaponMeleeRangeIncMod', 'WeaponMeleeFinisherDamageMod',
];
const RV_SPLICE_ORDER = [
  'SpliceBlastDamage', 'SpliceCorrosiveDamage', 'SpliceGasDamage',
  'SpliceMagneticDamage', 'SpliceRadiationDamage', 'SpliceViralDamage',
  'SpliceFactionOrokin', 'SpliceFactionScaldra', 'SpliceFactionTechrot',
  'SpliceStatusDamage', 'SpliceWeakpointDamage', 'SpliceWeakpointCritChance',
  'SpliceAmmoEfficiency', 'SpliceReloadHolstered',
  'SpliceHeavyAttackWindup', 'SpliceMeleeHeavyDamage', 'SpliceParryAngle', 'SpliceSlamDamage',
];
const RV_POSITIVE_ATTEN = [0, 1, 0.66000003, 0.5, 0.40000001, 0.34999999];
const RV_NEGATIVE_ATTEN = [0, 1, 0.33000001, 0.5, 1.25, 1.5];

const rvState = { type: '', rank: 8, buffs: 2, curses: 0 };

function rvStatMeta(tag) {
  return RV_STAT_META[tag] || RV_SPLICE_META[tag] || null;
}
function rvStatsForType(type) {
  if (!type) return {};
  return { ...(RV_TYPES[type] || {}), ...(RV_SPLICE_TYPES[type] || {}) };
}
function rvValue(base, { rank = 8, buffs = 2, curses = 0, roll = 1, negative = false, disposition = RV_DISPOSITION } = {}) {
  const level = Number(rank) + 1;
  const baseAtten = 1.5 * disposition * 10;
  if (negative) {
    return base * -1
      * baseAtten
      * roll
      * RV_NEGATIVE_ATTEN[Math.min(Math.max(0, buffs), RV_NEGATIVE_ATTEN.length - 1)]
      * RV_POSITIVE_ATTEN[Math.min(Math.max(0, curses), RV_POSITIVE_ATTEN.length - 1)]
      * level;
  }
  return base
    * baseAtten
    * (1.25 ** curses)
    * roll
    * RV_POSITIVE_ATTEN[Math.min(Math.max(0, buffs), RV_POSITIVE_ATTEN.length - 1)]
    * level;
}
function rvRange(base, options = {}) {
  return {
    min: rvValue(base, { ...options, roll: 0.9 }),
    current: rvValue(base, { ...options, roll: options.roll ?? 1 }),
    max: rvValue(base, { ...options, roll: 1.1 }),
  };
}
function rvSigned(value, digits) {
  const amount = Math.abs(Number(value) || 0).toFixed(digits);
  return Number(value) < 0 ? `-${amount}` : `+${amount}`;
}
function rvFormat(tag, value) {
  const meta = rvStatMeta(tag);
  const shown = meta?.forceNegative ? -Math.abs(value) : value;
  switch (meta?.kind) {
    case 'multiplier':
      return `x${(1 + shown).toFixed(2)}`;
    case 'seconds':
      return `${rvSigned(shown, 2)} 秒`;
    case 'meters':
      return `${rvSigned(shown, meta?.decimals ?? 2)} 米`;
    case 'number':
      return rvSigned(shown, 1);
    case 'recoil':
    case 'percent':
    default:
      return `${rvSigned(shown * 100, 1)}%`;
  }
}
function rvDisplayNumber(tag, value) {
  const meta = rvStatMeta(tag);
  const shown = meta?.forceNegative ? -Math.abs(value) : value;
  switch (meta?.kind) {
    case 'multiplier':
      return 1 + shown;
    case 'seconds':
    case 'meters':
    case 'number':
      return shown;
    case 'recoil':
    case 'percent':
    default:
      return shown * 100;
  }
}
function rvOrderIndex(tag, order) {
  const index = order.indexOf(tag);
  return index === -1 ? 9999 : index;
}
function rvLabel(tag, type) {
  const meta = rvStatMeta(tag);
  if (!meta) return tag;
  if (meta.key === 'fireRate' && (type === 'melee' || type === 'zaw')) return '攻击速度';
  return RV_STAT_LABELS[meta.key] || meta.key;
}
function rvBuildRows(type, negative, spliced) {
  const { rank, buffs, curses } = rvState;
  const order = spliced ? RV_SPLICE_ORDER : RV_NORMAL_ORDER;
  return Object.entries(rvStatsForType(type))
    .filter(([tag]) => {
      const meta = rvStatMeta(tag);
      if (!meta || Boolean(meta.spliced) !== spliced) return false;
      if (negative) return !meta.spliced && meta.negative !== false;
      return meta.positive !== false;
    })
    .sort((a, b) => rvOrderIndex(a[0], order) - rvOrderIndex(b[0], order))
    .map(([tag, base]) => {
      const range = rvRange(base, { rank, buffs, curses, negative });
      let minValue = rvFormat(tag, range.min);
      let maxValue = rvFormat(tag, range.max);
      const meta = rvStatMeta(tag);
      if (meta?.kind === 'multiplier'
        && rvDisplayNumber(tag, range.min) > rvDisplayNumber(tag, range.max)) {
        [minValue, maxValue] = [maxValue, minValue];
      }
      return {
        tag,
        min: minValue,
        max: maxValue,
        avg: rvFormat(tag, range.current),
      };
    });
}
function rvFillBody(tbodyId, rows, type) {
  const body = document.getElementById(tbodyId);
  if (!body) return;
  body.textContent = '';
  rows.forEach((row) => {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = rvLabel(row.tag, type);
    tr.appendChild(th);
    [row.min, row.max].forEach((value) => {
      const td = document.createElement('td');
      td.textContent = value;
      tr.appendChild(td);
    });
    const avg = document.createElement('td');
    avg.className = 'rv-avg';
    avg.textContent = row.avg;
    tr.appendChild(avg);
    body.appendChild(tr);
  });
}
function renderRvTables() {
  const emptyEl = document.getElementById('rvEmpty');
  const tablesEl = document.getElementById('rvTables');
  if (!rvState.type) {
    if (emptyEl) emptyEl.hidden = false;
    if (tablesEl) tablesEl.hidden = true;
    return;
  }
  if (emptyEl) emptyEl.hidden = true;
  if (tablesEl) tablesEl.hidden = false;
  rvFillBody('rvNormalBody', rvBuildRows(rvState.type, false, false), rvState.type);
  rvFillBody('rvSplicedBody', rvBuildRows(rvState.type, false, true), rvState.type);
  rvFillBody('rvNegativeBody', rvBuildRows(rvState.type, true, false), rvState.type);
  const negCard = document.getElementById('rvNegativeCard');
  if (negCard) negCard.hidden = rvState.curses === 0;
}
function openToolRivenValues() {
  renderRvTables();
}
document.getElementById('rvType')?.addEventListener('change', (event) => {
  rvState.type = event.target.value || '';
  renderRvTables();
});
document.getElementById('rvRank')?.addEventListener('input', (event) => {
  rvState.rank = Number(event.target.value) || 0;
  const out = document.getElementById('rvRankOut');
  if (out) out.textContent = `等级 ${rvState.rank}`;
  renderRvTables();
});
document.querySelectorAll('#rvBuffSeg .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    rvState.buffs = Number(btn.dataset.value) || 2;
    document.querySelectorAll('#rvBuffSeg .wm-seg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderRvTables();
  });
});
document.querySelectorAll('#rvCurseSeg .wm-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    rvState.curses = Number(btn.dataset.value) || 0;
    document.querySelectorAll('#rvCurseSeg .wm-seg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderRvTables();
  });
});

// ---------- 我的库存（AlecaFrame lastData.dat） ----------
const invOverviewEl = document.getElementById('invOverview');
const invStatusEl = document.getElementById('invStatusText');
const invNoticeEl = document.getElementById('invNotice');
const invTabsEl = document.getElementById('invTabs');
const invListEl = document.getElementById('invList');
const invCountEl = document.getElementById('invCount');
const invSearchEl = document.getElementById('invSearch');
const invSortEl = document.getElementById('invSort');
const invPagerEl = document.getElementById('invPager');
const invPrevBtn = document.getElementById('invPrev');
const invNextBtn = document.getElementById('invNext');
const invPageInfoEl = document.getElementById('invPageInfo');
const invRefreshBtn = document.getElementById('btnRefreshInventory');
const invFilterPanelEl = document.getElementById('invFilterPanel');
const invFilterBadgeEl = document.getElementById('invFilterBadge');
const invFilterMyOrderEl = document.getElementById('invFilterMyOrder');
const btnInvFilters = document.getElementById('btnInvFilters');
const btnInvCloseFilters = document.getElementById('btnInvCloseFilters');
const btnInvResetFilters = document.getElementById('btnInvResetFilters');
const btnInvPrices = document.getElementById('btnInvPrices');
const invPriceInfoEl = document.getElementById('invPriceInfo');
const invAssistantEl = document.getElementById('invAssistant');
const invAssistantSubEl = document.getElementById('invAssistantSub');
const invAssistantStatsEl = document.getElementById('invAssistantStats');
const invSellAdviceEl = document.getElementById('invSellAdvice');
const invAdviceHintEl = document.getElementById('invAdviceHint');
const invAdviceFiltersEl = document.getElementById('invAdviceFilters');
const invAdviceMinExtraEl = document.getElementById('invAdviceMinExtra');
const invAssistantToggleBtn = document.getElementById('invAssistantToggle');
const invAssistantRefreshBtn = document.getElementById('invAssistantRefresh');

const INV_PAGE_SIZE = 25;
const invLocalIconCache = new Map();
const invState = {
  data: null,
  tab: 'all',
  query: '',
  sort: 'name',
  page: 1,
  busy: false,
  filters: {},
  filterOpen: false,
  myOrders: null,
  prices: {},
  priceLoading: false,
  priceProgress: null,
  pendingPriceCheck: false,
  reference: null,
  referenceSyncing: false,
  referenceSyncedAt: 0,
};

// 对应 AlecaFrame Inventory 顶部标签图标
const INV_TAB_ICONS = {
  all: '<path d="M4 12h16"/><circle cx="8" cy="12" r="2.2"/><circle cx="16" cy="12" r="2.2"/>',
  primeparts: '<path d="m12 3 2.2 6 6.3.5-4.7 3.4 1.5 6.1L12 15.5 6.7 19l1.5-6.1L3.5 9.5 9.8 9z"/>',
  relics: '<path d="M12 3 4 8v8l8 5 8-5V8z"/><path d="M12 8.5 15.5 12 12 15.5 8.5 12z"/>',
  mods: '<path d="M12 3 5 6v6c0 4.2 3 7.4 7 9 4-1.6 7-4.8 7-9V6z"/><path d="M9 12h6M12 9v6"/>',
  rivens: '<path d="M12 2.8 14.4 9l6.6.4-5.1 4 1.7 6.4L12 16.2 6.4 19.8 8.1 13.4 3 9.4 9.6 9z"/>',
  arcanes: '<path d="M12 3.5c2.2 2.4 4.5 4.9 4.5 8.2a4.5 4.5 0 0 1-9 0c0-3.3 2.3-5.8 4.5-8.2Z"/><path d="M12 10.5v5"/>',
  misc: '<path d="M7 19h10M8 16l1.2-7.5A2.8 2.8 0 0 1 12 6a2.8 2.8 0 0 1 2.8 2.5L16 16z"/><path d="M6 19h12"/>',
  sets: '<circle cx="9" cy="8" r="3"/><circle cx="16" cy="9" r="2.4"/><path d="M4 18c0-2.5 2.2-4.2 5-4.2s5 1.7 5 4.2M14 18c0-1.8 1.2-3 3-3s3 1.2 3 3"/>',
  tradable: '<path d="M4 8.5h13l-3.2-3.2"/><path d="M20 15.5H7l3.2 3.2"/><path d="M9 12h6"/>',
};

function invFormatNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString('zh-CN') : '0';
}

function invFormatTime(ms) {
  if (!ms || !Number.isFinite(Number(ms))) return '—';
  return new Date(Number(ms)).toLocaleString('zh-CN', { hour12: false });
}

function invSetNotice(text, isError) {
  if (!invStatusEl) return;
  invStatusEl.textContent = text || '';
  invStatusEl.classList.toggle('warn', Boolean(isError));
  invNoticeEl?.classList.toggle('error', Boolean(isError));
}

function setInvMissingMode(missing, message = '') {
  const inventoryView = document.getElementById('view-inventory');
  const assistantView = document.getElementById('view-assistant');
  const inventoryGuide = document.getElementById('invMissingGuide');
  const assistantGuide = document.getElementById('assistantMissingGuide');
  inventoryView?.classList.toggle('inv-missing-mode', missing);
  assistantView?.classList.toggle('inv-missing-mode', missing);
  if (inventoryGuide) inventoryGuide.hidden = !missing;
  if (assistantGuide) assistantGuide.hidden = !missing;
  const detail = missing ? (message || '未检测到 AlecaFrame 的 lastData.dat，请先安装并运行 AlecaFrame。') : '';
  document.querySelectorAll('[data-inv-missing-error]').forEach((el) => {
    el.textContent = detail;
  });
}

async function updateInvStatus() {
  if (!window.api?.inventoryStatus) {
    invSetNotice('当前环境不支持读取本地库存文件。', true);
    return null;
  }
  try {
    const status = await window.api.inventoryStatus();
    const parts = [];
    if (status.sourceExists) {
      parts.push(`已检测到 AlecaFrame 数据（同步于 ${invFormatTime(status.sourceMtimeMs)}，${(status.sourceSize / 1024 / 1024).toFixed(2)} MB）`);
    } else {
      parts.push(status.cacheExists || status.decryptedExists
        ? '默认位置未检测到 AlecaFrame 数据，正在使用已导入的库存快照'
        : '未检测到 AlecaFrame 的 lastData.dat，请先启动 AlecaFrame 并等待游戏同步');
    }
    parts.push(status.cacheExists
      ? `数据目录快照：${invFormatTime(status.cacheMtimeMs)}`
      : '数据目录暂无库存快照');
    invSetNotice(parts.join(' · '), !status.sourceExists && !status.cacheExists && !status.decryptedExists);
    return status;
  } catch {
    invSetNotice('读取 AlecaFrame 状态失败。', true);
    return null;
  }
}

function renderInvOverview(data) {
  if (!invOverviewEl) return;
  invOverviewEl.textContent = '';
  const s = data?.summary || {};
  const cards = [
    { label: '段位', value: s.masteryRank ? `MR ${s.masteryRank}` : '—', sub: s.createdMs ? `注册于 ${invFormatTime(s.createdMs).slice(0, 10)}` : '' },
    { label: '白金', value: invFormatNumber(s.platinum), sub: s.freePlatinum ? `其中免费白金 ${invFormatNumber(s.freePlatinum)}` : '' },
    { label: '杜卡德总值', value: invFormatNumber(s.totalDucats), sub: `可安全上架 ${invFormatNumber(s.safeToSell)} 件`, highlight: true },
    { label: '库存物品', value: invFormatNumber(s.totalRecords), sub: `累计 ${invFormatNumber(s.totalItems)} 件` },
    { label: '已集齐套装', value: invFormatNumber(s.completeSets), sub: `Prime 令牌 ${invFormatNumber(s.primeTokens)}` },
    { label: '现金', value: invFormatNumber(s.credits), sub: '' },
    { label: '剩余交易', value: invFormatNumber(s.tradesRemaining), sub: `赠礼 ${invFormatNumber(s.giftsRemaining)} 次` },
    { label: '游戏同步时间', value: invFormatTime(s.lastSyncMs), sub: `快照：${invFormatTime(data?.meta?.copiedAtMs)}` },
  ];
  for (const c of cards) {
    const val = document.createElement('div');
    val.className = 'trader-o-value';
    val.textContent = c.value;
    const card = createTraderOverviewCard(c.label, val, c.sub, c.highlight);
    if (c.sub) card.title = c.sub;
    invOverviewEl.appendChild(card);
  }
}

function renderInvTabs() {
  if (!invTabsEl) return;
  syncInvSortOptions();
  invTabsEl.textContent = '';
  const tabs = invState.data?.tabs || [
    { key: 'all', label: '全部物品', en: 'All items', count: 0 },
    { key: 'primeparts', label: 'Prime部件', en: 'Prime Parts', count: 0 },
    { key: 'relics', label: '遗物', en: 'Relics', count: 0 },
    { key: 'mods', label: 'MOD', en: 'Mods', count: 0 },
    { key: 'rivens', label: '紫卡', en: 'Rivens', count: 0 },
    { key: 'arcanes', label: '赋能', en: 'Arcanes', count: 0 },
    { key: 'misc', label: '杂项', en: 'Misc', count: 0 },
    { key: 'sets', label: '套装', en: 'Sets', count: 0 },
    { key: 'tradable', label: '可交易', en: 'Tradable', count: 0 },
  ];
  for (const tab of tabs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'inv-tab';
    btn.classList.toggle('active', invState.tab === tab.key);
    btn.title = `${tab.label}（${tab.en}）`;
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = INV_TAB_ICONS[tab.key] || INV_TAB_ICONS.all;
    const label = document.createElement('span');
    label.textContent = tab.label;
    const count = document.createElement('span');
    count.className = 'inv-tab-count';
    count.textContent = invFormatNumber(tab.count);
    btn.append(icon, label, count);
    btn.addEventListener('click', () => {
      invState.tab = tab.key;
      invState.page = 1;
      renderInvTabs();
      renderInvFilterPanel();
      renderInvList();
      updateInvPriceInfo();
      if (tab.key === 'rivens' && !wfmRivenLoaded && !wfmRivenLoading) loadWfmRiven(false);
    });
    invTabsEl.appendChild(btn);
  }
}

function invPageBounds(total) {
  const pageCount = Math.max(1, Math.ceil(total / INV_PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(invState.page) || 1), pageCount);
  return { page, pageCount, start: (page - 1) * INV_PAGE_SIZE, end: page * INV_PAGE_SIZE };
}

function invPageSlice(list) {
  const { start, end } = invPageBounds(list.length);
  return list.slice(start, end);
}

function invPriceSlugs(all = false) {
  const slugs = new Set();
  const data = invState.data;
  if (!data) return [];
  const priceSort = invState.sort === 'price-desc' || invState.sort === 'price-asc';
  const includeSets = all || priceSort || invState.tab === 'sets';
  const includeParts = all || priceSort || invState.tab === 'primeparts';
  const includeRankable = all || priceSort || ['mods', 'arcanes', 'all', 'tradable'].includes(invState.tab);
  if (includeSets) {
    for (const s of (data.sets || [])) if (s.slug) slugs.add(s.slug);
  }
  if (includeParts) {
    for (const r of (data.records || [])) if (r.prime && r.isPart && r.slug) slugs.add(r.slug);
  }
  if (includeRankable) {
    // MOD / 赋能按当前页可见卡片懒加载价格，避免一次性请求上百个物品；刷新全部时再取全量
    const list = all ? (data.records || []) : invPageSlice(getInvFilteredRecords());
    for (const r of list) {
      if ((r.tab === 'mods' || r.tab === 'arcanes') && r.slug) slugs.add(r.slug);
    }
  }
  const includeRelicRare = all || priceSort || ['relics', 'all', 'tradable'].includes(invState.tab)
    || invState.sort === 'rare-price-desc' || invState.sort === 'rare-price-asc';
  if (includeRelicRare) {
    const list = all ? (data.records || []) : invPageSlice(getInvFilteredRecords());
    for (const r of list) {
      if (r.tab === 'relics' && r.rareReward?.slug) slugs.add(r.rareReward.slug);
    }
  }
  return [...slugs];
}

function invPriceTargets(slugs) {
  const maxRankBySlug = new Map();
  for (const r of (invState.data?.records || [])) {
    if (!r?.slug || (r.tab !== 'mods' && r.tab !== 'arcanes')) continue;
    const maxRank = Number(r.maxRank) || 0;
    if (maxRank > (maxRankBySlug.get(r.slug) || 0)) maxRankBySlug.set(r.slug, maxRank);
  }
  return slugs.map((slug) => ({ slug, maxRank: maxRankBySlug.get(slug) || 0 }));
}

// 直接查询 Warframe Market 的实时价格本地缓存有效期（与后端 PRICE_CACHE_TTL 保持一致）
const INV_LIVE_PRICE_TTL = 30 * 60 * 1000;

function invFormatAge(ms) {
  const diff = Number(ms);
  if (!Number.isFinite(diff) || diff < 0) return '';
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} 小时前`;
  return `${Math.floor(hours / 24)} 天前`;
}

function invReferenceAgeText() {
  const fetchedAt = Number(invState.reference?.fetchedAt) || 0;
  return fetchedAt ? invFormatAge(Date.now() - fetchedAt) : '';
}

function invPriceSourceOf(entry) {
  if (!entry) return '';
  if (entry.source === 'reference') return 'reference';
  const updatedAt = Number(entry.updatedAt) || 0;
  if (!updatedAt || Date.now() - updatedAt > INV_LIVE_PRICE_TTL) return 'cached';
  return 'live';
}

function invPriceSourceTitle(entry) {
  if (!entry) return '';
  const updatedAt = Number(entry.updatedAt) || 0;
  const source = invPriceSourceOf(entry);
  if (source === 'reference') {
    const refAt = Number(entry.referenceAt) || Number(invState.reference?.fetchedAt) || updatedAt;
    const timeText = refAt ? `${invFormatTime(refAt)}（${invFormatAge(Date.now() - refAt)}）` : '未知时间';
    return `参考价：来自 wm-reference-prices 快照（每 4 小时更新，快照生成于 ${timeText}），属于滞后数据，非实时成交价；可点击「刷新实时价格」直接查询 Warframe Market`;
  }
  if (source === 'cached') {
    return `缓存价：此前直接查询 Warframe Market 在线订单（更新于 ${updatedAt ? invFormatTime(updatedAt) : '未知时间'}），已超过 30 分钟有效期，可能已滞后`;
  }
  return `实时价：直接查询 Warframe Market 在线订单（更新于 ${updatedAt ? invFormatTime(updatedAt) : '未知时间'}，30 分钟内有效）`;
}

function invPriceSourceBadge(entry) {
  const source = invPriceSourceOf(entry);
  if (!source) return null;
  const badge = document.createElement('span');
  badge.className = `inv-price-src ${source}`;
  badge.textContent = source === 'reference' ? '参考' : (source === 'cached' ? '缓存' : '实时');
  badge.title = invPriceSourceTitle(entry);
  return badge;
}

// 合并价格映射：按 updatedAt 取较新者；时间相同优先实时价，其次参考价
function invMergePrices(current, incoming) {
  const merged = { ...(current || {}) };
  for (const [slug, next] of Object.entries(incoming || {})) {
    if (!next || typeof next !== 'object') continue;
    const prev = merged[slug];
    if (!prev) {
      merged[slug] = next;
      continue;
    }
    const prevAt = Number(prev.updatedAt) || 0;
    const nextAt = Number(next.updatedAt) || 0;
    const prevIsReference = prev.source === 'reference';
    const nextIsReference = next.source === 'reference';
    if (nextAt > prevAt || (nextAt === prevAt && prevIsReference && !nextIsReference)) {
      merged[slug] = next;
    }
  }
  return merged;
}

function invPriceSourceStats(slugs) {
  const list = Array.isArray(slugs) ? slugs : [];
  let live = 0;
  let cached = 0;
  let reference = 0;
  let missing = 0;
  for (const slug of list) {
    const entry = invState.prices[slug];
    if (!entry) {
      missing += 1;
      continue;
    }
    const source = invPriceSourceOf(entry);
    if (source === 'reference') reference += 1;
    else if (source === 'cached') cached += 1;
    else live += 1;
  }
  return { live, cached, reference, missing, total: list.length };
}

function invPriceSourceSummary(slugs) {
  const st = invPriceSourceStats(slugs);
  const parts = [];
  if (st.live) parts.push(`实时 ${st.live}`);
  if (st.cached) parts.push(`缓存 ${st.cached}`);
  if (st.reference) {
    const age = invReferenceAgeText();
    parts.push(`参考 ${st.reference}${age ? `（快照 ${age}）` : ''}`);
  }
  return { ...st, text: parts.join(' · ') };
}

function updateInvPriceInfo() {
  if (!invPriceInfoEl) return;
  if (invState.priceLoading) {
    const p = invState.priceProgress;
    invPriceInfoEl.textContent = p ? `获取实时价格 ${p.fetched}/${p.total}…` : '获取实时价格…';
    invPriceInfoEl.title = '正在直接从 Warframe Market 逐个获取在线最低卖价（限流 2 次/秒）';
    return;
  }
  if (invState.referenceSyncing) {
    invPriceInfoEl.textContent = '同步参考价快照…';
    invPriceInfoEl.title = '正在从 wm-reference-prices 同步每 4 小时更新的参考价格快照';
    return;
  }
  const slugs = invPriceSlugs();
  if (!slugs.length) {
    invPriceInfoEl.textContent = '';
    invPriceInfoEl.title = '';
    return;
  }
  const summary = invPriceSourceSummary(slugs);
  invPriceInfoEl.textContent = summary.text
    ? `${summary.text} · 共 ${summary.total} 项`
    : `暂无价格 · 共 ${summary.total} 项`;
  invPriceInfoEl.title = [
    `实时：直接查询 Warframe Market 在线订单，30 分钟内有效`,
    `缓存：此前实时查询的价格，已超过 30 分钟，可能滞后`,
    `参考：wm-reference-prices 每 4 小时更新的全量快照（滞后数据${invReferenceAgeText() ? `，当前快照 ${invReferenceAgeText()}` : ''}）`,
  ].join('\n');
}

let invPriceRenderTimer = 0;
function scheduleInvPriceRender() {
  if (invPriceRenderTimer) return;
  invPriceRenderTimer = setTimeout(() => {
    invPriceRenderTimer = 0;
    renderInvList();
    renderInvAssistant();
  }, 250);
}

async function fetchInvPrices(force = false, all = false) {
  if (!window.api?.inventoryPrices || invState.priceLoading || !invState.data) return;
  const slugs = invPriceSlugs(all);
  if (!slugs.length) return;
  invState.priceLoading = true;
  invState.priceProgress = { fetched: 0, total: slugs.length };
  updateInvPriceInfo();
  if (btnInvPrices) btnInvPrices.disabled = true;
  if (invAssistantRefreshBtn) invAssistantRefreshBtn.disabled = true;
  renderInvAssistant();
  try {
    const res = await window.api.inventoryPrices(invPriceTargets(slugs), force);
    if (res?.items) invState.prices = invMergePrices(invState.prices, res.items);
  } catch (err) {
    showToast(`交易价格获取失败：${err?.message || err}`, 'error');
  } finally {
    invState.priceLoading = false;
    invState.priceProgress = null;
    updateInvPriceInfo();
    renderInvList();
    renderInvAssistant();
    if (btnInvPrices) btnInvPrices.disabled = false;
    if (invAssistantRefreshBtn) invAssistantRefreshBtn.disabled = false;
  }
}

let invReferenceSyncPromise = null;
// 库存页加载时只同步 wm-reference-prices 的全量参考快照（每 4 小时更新，滞后数据），
// 不自动逐项请求 Warframe Market 实时接口；实时价格仅由用户点击「刷新实时价格」触发
async function maybeFetchInvPrices(force = false) {
  if (!window.api?.inventoryReferenceSync) return invReferenceSyncPromise;
  if (invReferenceSyncPromise) return invReferenceSyncPromise;
  const now = Date.now();
  if (!force && invState.referenceSyncedAt && now - invState.referenceSyncedAt < 10 * 60 * 1000) {
    return null;
  }
  invState.referenceSyncing = true;
  updateInvPriceInfo();
  renderInvAssistant();
  invReferenceSyncPromise = (async () => {
    try {
      const res = await window.api.inventoryReferenceSync();
      if (res?.cache?.items) {
        invState.prices = invMergePrices(invState.prices, res.cache.items);
      }
      if (res?.reference) invState.reference = res.reference;
      invState.referenceSyncedAt = Date.now();
      if (invState.data) {
        renderInvList();
        renderInvAssistant();
        updateInvRelicModalPrices();
      }
    } catch {
      // 同步失败时保留本地缓存与已有参考快照
    } finally {
      invState.referenceSyncing = false;
      invReferenceSyncPromise = null;
      updateInvPriceInfo();
      renderInvAssistant();
    }
  })();
  return invReferenceSyncPromise;
}

if (window.api?.onInventoryPriceProgress) {
  window.api.onInventoryPriceProgress(({ slug, entry, fetched, total }) => {
    if (slug && entry) invState.prices[slug] = entry;
    invState.priceProgress = { fetched, total };
    updateInvPriceInfo();
    scheduleInvPriceRender();
    updateInvRelicModalPrices();
  });
}

// 中文名与套装部件定义在线更新后自动重新解析库存
if (window.api?.onInventoryCatalogUpdated) {
  window.api.onInventoryCatalogUpdated(() => {
    if (!document.getElementById('view-inventory')?.classList.contains('active')) return;
    const apply = () => {
      if (invState.busy) { setTimeout(apply, 500); return; }
      loadInventoryPage(false).then(() => showToast('物品中文名称与套装数据已自动更新', 'success'));
    };
    apply();
  });
}

// 自动补齐的图标下载完成后即时刷新页面中的对应图片
if (window.api?.onInventoryIconUpdated) {
  window.api.onInventoryIconUpdated(({ imageName, dataUrl }) => {
    if (!imageName || !dataUrl) return;
    invLocalIconCache.set(imageName, dataUrl);
    for (const img of document.querySelectorAll('#invList img[data-image-name]')) {
      if (img.dataset.imageName === imageName) img.src = dataUrl;
    }
  });
}

function renderInvFilterPanel() {
  if (invFilterPanelEl) invFilterPanelEl.hidden = !invState.filterOpen;
  btnInvFilters?.classList.toggle('active', invState.filterOpen);
  const count = Object.keys(invState.filters).length;
  if (invFilterBadgeEl) {
    invFilterBadgeEl.hidden = count === 0;
    invFilterBadgeEl.textContent = String(count);
  }
  const canMyOrders = Boolean(wfmToken);
  invFilterMyOrderEl?.classList.toggle('disabled', !canMyOrders);
  const hint = document.getElementById('invFilterHint');
  if (hint) {
    hint.textContent = !canMyOrders
      ? '「市场订单」需先在 WM 页面登录。'
      : '点选条件即时筛选，同组互斥、不同组叠加；再次点击可取消。';
  }
  invFilterPanelEl?.querySelectorAll('.inv-filter-group').forEach((group) => {
    const key = group.dataset.group;
    const disabled = (key === 'myorder' && !canMyOrders)
      || invState.tab === 'sets' || invState.tab === 'rivens';
    group.classList.toggle('disabled', disabled);
    group.querySelectorAll('button').forEach((btn) => {
      btn.disabled = disabled;
      btn.classList.toggle('active', invState.filters[key] === btn.dataset.value);
    });
  });
}

function invMatchesQuery(text, q) {
  return !q || String(text || '').toLowerCase().includes(q);
}

function invPassesFilters(r) {
  const f = invState.filters;
  if (f.selling === 'safe' && !(r.surplus > 0)) return false;
  if (f.result === 'owned' && !(r.resultOwned || r.resultMastered)) return false;
  if (f.result === 'unowned' && (r.resultOwned || r.resultMastered)) return false;
  if (f.copies === 'multi' && !(r.count > 1)) return false;
  if (f.copies === 'single' && r.count > 1) return false;
  if (f.vault === 'vaulted' && !r.vaulted) return false;
  if (f.vault === 'unvaulted' && r.vaulted) return false;
  if (f.myorder === 'listed' && !invState.myOrders?.has(r.slug)) return false;
  if (f.myorder === 'notlisted' && invState.myOrders?.has(r.slug)) return false;
  if (f.parttype === 'prime' && !r.prime) return false;
  if (f.parttype === 'nonprime' && r.prime) return false;
  if (f.set === 'complete' && !r.setComplete) return false;
  if (f.set === 'incomplete' && r.setComplete) return false;
  if (f.modrank === 'max' || f.modrank === 'notmax') {
    const maxRank = Number(r.maxRank) || 0;
    if ((r.tab !== 'mods' && r.tab !== 'arcanes') || maxRank <= 0) return false;
    const isMax = (Number(r.rank) || 0) >= maxRank;
    if (f.modrank === 'max' && !isMax) return false;
    if (f.modrank === 'notmax' && isMax) return false;
  }
  return true;
}

function invPriceOf(entry) {
  const priceEntry = entry?.slug ? invState.prices[entry.slug] : null;
  if (!priceEntry) return 0;
  const maxRank = Number(entry.maxRank) || 0;
  if (maxRank > 0 && priceEntry.rankPrices) {
    const own = priceEntry.rankPrices[String(Number(entry.rank) || 0)];
    if (Number(own?.minSell) > 0) return Number(own.minSell);
    const zero = priceEntry.rankPrices['0'];
    if (Number(zero?.minSell) > 0) return Number(zero.minSell);
  }
  return Number(priceEntry.minSell) || 0;
}

// ---------- 我的库存：经营助手 ----------
const INV_ASSISTANT_KEY = 'xuanluo.invAssistantCollapsed';
let invAssistantTypeFilter = 'all';
let invAssistantRankFilter = 'all';
let invAssistantMinExtra = 1;

function invAdviceCategory(record) {
  if (record.prime && record.isPart) return 'prime';
  if (record.tab === 'mods') return 'mods';
  if (record.tab === 'arcanes') return 'arcanes';
  return 'other';
}

function computeInvAssistantData() {
  const records = invState.data?.records || [];
  const minExtra = Math.max(1, Math.floor(Number(invAssistantMinExtra) || 1));
  const typeFilter = invAssistantTypeFilter || 'all';
  const rankFilter = invAssistantRankFilter || 'all';
  let value = 0;
  let priced = 0;
  let tradable = 0;
  const advice = [];
  for (const r of records) {
    if (!r.slug) continue;
    tradable += 1;
    const unit = invPriceOf(r);
    if (!(unit > 0)) continue;
    priced += 1;
    const count = Math.max(0, Number(r.count) || 0);
    value += unit * count;
    if (count <= 0) continue;
    // 至少保留 1 个（Prime 套装部件同时保留套装所需数量），只推荐真正多出来的部分
    const keep = Math.max(1, Number(r.needed) || 1);
    const extra = count - keep;
    if (extra < minExtra) continue;
    const category = invAdviceCategory(r);
    if (typeFilter !== 'all' && category !== typeFilter) continue;
    if (rankFilter !== 'all') {
      const maxRank = Number(r.maxRank) || 0;
      if ((r.tab !== 'mods' && r.tab !== 'arcanes') || maxRank <= 0) continue;
      const isMax = (Number(r.rank) || 0) >= maxRank;
      if (rankFilter === 'max' && !isMax) continue;
      if (rankFilter === 'notmax' && isMax) continue;
    }
    advice.push({
      record: r,
      unit,
      sellCount: extra,
      total: unit * extra,
      reason: r.surplus > 0 ? '多余' : '重复',
      category,
      unmasteredPart: Boolean(r.prime && r.isPart && !r.resultMastered),
    });
  }
  advice.sort((a, b) => b.total - a.total || b.unit - a.unit);
  return {
    value,
    priced,
    tradable,
    minExtra,
    unmasteredTotal: advice.filter((a) => a.unmasteredPart).length,
    advice: advice.slice(0, 60),
    adviceTotal: advice.length,
  };
}

function renderInvAssistant() {
  if (!invAssistantEl) return;
  const data = invState.data;
  if (!data) {
    invAssistantEl.hidden = true;
    return;
  }
  invAssistantEl.hidden = false;
  const s = data.summary || {};
  const stats = computeInvAssistantData();

  const priceSourceSummary = invPriceSourceSummary(invPriceSlugs(true));
  if (invAssistantSubEl) {
    if (invState.priceLoading) {
      invAssistantSubEl.textContent = '正在获取实时价格，估值与推荐会随实时价格更新…';
    } else if (invState.referenceSyncing) {
      invAssistantSubEl.textContent = '正在同步参考价快照…';
    } else {
      const srcText = priceSourceSummary.text ? `（${priceSourceSummary.text}）` : '';
      invAssistantSubEl.textContent = `按已获取的最低卖价估算${srcText}，当前覆盖 ${invFormatNumber(stats.priced)} / ${invFormatNumber(stats.tradable)} 种可交易物品`;
    }
  }

  if (invAssistantStatsEl) {
    invAssistantStatsEl.textContent = '';
    const addStat = (label, value, sub, opts = {}) => {
      const box = document.createElement('div');
      box.className = `inv-assist-stat${opts.highlight ? ' highlight' : ''}`;
      const l = document.createElement('span');
      l.textContent = label;
      const b = document.createElement('b');
      b.textContent = value;
      box.append(l, b);
      if (sub) {
        const em = document.createElement('em');
        em.textContent = sub;
        if (opts.cls) em.className = opts.cls;
        box.appendChild(em);
      }
      if (opts.title) box.title = opts.title;
      invAssistantStatsEl.appendChild(box);
    };
    addStat(
      '已估价库存价值',
      `${invFormatNumber(Math.round(stats.value))} 白金`,
      priceSourceSummary.reference > 0 ? '含参考价估算（可能滞后）' : '按实时在线最低卖价估算',
      {
        highlight: true,
        title: '按当前取到的最低卖价 × 持有数量估算：实时价来自 Warframe Market 在线订单；参考价来自 wm-reference-prices 每 4 小时快照，可能滞后。仅供参考，非实际成交价',
      },
    );
    addStat(
      '价格覆盖',
      `${invFormatNumber(stats.priced)} / ${invFormatNumber(stats.tradable)}`,
      priceSourceSummary.text || '已获取卖价的可交易种类',
      {
        title: `实时：直接查询 Warframe Market（30 分钟内有效）\n缓存：超过 30 分钟的实时查询结果\n参考：wm-reference-prices 每 4 小时快照${invReferenceAgeText() ? `（当前快照 ${invReferenceAgeText()}）` : ''}`,
      },
    );
    addStat('杜卡德总值', invFormatNumber(s.totalDucats), `可安全上架 ${invFormatNumber(s.safeToSell)} 件`);
    addStat(
      '推荐出售',
      `${invFormatNumber(stats.adviceTotal)} 项`,
      `多余 ≥ ${stats.minExtra} 个 · 库存保留至少 1 个`,
    );
  }

  if (invSellAdviceEl) {
    invSellAdviceEl.textContent = '';
    if (invAdviceHintEl) {
      invAdviceHintEl.textContent = stats.adviceTotal
        ? `共 ${stats.adviceTotal} 条${stats.unmasteredTotal ? `（含未满精通部件 ${stats.unmasteredTotal} 项）` : ''} · 库存保留至少 1 个 · 按潜在收益排序`
        : (stats.priced > 0 ? `暂无多余 ≥ ${stats.minExtra} 个的物品` : '先刷新交易价格后生成');
    }
    if (!stats.advice.length) {
      const empty = document.createElement('div');
      empty.className = 'inv-advice-empty';
      empty.textContent = stats.priced > 0
        ? `当前筛选下暂无可出售物品（至少保留 1 个，多余不少于 ${stats.minExtra} 个）`
        : '请先点击「刷新价格并估值」获取卖价';
      invSellAdviceEl.appendChild(empty);
    } else {
      for (const a of stats.advice) {
        const r = a.record;
        const row = document.createElement('div');
        row.className = 'inv-advice-item';
        const top = document.createElement('div');
        top.className = 'inv-advice-top';
        const name = document.createElement('span');
        name.className = 'inv-advice-name';
        name.textContent = r.name;
        name.title = `${r.name} · 持有 ${invFormatNumber(r.count)} · 可出售 ${invFormatNumber(a.sellCount)}（保留至少 1 个）· 单价 ${invFormatNumber(a.unit)} 白金`;
        const tag = document.createElement('span');
        tag.className = 'inv-advice-tag';
        tag.textContent = a.reason;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'inv-advice-btn';
        btn.textContent = '上架';
        btn.addEventListener('click', () => {
          openWfmCreateModal({
            slug: r.slug,
            name: r.name,
            quantity: a.sellCount,
            rank: (r.tab === 'mods' || r.tab === 'arcanes') ? r.rank : undefined,
          });
        });
        top.append(name, tag);
        if (a.unmasteredPart) {
          const flag = document.createElement('span');
          flag.className = 'inv-advice-flag';
          flag.textContent = '未满精通';
          flag.title = '该部件对应的装备尚未精通，建议至少保留一套用于制作';
          top.appendChild(flag);
        }
        top.appendChild(btn);
        const meta = document.createElement('div');
        meta.className = 'inv-advice-meta';
        const addMetric = (label, value, cls = '') => {
          const span = document.createElement('span');
          span.className = `inv-advice-metric${cls ? ` ${cls}` : ''}`;
          span.appendChild(document.createTextNode(`${label} `));
          const b = document.createElement('b');
          b.textContent = value;
          span.appendChild(b);
          meta.appendChild(span);
        };
        addMetric('单价', `${invFormatNumber(a.unit)} 白金`);
        addMetric('数量', invFormatNumber(a.sellCount));
        addMetric('合计', `${invFormatNumber(a.total)} 白金`, 'total');
        meta.lastElementChild.title = `预计 ${a.sellCount} 件 × ${invFormatNumber(a.unit)} 白金`;
        row.append(top, meta);
        invSellAdviceEl.appendChild(row);
      }
    }
  }
}

function applyInvAssistantCollapsed(collapsed) {
  invAssistantEl?.classList.toggle('collapsed', collapsed);
  if (invAssistantToggleBtn) invAssistantToggleBtn.textContent = collapsed ? '展开' : '收起';
}

try {
  applyInvAssistantCollapsed(localStorage.getItem(INV_ASSISTANT_KEY) === '1');
} catch {
  // ignore
}

invAssistantToggleBtn?.addEventListener('click', () => {
  const collapsed = !invAssistantEl?.classList.contains('collapsed');
  applyInvAssistantCollapsed(collapsed);
  try {
    localStorage.setItem(INV_ASSISTANT_KEY, collapsed ? '1' : '0');
  } catch {
    // ignore
  }
});
invAssistantRefreshBtn?.addEventListener('click', () => fetchInvPrices(true, true));
invAdviceFiltersEl?.addEventListener('click', (e) => {
  const rankBtn = e.target.closest('[data-rank]');
  if (rankBtn) {
    invAssistantRankFilter = rankBtn.dataset.rank || 'all';
    invAdviceFiltersEl.querySelectorAll('[data-rank]').forEach((b) => b.classList.toggle('active', b === rankBtn));
    renderInvAssistant();
    return;
  }
  const btn = e.target.closest('[data-type]');
  if (!btn) return;
  invAssistantTypeFilter = btn.dataset.type || 'all';
  invAdviceFiltersEl.querySelectorAll('[data-type]').forEach((b) => b.classList.toggle('active', b === btn));
  renderInvAssistant();
});
function syncInvAdviceMinExtra(normalizeInput = false) {
  const raw = invAdviceMinExtraEl ? Number(invAdviceMinExtraEl.value) : invAssistantMinExtra;
  const value = Math.max(1, Math.min(9999, Math.floor(Number.isFinite(raw) ? raw : 1)));
  invAssistantMinExtra = value;
  if (normalizeInput && invAdviceMinExtraEl) invAdviceMinExtraEl.value = String(value);
  renderInvAssistant();
}
invAdviceMinExtraEl?.addEventListener('input', () => syncInvAdviceMinExtra(false));
invAdviceMinExtraEl?.addEventListener('change', () => syncInvAdviceMinExtra(true));

function invComparePrice(a, b, desc) {
  const pa = invPriceOf(a);
  const pb = invPriceOf(b);
  if (pa > 0 || pb > 0) {
    if (!(pa > 0)) return 1;
    if (!(pb > 0)) return -1;
    return (desc ? pb - pa : pa - pb) || a.name.localeCompare(b.name, 'zh-CN');
  }
  return a.name.localeCompare(b.name, 'zh-CN');
}

function invRareRewardPrice(r) {
  const slug = r?.rareReward?.slug;
  if (!slug) return 0;
  return Number(invState.prices[slug]?.minSell) || 0;
}

function invCompareRareRewardPrice(a, b, desc) {
  const pa = invRareRewardPrice(a);
  const pb = invRareRewardPrice(b);
  if (pa > 0 || pb > 0) {
    if (!(pa > 0)) return 1;
    if (!(pb > 0)) return -1;
    return (desc ? pb - pa : pa - pb) || a.name.localeCompare(b.name, 'zh-CN');
  }
  return a.name.localeCompare(b.name, 'zh-CN');
}

function syncInvSortOptions() {
  if (!invSortEl) return;
  const isRelics = invState.tab === 'relics';
  invSortEl.querySelectorAll('option[data-relic-only]').forEach((opt) => {
    opt.hidden = !isRelics;
    opt.disabled = !isRelics;
  });
  if (!isRelics && (invState.sort === 'rare-price-desc' || invState.sort === 'rare-price-asc')) {
    invState.sort = 'name';
  }
  invSortEl.value = invState.sort;
}

function getInvFilteredRecords() {
  if (invState.tab === 'sets') return [];
  const records = invState.data?.records || [];
  const q = invState.query.trim().toLowerCase();
  const filtered = records.filter((r) => {
    if (invState.tab === 'primeparts') {
      if (!(r.prime && r.isPart && r.slug)) return false;
    } else if (invState.tab === 'tradable') {
      if (!r.slug) return false;
    } else if (invState.tab !== 'all' && r.tab !== invState.tab) return false;
    if (!invPassesFilters(r)) return false;
    if (!q) return true;
    return invMatchesQuery(r.name, q)
      || invMatchesQuery(r.enName, q)
      || invMatchesQuery(r.itemType, q)
      || invMatchesQuery(r.field, q)
      || invMatchesQuery(r.setName, q);
  });
  if (invState.sort === 'name') filtered.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  else if (invState.sort === 'price-desc') filtered.sort((a, b) => invComparePrice(a, b, true));
  else if (invState.sort === 'price-asc') filtered.sort((a, b) => invComparePrice(a, b, false));
  else if (invState.sort === 'rare-price-desc') filtered.sort((a, b) => invCompareRareRewardPrice(a, b, true));
  else if (invState.sort === 'rare-price-asc') filtered.sort((a, b) => invCompareRareRewardPrice(a, b, false));
  else if (invState.sort === 'count-desc') filtered.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
  else if (invState.sort === 'count-asc') filtered.sort((a, b) => a.count - b.count || a.name.localeCompare(b.name, 'zh-CN'));
  else if (invState.sort === 'ducats-desc') filtered.sort((a, b) => b.ducats * b.count - a.ducats * a.count || a.name.localeCompare(b.name, 'zh-CN'));
  else if (invState.sort === 'rank-desc') filtered.sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name, 'zh-CN'));
  return filtered;
}

function getInvFilteredSets() {
  const sets = invState.data?.sets || [];
  const q = invState.query.trim().toLowerCase();
  const f = invState.filters;
  const filtered = sets.filter((s) => {
    if (f.set === 'complete' && !s.complete) return false;
    if (f.set === 'incomplete' && s.complete) return false;
    if (f.vault === 'vaulted' && !s.vaulted) return false;
    if (f.vault === 'unvaulted' && s.vaulted) return false;
    return invMatchesQuery(s.name, q) || invMatchesQuery(s.enName, q)
      || s.parts.some((p) => invMatchesQuery(p.name, q));
  });
  if (invState.sort === 'name') filtered.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  else if (invState.sort === 'price-desc') filtered.sort((a, b) => invComparePrice(a, b, true));
  else if (invState.sort === 'price-asc') filtered.sort((a, b) => invComparePrice(a, b, false));
  else if (invState.sort === 'count-desc') filtered.sort((a, b) => b.owned - a.owned || a.name.localeCompare(b.name, 'zh-CN'));
  else if (invState.sort === 'count-asc') filtered.sort((a, b) => a.owned - b.owned || a.name.localeCompare(b.name, 'zh-CN'));
  return filtered;
}

// ---------- 我的库存：紫卡 ----------
const INV_RIVEN_POLARITY_ZH = {
  madurai: 'Madurai',
  vazarin: 'Vazarin',
  naramon: 'Naramon',
  unairu: 'Unairu',
  zenurik: 'Zenurik',
};
// 紫卡指纹中的词条数值范围 [0, 2^30)
const INV_RIVEN_VALUE_RANGE = 2 ** 30;
const INV_RIVEN_PHYSICAL_TAGS = new Set([
  'WeaponImpactDamageMod',
  'WeaponSlashDamageMod',
  'WeaponArmorPiercingDamageMod',
]);

function invNormalizeName(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
}

// 通过 compat（游戏内唯一名）或名称匹配 WM 裂罅武器，用于获取倾向与武器类型
function invFindRivenWeapon(riven) {
  if (!riven) return null;
  if (riven.compat) {
    const hit = wfmRivenWeapons.find((weapon) => weapon.gameRef && weapon.gameRef === riven.compat);
    if (hit) return hit;
  }
  const en = invNormalizeName(riven.weaponEnName);
  if (en) {
    const hit = wfmRivenWeapons.find((weapon) => invNormalizeName(weapon.nameEn) === en);
    if (hit) return hit;
  }
  const zh = invNormalizeName(riven.weaponName);
  if (zh) {
    const hit = wfmRivenWeapons.find((weapon) => invNormalizeName(weapon.name) === zh);
    if (hit) return hit;
  }
  return null;
}

function invRivenBaseValue(type, tag, negative, tables) {
  let base = tables[tag];
  if (!Number.isFinite(base)) return null;
  // 物理伤害词条基础数值修正（与市场实际数值对齐）
  if (INV_RIVEN_PHYSICAL_TAGS.has(tag)) {
    if (negative) base = (type === 'melee' || type === 'zaw') ? 0.02 : 0.0133;
    else if (type === 'pistol' || type === 'kitgun') base = 0.0133;
  }
  return base;
}

// 库存紫卡词条对应 WM 裂罅词条元数据（优先用 gameRef 精确匹配）
function invRivenAttrMeta(tag, type) {
  const direct = wfmRivenAttributes.find((attr) => attr.gameRef && attr.gameRef === tag);
  if (direct) return direct;
  return wfmRivenAttributes.find((attr) => rvTagForWfmAttr(attr.slug, type) === tag) || null;
}

function invRivenAttrInfo(entry, type) {
  const meta = invRivenAttrMeta(entry.tag, type);
  const rvKey = (meta && rvTagForWfmAttr(meta.slug, type)) || entry.tag;
  const label = rvLabel(rvKey, type) || meta?.name || entry.tag;
  return { tag: entry.tag, meta, rvKey, label };
}

// 解码数值转换为 WM 拍卖数值（百分比为 1 位小数，倍率/距离/时间等为 2 位小数）
function invRivenWmNumber(rvKey, raw) {
  const meta = rvStatMeta(rvKey);
  const kind = meta?.kind || 'percent';
  const value = rvDisplayNumber(rvKey, raw);
  const decimals = kind === 'percent' || kind === 'recoil' ? 1 : 2;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

// 当前词条数值与平均值（随机系数取 1）的偏高/偏低比较
function invRivenAvgHint(rvKey, raw, avgRaw) {
  const value = rvDisplayNumber(rvKey, raw);
  const avg = rvDisplayNumber(rvKey, avgRaw);
  if (!Number.isFinite(value) || !Number.isFinite(avg)) return null;
  const diff = value - avg;
  if (Math.abs(diff) < 0.05) {
    return { dir: 'even', label: '≈ 均值', title: `数值列表平均值：${avg.toFixed(1)}` };
  }
  return diff > 0
    ? { dir: 'up', label: '↑ 高于均值', title: `数值列表平均值：${avg.toFixed(1)}` }
    : { dir: 'down', label: '↓ 低于均值', title: `数值列表平均值：${avg.toFixed(1)}` };
}

function invRivenDecodeOne(entry, ctx, negative) {
  const { type, disposition, rank, buffs, curses, tables } = ctx;
  const info = invRivenAttrInfo(entry, type);
  const base = invRivenBaseValue(type, info.rvKey, negative, tables);
  const roll = Math.min(1.1, Math.max(0.9, 0.9 + 0.2 * ((Number(entry.value) || 0) / INV_RIVEN_VALUE_RANGE)));
  if (base === null) {
    return { ...info, negative, base: null, raw: 0, text: '—', wmValue: null, hint: null };
  }
  const raw = rvValue(base, {
    rank,
    buffs,
    curses,
    roll,
    negative,
    disposition,
  });
  const avgRaw = rvValue(base, {
    rank,
    buffs,
    curses,
    roll: 1,
    negative,
    disposition,
  });
  return {
    ...info,
    negative,
    base,
    raw,
    text: rvFormat(info.rvKey, raw),
    wmValue: invRivenWmNumber(info.rvKey, raw),
    hint: invRivenAvgHint(info.rvKey, raw, avgRaw),
  };
}

function invRivenDecodeAttrs(riven) {
  const weapon = invFindRivenWeapon(riven);
  let type = riven?.baseType || 'rifle';
  if (weapon) type = weapon.group === 'archgun' ? 'archgun' : (weapon.rivenType || type);
  let disposition = Number(weapon?.disposition);
  if (!Number.isFinite(disposition) || disposition <= 0) disposition = RV_DISPOSITION;
  const buffs = riven?.buffs || [];
  const curses = riven?.curses || [];
  const ctx = {
    type,
    disposition,
    rank: Number(riven?.rank) || 0,
    buffs: buffs.length,
    curses: curses.length,
    tables: rvStatsForType(type),
  };
  return {
    weapon,
    type,
    disposition,
    positives: buffs.map((entry) => invRivenDecodeOne(entry, ctx, false)),
    negatives: curses.map((entry) => invRivenDecodeOne(entry, ctx, true)),
  };
}

// Heap 算法生成排列，与 WM 创建拍卖页面的名称生成顺序保持一致
function invRivenPermutations(list) {
  const arr = list.slice();
  const len = arr.length;
  const result = [arr.slice()];
  const counters = new Array(len).fill(0);
  let i = 1;
  while (i < len) {
    if (counters[i] < i) {
      const j = i % 2 === 0 ? 0 : counters[i];
      [arr[i], arr[j]] = [arr[j], arr[i]];
      counters[i] += 1;
      i = 1;
      result.push(arr.slice());
    } else {
      counters[i] = 0;
      i += 1;
    }
  }
  return result;
}

function invRivenNameCandidates(riven) {
  const weapon = invFindRivenWeapon(riven);
  let type = riven?.baseType || 'rifle';
  if (weapon) type = weapon.group === 'archgun' ? 'archgun' : (weapon.rivenType || type);
  const positives = riven?.buffs || [];
  if (positives.length < 2 || positives.length > 3) return [];
  const slugs = positives.map((entry) => invRivenAttrMeta(entry.tag, type)?.slug || '');
  if (!slugs.length || slugs.some((slug) => !slug)) return [];
  const metaBySlug = new Map(wfmRivenAttributes.map((attr) => [attr.slug, attr]));
  const names = [];
  const seen = new Set();
  for (const perm of invRivenPermutations(slugs)) {
    const metas = perm.map((slug) => metaBySlug.get(slug) || {});
    let name = '';
    if (perm.length === 2) {
      const prefix = metas[0].prefix || '';
      const suffix = (metas[1].suffix || '').toLowerCase();
      if (prefix && suffix) name = `${prefix}${suffix}`;
    } else {
      const prefix0 = metas[0].prefix || '';
      const prefix1 = (metas[1].prefix || '').toLowerCase();
      const suffix2 = (metas[2].suffix || '').toLowerCase();
      if (prefix0 && prefix1 && suffix2) name = `${prefix0}-${prefix1}${suffix2}`;
    }
    name = name.toLowerCase();
    if (name && !seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }
  return names;
}

function getInvFilteredRivens() {
  const rivens = invState.data?.rivens || [];
  const q = invState.query.trim().toLowerCase();
  const filtered = rivens.filter((r) => {
    if (!q) return true;
    if (invMatchesQuery(r.weaponName, q) || invMatchesQuery(r.weaponEnName, q)
      || invMatchesQuery(r.modName, q)) return true;
    if (r.veiled) return false;
    const decoded = invRivenDecodeAttrs(r);
    return [...decoded.positives, ...decoded.negatives]
      .some((attr) => invMatchesQuery(attr.label, q));
  });
  const sortName = (a, b) => (a.weaponName || a.modName || '').localeCompare(b.weaponName || b.modName || '', 'zh-CN');
  if (invState.sort === 'rank-desc') {
    filtered.sort((a, b) => (Number(b.rank) || 0) - (Number(a.rank) || 0) || sortName(a, b));
  } else {
    filtered.sort(sortName);
  }
  return filtered;
}

async function openWfmRivenForInventory(riven) {
  switchView('wm');
  openWmPage('riven');
  await loadWfmRiven(false);
  const weapon = invFindRivenWeapon(riven);
  if (!weapon?.slug) {
    showToast('裂罅市场中未找到对应武器', 'error');
    return;
  }
  const input = document.getElementById('wfmRivenSearch');
  if (input) input.value = weapon.name || weapon.slug || '';
  wfmRivenFilter.query = weapon.name || weapon.slug || '';
  hideWfmRivenSuggestions();
  selectWfmRivenWeapon(weapon.slug);
}

const INV_RIVEN_LIST_POLARITY = ['madurai', 'vazarin', 'naramon'];
let invRivenListCtx = null;
let invRivenListTradeType = 'direct';
let invRivenListVisible = true;
let invRivenListBusy = false;
let invRivenListSeq = 0;

// 词条匹配键：属性 slug + 正负方向
function invRivenAttrKeySet(attrs) {
  const keys = new Set();
  for (const attr of Array.isArray(attrs) ? attrs : []) {
    if (!attr?.url_name) continue;
    keys.add(`${attr.url_name}:${attr.positive === false ? '-' : '+'}`);
  }
  return keys;
}

function invRivenPriceSummary(prices) {
  const list = prices.filter((price) => Number.isFinite(price) && price > 0).sort((a, b) => a - b);
  if (!list.length) return null;
  const mid = Math.floor(list.length / 2);
  const median = list.length % 2 ? list[mid] : Math.round((list[mid - 1] + list[mid]) / 2);
  return { count: list.length, min: list[0], median };
}

function invRivenRefPriceStats(auctions, ownKeyLabels) {
  const allPrices = [];
  const groups = new Map();
  for (const auction of auctions || []) {
    const price = getWfmRivenPrice(auction);
    if (!Number.isFinite(price) || price <= 0) continue;
    allPrices.push(price);
    if (!ownKeyLabels?.size) continue;
    const auctionKeys = invRivenAttrKeySet(auction?.item?.attributes);
    const matched = [];
    for (const key of ownKeyLabels.keys()) {
      if (auctionKeys.has(key)) matched.push(key);
    }
    if (!matched.length) continue;
    const groupKey = matched.join('|');
    let group = groups.get(groupKey);
    if (!group) {
      group = { keys: matched, prices: [] };
      groups.set(groupKey, group);
    }
    group.prices.push(price);
  }
  const similarGroups = [...groups.values()]
    .map((group) => ({
      keys: group.keys,
      labels: group.keys.map((key) => ownKeyLabels.get(key) || key),
      stat: invRivenPriceSummary(group.prices),
    }))
    .filter((group) => group.stat)
    .sort((a, b) => b.keys.length - a.keys.length || b.stat.count - a.stat.count);
  return {
    all: invRivenPriceSummary(allPrices),
    groups: similarGroups,
  };
}

async function loadInvRivenRefPrice(preview, seq) {
  const box = document.getElementById('invRivenListRef');
  if (!box) return;
  box.hidden = false;
  box.textContent = '正在获取参考价格…';
  const slug = preview.weapon.slug;
  const ownKeyLabels = new Map();
  [...preview.decoded.positives, ...preview.decoded.negatives].forEach((attr) => {
    if (!attr.meta?.slug) return;
    ownKeyLabels.set(`${attr.meta.slug}:${attr.negative ? '-' : '+'}`, attr.label);
  });
  let auctions = wfmRivenCacheFresh(slug) ? wfmRivenWeaponCache.get(slug) : null;
  try {
    if (!Array.isArray(auctions) || !auctions.length) {
      auctions = await window.api.wfmRivenAuctionSearch({
        ...wfmOrderRequestOptions(),
        weaponUrlName: slug,
        token: wfmToken || '',
      });
      if (Array.isArray(auctions)) wfmRivenCacheStore(slug, auctions.slice());
    }
  } catch (err) {
    if (seq !== invRivenListSeq) return;
    box.textContent = `参考价格获取失败：${wfmErrorText(err)}`;
    return;
  }
  if (seq !== invRivenListSeq) return;
  const stats = invRivenRefPriceStats(Array.isArray(auctions) ? auctions : [], ownKeyLabels);
  box.textContent = '';
  const buildStatText = (stat) => `最低 ${wfmFormatPlatinum(stat.min)} 白金 · 中位 ${wfmFormatPlatinum(stat.median)} 白金（${stat.count} 条）`;
  const addLine = (text, extraClass = '') => {
    const line = document.createElement('div');
    line.className = `inv-riven-refprice-line${extraClass ? ` ${extraClass}` : ''}`;
    line.textContent = text;
    line.title = text;
    box.appendChild(line);
  };
  if (!stats.groups.length) {
    addLine('相同词条：暂无匹配在售');
  } else {
    const maxGroups = 8;
    stats.groups.slice(0, maxGroups).forEach((group) => {
      addLine(`相同 ${group.keys.length} 条（${group.labels.join(' + ')}）：${buildStatText(group.stat)}`);
    });
    if (stats.groups.length > maxGroups) {
      addLine(`其余 ${stats.groups.length - maxGroups} 种词条组合已省略`, 'muted');
    }
  }
  addLine(stats.all ? `该武器全部在售：${buildStatText(stats.all)}` : '该武器全部在售：暂无在售', 'all');
}

function invBuildRivenListing(riven) {
  const decoded = invRivenDecodeAttrs(riven);
  const weapon = decoded.weapon;
  if (!weapon?.slug) return { error: '裂罅市场中未找到对应武器，无法上架' };
  if (!decoded.positives.length) return { error: '该紫卡缺少正面词条，无法上架' };
  const polarity = INV_RIVEN_LIST_POLARITY.includes(riven.polarity) ? riven.polarity : '';
  if (!polarity) return { error: '该紫卡的极性暂不支持自动上架' };
  const attrs = [];
  const unmapped = [];
  const collect = (list, positive) => list.forEach((attr) => {
    if (!attr.meta?.slug || attr.wmValue === null || !Number.isFinite(attr.wmValue)) {
      unmapped.push(attr.label);
      return;
    }
    attrs.push({ url_name: attr.meta.slug, positive, value: attr.wmValue });
  });
  collect(decoded.positives, true);
  collect(decoded.negatives, false);
  if (unmapped.length) return { error: `存在暂不支持自动填写的词条：${unmapped.join('、')}` };
  const names = invRivenNameCandidates(riven);
  if (!names.length) return { error: '无法生成裂罅 Mod 名称，请检查词条组合' };
  return {
    decoded,
    weapon,
    names,
    attrs,
    polarity,
    mastery: Math.min(16, Math.max(7, Number(riven.mr) || 8)),
    modRank: Math.min(8, Math.max(0, Number(riven.rank) || 0)),
    reRolls: Math.max(0, Number(riven.rerolls) || 0),
  };
}

function closeInvRivenListModal() {
  const modal = document.getElementById('invRivenListModal');
  if (modal) modal.classList.remove('open');
  invRivenListCtx = null;
  invRivenListBusy = false;
  invRivenListSeq += 1;
}

function syncInvRivenListTypeUi() {
  const direct = invRivenListTradeType === 'direct';
  const buyoutField = document.getElementById('invRivenListBuyoutField');
  const repField = document.getElementById('invRivenListRepField');
  if (buyoutField) buyoutField.style.display = direct ? 'none' : '';
  if (repField) repField.style.display = direct ? 'none' : '';
}

async function openInvRivenListingModal(riven) {
  if (!wfmToken) {
    showToast('请先登录 Warframe Market 账号', 'error');
    return;
  }
  if (!riven || riven.veiled) {
    showToast('未揭示的紫卡无法上架', 'error');
    return;
  }
  if (!wfmRivenLoaded) {
    await loadWfmRiven(false);
  }
  const preview = invBuildRivenListing(riven);
  if (preview.error) {
    showToast(preview.error, 'error');
    if (preview.error.includes('未找到对应武器')) {
      // 个别新武器尚未收录时回退到页面内手动发布
      await window.api?.wfmPrepareAuctionSession?.(wfmToken || '');
      openWfmAuctionEmbed();
    }
    return;
  }
  invRivenListCtx = { riven, preview };
  invRivenListTradeType = 'direct';
  invRivenListVisible = true;
  invRivenListBusy = false;

  const summary = document.getElementById('invRivenListSummary');
  if (summary) {
    summary.textContent = '';
    const weaponEl = document.createElement('div');
    weaponEl.className = 'inv-riven-weapon';
    weaponEl.textContent = riven.weaponName || preview.weapon.name || '';
    const subEl = document.createElement('div');
    subEl.className = 'inv-riven-en';
    subEl.textContent = [riven.weaponEnName, riven.modName, preview.weapon.slug].filter(Boolean).join(' · ');
    const attrs = document.createElement('div');
    attrs.className = 'inv-riven-attrs';
    [...preview.decoded.positives, ...preview.decoded.negatives].forEach((attr) => {
      const chip = document.createElement('span');
      chip.className = `inv-riven-attr ${attr.negative ? 'neg' : 'pos'}`;
      chip.textContent = `${attr.text} ${attr.label}`;
      attrs.appendChild(chip);
    });
    const meta = document.createElement('div');
    meta.className = 'inv-riven-meta';
    [
      `段位 ${preview.mastery}`,
      `等级 ${preview.modRank}`,
      `循环 ${preview.reRolls}`,
      INV_RIVEN_POLARITY_ZH[preview.polarity] || preview.polarity,
    ].forEach((text) => {
      const chip = document.createElement('span');
      chip.className = 'inv-riven-chip';
      chip.textContent = text;
      meta.appendChild(chip);
    });
    summary.append(weaponEl, subEl, attrs, meta);
  }

  const nameSelect = document.getElementById('invRivenListName');
  if (nameSelect) {
    nameSelect.textContent = '';
    preview.names.forEach((name) => {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      nameSelect.appendChild(option);
    });
  }
  const startInput = document.getElementById('invRivenListStart');
  const buyoutInput = document.getElementById('invRivenListBuyout');
  const repInput = document.getElementById('invRivenListRep');
  if (startInput) startInput.value = '';
  if (buyoutInput) buyoutInput.value = '';
  if (repInput) repInput.value = '0';
  const hint = document.getElementById('invRivenListHint');
  if (hint) hint.textContent = '已自动填入武器、词条、段位、等级、循环次数与极性，请填写价格后发布。';
  const submitBtn = document.getElementById('invRivenListSubmit');
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.textContent = '发布拍卖';
  }
  setWfmCreateSegmented('invRivenListType', invRivenListTradeType);
  setWfmCreateSegmented('invRivenListVisible', 'true');
  syncInvRivenListTypeUi();
  document.getElementById('invRivenListModal')?.classList.add('open');
  const seq = ++invRivenListSeq;
  const refBox = document.getElementById('invRivenListRef');
  if (refBox) {
    refBox.hidden = true;
    refBox.textContent = '';
  }
  loadInvRivenRefPrice(preview, seq);
}

async function submitInvRivenListing() {
  if (invRivenListBusy || !invRivenListCtx) return;
  const { preview } = invRivenListCtx;
  const hint = document.getElementById('invRivenListHint');
  const setHint = (text) => { if (hint) hint.textContent = text; };
  const startInput = document.getElementById('invRivenListStart');
  const buyoutInput = document.getElementById('invRivenListBuyout');
  const repInput = document.getElementById('invRivenListRep');
  const nameSelect = document.getElementById('invRivenListName');
  const startingPrice = Number(startInput?.value);
  if (!Number.isInteger(startingPrice) || startingPrice < 1 || startingPrice > 900000) {
    setHint('起始价必须是 1 到 900000 之间的整数');
    return;
  }
  const auction = invRivenListTradeType === 'auction';
  let buyoutPrice = startingPrice;
  let minimalReputation = 0;
  if (auction) {
    buyoutPrice = Number(buyoutInput?.value);
    if (!Number.isInteger(buyoutPrice) || buyoutPrice < 1 || buyoutPrice > 900000) {
      setHint('一口价必须是 1 到 900000 之间的整数');
      return;
    }
    if (buyoutPrice < startingPrice) {
      setHint('一口价不能低于起始价');
      return;
    }
    minimalReputation = Number(repInput?.value || 0);
    if (!Number.isInteger(minimalReputation) || minimalReputation < 0 || minimalReputation > 999999) {
      setHint('最低声望必须是 0 到 999999 之间的整数');
      return;
    }
  }
  const itemName = nameSelect?.value || preview.names[0];
  if (!preview.names.includes(itemName)) {
    setHint('请选择有效的裂罅 Mod 名称');
    return;
  }
  const payload = {
    starting_price: startingPrice,
    buyout_price: buyoutPrice,
    minimal_reputation: minimalReputation,
    visible: invRivenListVisible,
    note: '',
    item: {
      type: 'riven',
      weapon_url_name: preview.weapon.slug,
      name: itemName,
      attributes: preview.attrs,
      mastery_level: preview.mastery,
      mod_rank: preview.modRank,
      re_rolls: preview.reRolls,
      polarity: preview.polarity,
    },
  };
  const submitBtn = document.getElementById('invRivenListSubmit');
  invRivenListBusy = true;
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = '发布中…';
  }
  setHint('');
  try {
    await window.api.wfmCreateRivenAuction(payload, wfmToken, wfmOrderRequestOptions());
    closeInvRivenListModal();
    showToast('紫卡拍卖已发布', 'success');
  } catch (err) {
    invRivenListBusy = false;
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '发布拍卖';
    }
    const message = err?.message || '发布失败，请稍后重试';
    setHint(message);
    showToast(message, 'error');
  }
}

function renderInvRivenCards(filtered) {
  const frag = document.createDocumentFragment();
  for (const riven of filtered) {
    const card = document.createElement('div');
    card.className = 'inv-riven-card';

    const head = document.createElement('div');
    head.className = 'inv-riven-head';
    const title = document.createElement('div');
    title.className = 'inv-riven-title';
    const weaponEl = document.createElement('div');
    weaponEl.className = 'inv-riven-weapon';
    weaponEl.textContent = riven.veiled
      ? `${riven.modName} ×${invFormatNumber(riven.count)}`
      : (riven.weaponName || riven.modName);
    const subEl = document.createElement('div');
    subEl.className = 'inv-riven-en';
    subEl.textContent = riven.veiled
      ? '未揭示紫卡'
      : [riven.weaponEnName, riven.modName].filter(Boolean).join(' · ');
    subEl.title = subEl.textContent;
    title.append(weaponEl, subEl);
    head.appendChild(title);

    const actions = document.createElement('div');
    actions.className = 'inv-riven-actions';
    let decoded = null;
    if (!riven.veiled) {
      decoded = invRivenDecodeAttrs(riven);
      const marketBtn = document.createElement('button');
      marketBtn.type = 'button';
      marketBtn.className = 'inv-trade-btn';
      marketBtn.textContent = '裂罅市场 →';
      marketBtn.title = '在 WM 裂罅市场中查看此武器的拍卖';
      marketBtn.addEventListener('click', () => openWfmRivenForInventory(riven));
      actions.appendChild(marketBtn);
      const uploadBtn = document.createElement('button');
      uploadBtn.type = 'button';
      uploadBtn.className = 'inv-trade-btn';
      uploadBtn.textContent = '上架 →';
      uploadBtn.title = '自动填入该紫卡信息并发布拍卖';
      uploadBtn.addEventListener('click', () => openInvRivenListingModal(riven));
      actions.appendChild(uploadBtn);
    }
    head.appendChild(actions);
    card.appendChild(head);

    if (decoded) {
      const attrs = document.createElement('div');
      attrs.className = 'inv-riven-attrs';
      [...decoded.positives, ...decoded.negatives].forEach((attr, index) => {
        const isNeg = index >= decoded.positives.length;
        const line = document.createElement('span');
        line.className = `inv-riven-attr ${isNeg ? 'neg' : 'pos'}`;
        const text = document.createElement('span');
        text.className = 'inv-riven-attr-text';
        text.textContent = `${attr.text} ${attr.label}`;
        line.appendChild(text);
        if (attr.hint) {
          const hint = document.createElement('em');
          hint.className = `inv-riven-attr-hint ${attr.hint.dir}`;
          hint.textContent = attr.hint.label;
          hint.title = attr.hint.title;
          line.appendChild(hint);
        }
        line.title = text.textContent;
        attrs.appendChild(line);
      });
      if (!attrs.childElementCount) {
        const empty = document.createElement('span');
        empty.className = 'inv-riven-attr-empty';
        empty.textContent = '无词条';
        attrs.appendChild(empty);
      }
      card.appendChild(attrs);

      const meta = document.createElement('div');
      meta.className = 'inv-riven-meta';
      const parts = [
        `段位 ${riven.mr || '—'}`,
        `等级 ${riven.rank ?? 0}`,
        `循环 ${riven.rerolls ?? 0}`,
      ];
      if (riven.polarity) parts.push(INV_RIVEN_POLARITY_ZH[riven.polarity] || riven.polarity);
      parts.forEach((text) => {
        const chip = document.createElement('span');
        chip.className = 'inv-riven-chip';
        chip.textContent = text;
        meta.appendChild(chip);
      });
      card.appendChild(meta);
    }

    frag.appendChild(card);
  }
  invListEl.appendChild(frag);
}

function renderInvSetCards(filtered) {
  const frag = document.createDocumentFragment();
  const iconTasks = [];
  for (const set of filtered) {
    const card = document.createElement('div');
    card.className = 'inv-set-card';

    const head = document.createElement('div');
    head.className = 'inv-set-head';

    const iconWrap = document.createElement('div');
    iconWrap.className = 'inv-set-icon-wrap';
    const icon = document.createElement('div');
    icon.className = 'inv-set-icon';
    if (set.imageName) {
      const img = document.createElement('img');
      img.alt = set.name;
      icon.appendChild(img);
      iconTasks.push([img, { imageName: set.imageName, icon: '' }]);
    } else {
      icon.textContent = '◈';
    }
    iconWrap.appendChild(icon);

    if (set.prime) {
      const prime = document.createElement('span');
      prime.className = 'inv-set-prime';
      prime.textContent = 'PRIME';
      iconWrap.appendChild(prime);
    }
    const check = document.createElement('span');
    check.className = `inv-set-check${set.complete ? '' : ' no'}`;
    check.textContent = '✓';
    check.title = set.complete ? `已集齐，可合成 ${set.completeCopies} 套` : `已拥有 ${set.owned}/${set.total} 种部件`;
    iconWrap.appendChild(check);
    if (set.completeCopies > 0) {
      const copies = document.createElement('span');
      copies.className = 'inv-set-copies';
      copies.textContent = `×${invFormatNumber(set.completeCopies)}`;
      iconWrap.appendChild(copies);
    }
    head.appendChild(iconWrap);

    const title = document.createElement('div');
    title.className = 'inv-set-title';
    const name = document.createElement('div');
    name.className = 'inv-set-name';
    name.textContent = set.name;
    name.title = `${set.name} · ${set.enName}`;
    title.appendChild(name);
    const en = document.createElement('div');
    en.className = 'inv-set-en';
    en.textContent = set.enName;
    title.appendChild(en);
    head.appendChild(title);

    const right = document.createElement('div');
    right.className = 'inv-set-right';
    const setPriceEntry = set.slug ? invState.prices[set.slug] : null;
    const price = Number(setPriceEntry?.minSell) || 0;
    const sp = document.createElement('span');
    sp.className = `inv-set-price${price > 0 ? ' has' : ''}`;
    sp.appendChild(document.createTextNode('白金：'));
    if (price > 0) {
      const spVal = document.createElement('b');
      spVal.textContent = invFormatNumber(price);
      sp.appendChild(spVal);
    } else {
      sp.appendChild(document.createTextNode('—'));
    }
    const setPriceBadge = invPriceSourceBadge(setPriceEntry);
    if (setPriceBadge) sp.appendChild(setPriceBadge);
    sp.title = price > 0 ? invPriceSourceTitle(setPriceEntry) : '白金价格尚未获取';
    right.appendChild(sp);
    if (set.slug) {
      const trade = document.createElement('button');
      trade.type = 'button';
      trade.className = 'inv-trade-btn';
      trade.textContent = '交易 →';
      trade.title = '上架此套装订单';
      trade.addEventListener('click', () => {
        openWfmCreateModal({ slug: set.slug, name: set.name, quantity: set.completeCopies });
      });
      right.appendChild(trade);
    }
    head.appendChild(right);
    card.appendChild(head);

    const parts = document.createElement('div');
    parts.className = 'inv-set-parts-grid';
    for (const p of set.parts) {
      const tile = document.createElement('div');
      tile.className = `inv-set-part${p.count >= p.need ? ' ok' : ''}${p.count === 0 ? ' missing' : ''}`;
      const pIcon = document.createElement('div');
      pIcon.className = 'inv-set-part-icon';
      if (p.imageName) {
        const img = document.createElement('img');
        img.alt = p.name;
        pIcon.appendChild(img);
        iconTasks.push([img, { imageName: p.imageName, icon: '' }]);
      } else {
        pIcon.textContent = '◈';
      }
      tile.appendChild(pIcon);
      const cnt = document.createElement('div');
      cnt.className = 'inv-set-part-count';
      cnt.textContent = `${invFormatNumber(p.count)}/${invFormatNumber(p.need)}`;
      tile.appendChild(cnt);
      const label = document.createElement('div');
      label.className = 'inv-set-part-name';
      label.textContent = p.shortName || p.name;
      label.title = p.name;
      tile.appendChild(label);
      parts.appendChild(tile);
    }
    card.appendChild(parts);
    frag.appendChild(card);
  }
  invListEl.appendChild(frag);
  for (const [img, item] of iconTasks) applyInvIcon(img, item);
}

async function applyInvIcon(img, item) {
  if (item.imageName) img.dataset.imageName = item.imageName;
  if (item.imageName && window.api?.inventoryIcon) {
    let dataUrl = invLocalIconCache.get(item.imageName);
    if (dataUrl === undefined) {
      try {
        dataUrl = await window.api.inventoryIcon(item.imageName);
        if (dataUrl) invLocalIconCache.set(item.imageName, dataUrl);
      } catch {
        dataUrl = '';
      }
    }
    if (dataUrl) {
      img.src = dataUrl;
      return;
    }
  }
  if (item.icon) enqueueWfmImg(img, item.icon);
}

// ---------- 遗物详情弹窗 ----------
const INV_RELIC_RARITY = {
  Common: { label: '普通', cls: 'common', order: 2 },
  Uncommon: { label: '罕见', cls: 'uncommon', order: 1 },
  Rare: { label: '稀有', cls: 'rare', order: 0 },
  Legendary: { label: '传说', cls: 'rare', order: 0 },
};
let invRelicModalSeq = 0;
let invRelicModalCtx = null;

function setInvRelicPriceEl(el, entry) {
  if (!el) return;
  const price = Number(entry?.minSell) || 0;
  el.classList.toggle('has', price > 0);
  el.textContent = '';
  if (price > 0) {
    el.appendChild(document.createTextNode(`${invFormatNumber(price)} 白金`));
    const badge = invPriceSourceBadge(entry);
    if (badge) el.appendChild(badge);
    el.title = invPriceSourceTitle(entry);
  } else if (entry) {
    el.textContent = '—';
    el.title = `暂无在线卖价（${invPriceSourceTitle(entry)}）`;
  }
}

function updateInvRelicModalPrices() {
  const body = document.getElementById('invRelicBody');
  if (!body || !invRelicModalCtx) return;
  body.querySelectorAll('[data-relic-slug]').forEach((el) => {
    setInvRelicPriceEl(el, invState.prices[el.dataset.relicSlug]);
  });
}

function closeInvRelicModal() {
  document.getElementById('invRelicModal')?.classList.remove('open');
  invRelicModalSeq += 1;
  invRelicModalCtx = null;
}

async function fetchRelicRewardPrices(slugs) {
  const targets = [...new Set(slugs)].map((slug) => ({ slug, maxRank: 0 }));
  if (!targets.length || !window.api?.inventoryPrices) return;
  if (invState.priceLoading) {
    await new Promise((resolve) => {
      const timer = setInterval(() => {
        if (!invState.priceLoading) {
          clearInterval(timer);
          resolve();
        }
      }, 150);
    });
  }
  try {
    const res = await window.api.inventoryPrices(targets, false);
    if (res?.items) invState.prices = invMergePrices(invState.prices, res.items);
  } catch {
    // 获取失败时保留已有缓存价格
  }
  updateInvRelicModalPrices();
}

function renderInvRelicModal() {
  const body = document.getElementById('invRelicBody');
  if (!body || !invRelicModalCtx) return;
  const { item, info } = invRelicModalCtx;
  body.textContent = '';

  const summary = document.createElement('div');
  summary.className = 'inv-relic-summary';
  const addChip = (label, value, cls = '') => {
    const chip = document.createElement('span');
    chip.className = `inv-relic-chip${cls ? ` ${cls}` : ''}`;
    chip.appendChild(document.createTextNode(`${label}：`));
    const b = document.createElement('b');
    b.textContent = value;
    chip.appendChild(b);
    summary.appendChild(chip);
  };
  addChip('持有数量', invFormatNumber(item.count || 1));
  if (Number(item.ducats) > 0) addChip('杜卡德', invFormatNumber(item.ducats));
  addChip('状态', info.vaulted ? '已入库' : '未入库', info.vaulted ? 'vaulted' : '');
  addChip('奖励数量', `${(info.rewards || []).length} 项`);
  body.appendChild(summary);

  const list = document.createElement('div');
  list.className = 'inv-relic-list';
  const rewards = [...(info.rewards || [])].sort((a, b) => {
    const oa = INV_RELIC_RARITY[a.rarity]?.order ?? 2;
    const ob = INV_RELIC_RARITY[b.rarity]?.order ?? 2;
    return oa - ob;
  });
  const priceSlugs = [];
  for (const rw of rewards) {
    const rarity = INV_RELIC_RARITY[rw.rarity] || { label: rw.rarity || '未知', cls: 'common' };
    const row = document.createElement('div');
    row.className = 'inv-relic-row';

    const rarityEl = document.createElement('span');
    rarityEl.className = `inv-relic-rarity ${rarity.cls}`;
    rarityEl.textContent = rarity.label;
    rarityEl.title = rw.rarity || '';

    const nameWrap = document.createElement('div');
    nameWrap.className = 'inv-relic-name';
    const nameEl = document.createElement('b');
    nameEl.textContent = rw.name || '未知物品';
    nameEl.title = `${rw.name || ''}${rw.enName ? ` · ${rw.enName}` : ''}`;
    nameWrap.appendChild(nameEl);
    if (rw.enName && rw.enName !== rw.name) {
      const enEl = document.createElement('span');
      enEl.textContent = rw.enName;
      nameWrap.appendChild(enEl);
    }

    const meta = document.createElement('div');
    meta.className = 'inv-relic-meta';
    const chance = document.createElement('span');
    chance.className = 'inv-relic-chance';
    chance.textContent = `${Number(rw.chance) || 0}%`;
    meta.appendChild(chance);
    if (Number(rw.ducats) > 0) {
      const du = document.createElement('span');
      du.className = 'inv-relic-ducat';
      du.textContent = `杜卡德 ${invFormatNumber(rw.ducats)}`;
      meta.appendChild(du);
    }

    const price = document.createElement('span');
    price.className = 'inv-relic-price';
    if (rw.slug) {
      price.dataset.relicSlug = rw.slug;
      const entry = invState.prices[rw.slug];
      if (entry) {
        setInvRelicPriceEl(price, entry);
      } else {
        price.textContent = '价格获取中…';
        price.title = '正在获取在线最低卖价';
        priceSlugs.push(rw.slug);
      }
    } else {
      price.textContent = '—';
      price.title = '该物品无市场交易报价';
    }
    row.append(rarityEl, nameWrap, meta, price);
    list.appendChild(row);
  }
  body.appendChild(list);
  if (priceSlugs.length) fetchRelicRewardPrices(priceSlugs);
}

async function openInvRelicModal(item) {
  if (!item || !window.api?.inventoryRelicInfo) return;
  const modal = document.getElementById('invRelicModal');
  const titleEl = document.getElementById('invRelicTitle');
  const body = document.getElementById('invRelicBody');
  if (!modal || !body) return;
  const seq = ++invRelicModalSeq;
  invRelicModalCtx = { item, info: null };
  if (titleEl) titleEl.textContent = item.name || '遗物详情';
  body.textContent = '';
  const loading = document.createElement('div');
  loading.className = 'inv-relic-loading';
  loading.textContent = '正在读取遗物奖励…';
  body.appendChild(loading);
  modal.classList.add('open');
  let info;
  try {
    info = await window.api.inventoryRelicInfo(item.itemType);
  } catch (err) {
    if (seq !== invRelicModalSeq) return;
    loading.textContent = `读取遗物奖励失败：${err?.message || err}`;
    return;
  }
  if (seq !== invRelicModalSeq) return;
  if (!info?.ok) {
    loading.textContent = '未找到该遗物的奖励数据';
    return;
  }
  invRelicModalCtx = { item, info };
  renderInvRelicModal();
}

function renderInvCards(filtered) {
  const frag = document.createDocumentFragment();
  const iconTasks = [];
  for (const item of filtered) {
    const card = document.createElement('div');
    const rankable = item.tab === 'mods' || item.tab === 'arcanes';
    const isRelic = item.tab === 'relics';
    card.className = `${rankable ? 'inv-item inv-item-ranked' : 'inv-item'}${isRelic ? ' inv-item-clickable' : ''}`;
    if (isRelic) {
      card.title = '点击查看该遗物可获得的物品和价格';
      card.addEventListener('click', () => openInvRelicModal(item));
    }

    const icon = document.createElement('div');
    icon.className = 'inv-item-icon';
    if (item.imageName || item.icon) {
      const img = document.createElement('img');
      img.alt = item.name;
      icon.appendChild(img);
      iconTasks.push([img, item]);
    } else {
      icon.textContent = '◈';
    }
    card.appendChild(icon);

    if (item.prime) {
      const prime = document.createElement('span');
      prime.className = 'inv-item-prime';
      prime.textContent = 'PRIME';
      card.appendChild(prime);
    }

    const name = document.createElement('div');
    name.className = 'inv-item-name';
    name.textContent = item.name;
    name.title = `${item.name} · ${item.enName}`;
    card.appendChild(name);

    if (rankable) {
      const rank = document.createElement('div');
      rank.className = 'inv-item-rank';
      const rankValue = Number(item.rank) || 0;
      const maxRank = Number(item.maxRank) || 0;
      const rankKind = item.tab === 'arcanes' ? '赋能等级' : 'MOD 等级';
      rank.appendChild(document.createTextNode('等级：'));
      const rankVal = document.createElement('b');
      rankVal.textContent = maxRank > 0 ? `${rankValue} / ${maxRank}` : String(rankValue);
      rank.appendChild(rankVal);
      if (maxRank > 0 && rankValue >= maxRank) {
        rank.classList.add('max');
        const full = document.createElement('span');
        full.className = 'inv-item-rank-full';
        full.textContent = '满级';
        rank.appendChild(full);
      }
      rank.title = maxRank > 0 ? `${rankKind} ${rankValue} / ${maxRank}` : `${rankKind} ${rankValue}`;
      card.appendChild(rank);
    }

    const qty = document.createElement('div');
    qty.className = 'inv-item-qty';
    qty.appendChild(document.createTextNode(`数量：${invFormatNumber(item.count)}`));
    card.appendChild(qty);

    if (isRelic && item.rareReward) {
      const rare = item.rareReward;
      const rareRow = document.createElement('div');
      rareRow.className = 'inv-item-ducat inv-item-relic-rare';
      rareRow.title = `稀有奖励：${rare.name || '未知'}${rare.chance ? `（${rare.chance}%）` : ''}`;
      rareRow.appendChild(document.createTextNode('稀有物品价格：'));
      const rarePriceEl = document.createElement('b');
      const rareEntry = rare.slug ? invState.prices[rare.slug] : null;
      const rarePrice = Number(rareEntry?.minSell) || 0;
      if (rarePrice > 0) {
        rarePriceEl.textContent = `${invFormatNumber(rarePrice)} 白金`;
      } else if (!rare.slug || rareEntry) {
        rarePriceEl.textContent = '—';
      } else {
        rarePriceEl.textContent = '获取中…';
        rarePriceEl.classList.add('loading');
      }
      rareRow.appendChild(rarePriceEl);
      const rareBadge = invPriceSourceBadge(rareEntry);
      if (rareBadge) rareRow.appendChild(rareBadge);
      card.appendChild(rareRow);
    }

    const priceEntry = item.slug ? invState.prices[item.slug] : null;
    const itemPrice = Number(priceEntry?.minSell) || 0;
    const isRankedCard = rankable && Number(item.maxRank) > 0;
    const showItemPrice = Boolean(item.slug) && (invState.tab === 'primeparts' || invState.tab === 'arcanes' || invState.tab === 'mods'
      || itemPrice > 0 || (isRankedCard && Boolean(priceEntry)));
    if (!isRelic && (item.ducats > 0 || showItemPrice)) {
      const du = document.createElement('div');
      du.className = 'inv-item-ducat';
      if (item.ducats > 0) {
        du.appendChild(document.createTextNode('杜卡德金币：'));
        const duVal = document.createElement('b');
        duVal.textContent = invFormatNumber(item.ducats);
        du.appendChild(duVal);
      }
      if (showItemPrice) {
        const pv = document.createElement('span');
        pv.className = `inv-item-price${itemPrice > 0 ? ' has' : ''}`;
        if (isRankedCard) {
          const maxRank = Number(item.maxRank);
          const rp = priceEntry?.rankPrices || {};
          const maxPrice = Number(rp[String(maxRank)]?.minSell) || 0;
          const zeroPrice = Number(rp['0']?.minSell) || 0;
          const appendRankPrice = (label, value) => {
            if (pv.childNodes.length) pv.appendChild(document.createTextNode(' · '));
            pv.appendChild(document.createTextNode(`${label}：`));
            if (value > 0) {
              const val = document.createElement('b');
              val.textContent = invFormatNumber(value);
              pv.appendChild(val);
            } else {
              pv.appendChild(document.createTextNode('—'));
            }
            pv.appendChild(document.createTextNode(' 白金'));
          };
          pv.classList.add('inv-item-rank-prices');
          appendRankPrice('满级', maxPrice);
          appendRankPrice('0级', zeroPrice);
          pv.title = `满级 ${maxPrice > 0 ? invFormatNumber(maxPrice) : '—'} 白金 · 0级 ${zeroPrice > 0 ? invFormatNumber(zeroPrice) : '—'} 白金（在线最低卖价）`;
        } else {
          pv.appendChild(document.createTextNode('白金：'));
          if (itemPrice > 0) {
            const pvVal = document.createElement('b');
            pvVal.textContent = invFormatNumber(itemPrice);
            pv.appendChild(pvVal);
          } else {
            pv.appendChild(document.createTextNode('—'));
          }
          pv.title = itemPrice > 0
            ? `白金：${invFormatNumber(itemPrice)}（${invPriceSourceTitle(priceEntry)}）`
            : '白金价格尚未获取';
        }
        const priceBadge = invPriceSourceBadge(priceEntry);
        if (priceBadge) pv.appendChild(priceBadge);
        du.appendChild(pv);
      }
      card.appendChild(du);
    }

    const actions = document.createElement('div');
    actions.className = 'inv-item-actions';
    if (item.slug) {
      const trade = document.createElement('button');
      trade.type = 'button';
      trade.className = 'inv-trade-btn';
      trade.textContent = '交易 →';
      trade.title = '上架此物品订单';
      trade.addEventListener('click', (e) => {
        e.stopPropagation();
        openWfmCreateModal({
          slug: item.slug,
          name: item.name,
          quantity: item.count,
          rank: item.tab === 'mods' || item.tab === 'arcanes' ? item.rank : undefined,
        });
      });
      actions.appendChild(trade);
    }
    card.appendChild(actions);

    frag.appendChild(card);
  }
  invListEl.appendChild(frag);
  for (const [img, item] of iconTasks) applyInvIcon(img, item);
}

async function loadInvMyOrders() {
  if (!wfmToken || !window.api?.wfmMyOrders) {
    invState.myOrders = null;
    return;
  }
  try {
    const orders = await window.api.wfmMyOrders(wfmToken, wfmOrderRequestOptions());
    const set = new Set();
    for (const o of (Array.isArray(orders) ? orders : [])) {
      const slug = o?.item?.slug || o?.slug;
      if (slug) set.add(slug);
    }
    invState.myOrders = set;
    if (invState.filters.myorder) renderInvList();
  } catch {
    invState.myOrders = null;
  }
}

function renderInvPager(page, pageCount, total) {
  if (!invPagerEl) return;
  invPagerEl.hidden = total <= 0;
  if (invPageInfoEl) {
    invPageInfoEl.textContent = total > 0
      ? `第 ${page} / ${pageCount} 页 · 每页 ${INV_PAGE_SIZE} 项`
      : '';
  }
  if (invPrevBtn) invPrevBtn.disabled = page <= 1;
  if (invNextBtn) invNextBtn.disabled = page >= pageCount;
}

function renderInvList() {
  if (!invListEl) return;
  invListEl.className = 'inv-items';
  invListEl.textContent = '';
  const isSets = invState.tab === 'sets';
  const isRivens = invState.tab === 'rivens';
  const filtered = isSets ? getInvFilteredSets()
    : isRivens ? getInvFilteredRivens()
      : getInvFilteredRecords();
  if (invCountEl) invCountEl.textContent = `${invFormatNumber(filtered.length)} 条`;
  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const b = document.createElement('b');
    b.textContent = invState.data ? '没有匹配的库存物品' : '暂无库存数据';
    const p = document.createElement('p');
    p.textContent = invState.data ? '试试更换搜索词、分类或筛选条件。' : '点击右上角「刷新库存」读取 AlecaFrame 的库存快照。';
    empty.append(b, p);
    invListEl.appendChild(empty);
    renderInvPager(1, 1, 0);
    return;
  }

  const bounds = invPageBounds(filtered.length);
  invState.page = bounds.page;
  const pageItems = filtered.slice(bounds.start, bounds.end);
  if (isSets) {
    invListEl.className = 'inv-items inv-set-cards';
    renderInvSetCards(pageItems);
  } else if (isRivens) {
    invListEl.className = 'inv-items inv-riven-cards';
    renderInvRivenCards(pageItems);
  } else {
    renderInvCards(pageItems);
  }
  renderInvPager(bounds.page, bounds.pageCount, filtered.length);
}

function prewarmInvIcons(data) {
  if (!window.api?.inventoryIcon || !data) return;
  const names = new Set();
  for (const s of (data.sets || [])) {
    if (s.imageName) names.add(s.imageName);
    for (const p of (s.parts || [])) if (p.imageName) names.add(p.imageName);
  }
  for (const name of names) {
    if (invLocalIconCache.has(name)) continue;
    window.api.inventoryIcon(name).then((url) => {
      if (url) invLocalIconCache.set(name, url);
    }).catch(() => {});
  }
}

async function loadInventoryPage(forceRefresh, chooseFile = false) {
  if (invState.busy || !window.api?.inventoryLoad) return;
  invState.busy = true;
  if (invRefreshBtn) invRefreshBtn.disabled = true;
  document.querySelectorAll('[data-inv-import]').forEach((btn) => { btn.disabled = true; });
  try {
    const result = chooseFile
      ? await window.api.inventoryImport()
      : (forceRefresh ? await window.api.inventoryRefresh() : await window.api.inventoryLoad());
    if (result?.canceled) return;
    if (chooseFile && !result?.ok) {
      showToast(result?.error || '导入库存失败', 'error');
      return;
    }
    await updateInvStatus();
    if (!result?.ok) {
      invState.data = null;
      renderInvAssistant();
      const missingMsg = result?.error && !/尚未导入/.test(result.error)
        ? result.error
        : '未检测到 AlecaFrame 的 lastData.dat，请先安装并运行 AlecaFrame 并完成一次库存同步，或手动选择库存文件。';
      invSetNotice(result?.error || '库存数据读取失败', true);
      setInvMissingMode(true, missingMsg);
      if (forceRefresh || chooseFile) showToast(result?.error || '库存读取失败', 'error');
    } else {
      invState.data = result;
      invState.page = 1;
      setInvMissingMode(false);
      prewarmInvIcons(result);
      if (window.api?.inventoryPriceCache) {
        try {
          const cached = await window.api.inventoryPriceCache();
          if (cached?.items) invState.prices = cached.items;
          if (cached?.reference) invState.reference = cached.reference;
        } catch {
          // ignore
        }
      }
      renderInvOverview(result);
      renderInvTabs();
      renderInvFilterPanel();
      renderInvList();
      updateInvPriceInfo();
      renderInvAssistant();
      maybeFetchInvPrices(Boolean(forceRefresh || chooseFile));
      if (forceRefresh || chooseFile) {
        showToast(`库存已${chooseFile ? '导入' : '刷新'}（${invFormatNumber(result.summary.totalRecords)} 种物品）`, 'success');
      }
    }
  } catch (err) {
    invState.data = null;
    renderInvAssistant();
    invSetNotice(`库存读取异常：${err?.message || err}`, true);
    setInvMissingMode(true, `库存读取异常：${err?.message || err}`);
    if (forceRefresh) showToast(`刷新库存失败：${err?.message || err}`, 'error');
  } finally {
    invState.busy = false;
    if (invRefreshBtn) invRefreshBtn.disabled = false;
    document.querySelectorAll('[data-inv-import]').forEach((btn) => { btn.disabled = false; });
  }
}

btnInvPrices?.addEventListener('click', () => fetchInvPrices(true, true));
document.querySelectorAll('[data-inv-import]').forEach((btn) => {
  btn.addEventListener('click', () => loadInventoryPage(false, true));
});
document.querySelectorAll('[data-inv-missing-refresh]').forEach((btn) => {
  btn.addEventListener('click', () => loadInventoryPage(true));
});
document.querySelectorAll('[data-inv-missing-install]').forEach((btn) => {
  btn.addEventListener('click', () => window.api?.openExternal?.('https://www.alecaframe.com/'));
});
document.getElementById('invRelicClose')?.addEventListener('click', closeInvRelicModal);
document.getElementById('invRelicModal')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeInvRelicModal();
});
invRefreshBtn?.addEventListener('click', () => loadInventoryPage(true));
document.getElementById('btnOpenInventoryDataDir')?.addEventListener('click', () => window.api?.openDataDir?.());
btnInvFilters?.addEventListener('click', () => {
  invState.filterOpen = !invState.filterOpen;
  renderInvFilterPanel();
  if (invState.filterOpen) loadInvMyOrders();
});
btnInvCloseFilters?.addEventListener('click', () => {
  invState.filterOpen = false;
  renderInvFilterPanel();
});
btnInvResetFilters?.addEventListener('click', () => {
  invState.filters = {};
  invState.page = 1;
  renderInvFilterPanel();
  renderInvList();
  updateInvPriceInfo();
});
invFilterPanelEl?.addEventListener('click', (e) => {
  const btn = e.target.closest('.inv-filter-opts button');
  if (!btn || btn.disabled) return;
  const group = btn.closest('.inv-filter-group');
  if (!group) return;
  const key = group.dataset.group;
  if (invState.filters[key] === btn.dataset.value) delete invState.filters[key];
  else invState.filters[key] = btn.dataset.value;
  invState.page = 1;
  renderInvFilterPanel();
  renderInvList();
  updateInvPriceInfo();
});
invSearchEl?.addEventListener('input', () => {
  invState.query = invSearchEl.value || '';
  invState.page = 1;
  renderInvList();
  updateInvPriceInfo();
});
invSortEl?.addEventListener('change', () => {
  invState.sort = invSortEl.value || 'name';
  invState.page = 1;
  renderInvList();
  updateInvPriceInfo();
});
function gotoInvPage(page) {
  invState.page = Math.max(1, Number(page) || 1);
  renderInvList();
  if (invListEl) invListEl.scrollTop = 0;
  updateInvPriceInfo();
}
invPrevBtn?.addEventListener('click', () => gotoInvPage(invState.page - 1));
invNextBtn?.addEventListener('click', () => gotoInvPage(invState.page + 1));

// ---------- 启动 ----------
window.addEventListener('resize', () => {
  moveIndicator();
  scheduleMasonryLayout();
});
window.addEventListener('load', async () => {
  switchView('home');
  moveIndicator();
  await loadTerms();
  await loadFissureMissionTypes();
  await Promise.all([
    loadNews(),
    loadEvents(),
    loadAlerts(),
    loadSortie(),
    loadArchonHunt(),
    loadVoidTrader(),
    loadVaultTrader(),
    loadArbitration(),
    loadMiscData(),
    loadWeaponStores(),
  ]);
  markRefreshed();
  setInterval(tickCountdowns, 1000);
  setInterval(refreshAll, AUTO_REFRESH_MS);
  // 后台预拉取 WM 物品库与裂罅数据，避免切到 WM 页面时等待
  preloadWfmData();
});
