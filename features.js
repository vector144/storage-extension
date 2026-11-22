// Feature layer on top of popup.js: preferences (pins, watches, settings),
// search/sort/size toolbar, item menu, live updates, keyboard shortcuts,
// snapshot import/compare, JWT expiry, and side panel mode.
//
// Loaded after popup.js; popup.js calls initFeatures() on startup and the
// helpers below from render()/createItemHTML().

const FEATURE_DEFAULT_SETTINGS = {
  recordHistory: true,
  recordValues: true,
  recordCookies: true,
  historyLimit: 100,
  siteFilter: '',
  blurValues: false,
  liveUpdates: true
};

const prefs = {
  pins: {},       // { "<origin or host>::<area>": [keys] }
  watches: [],    // [{ area, key, origin } | { area: 'cookies', key, host }]
  settings: { ...FEATURE_DEFAULT_SETTINGS }
};

// True in the toolbar popup; false in the side panel (or a full tab).
const IS_POPUP = (() => {
  try {
    return chrome.extension.getViews({ type: 'popup' }).includes(window);
  } catch (e) {
    return true;
  }
})();

function closePopup() {
  if (IS_POPUP) window.close();
}

async function initFeatures() {
  const data = await chrome.storage.local.get(['pinnedKeys', 'watchedKeys', 'settings']);
  prefs.pins = data.pinnedKeys || {};
  prefs.watches = data.watchedKeys || [];
  prefs.settings = { ...FEATURE_DEFAULT_SETTINGS, ...(data.settings || {}) };

  // The popup and side panel can be open together; keep both in sync.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    let changed = false;
    if (changes.pinnedKeys) { prefs.pins = changes.pinnedKeys.newValue || {}; changed = true; }
    if (changes.watchedKeys) { prefs.watches = changes.watchedKeys.newValue || []; changed = true; }
    if (changes.settings) {
      prefs.settings = { ...FEATURE_DEFAULT_SETTINGS, ...(changes.settings.newValue || {}) };
      applyBlurSetting();
      changed = true;
    }
    if (changed && DATA_TABS.includes(currentState.activeTab)) render();
  });

  applyBlurSetting();
  setupItemMenu();
  setupShortcuts();
  setupLiveUpdates();
  setupSettingsModal();
  setupImportModal();
  setupCompareModal();
  setupSidePanel();
  setupMiscButtons();

  // Opening the extension acknowledges any "watched key changed" badge on this tab.
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) chrome.action.setBadgeText({ tabId: tabs[0].id, text: '' }).catch(() => {});
  });
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function currentOrigin() {
  try { return new URL(currentState.currentUrl).origin; } catch (e) { return ''; }
}

function currentHost() {
  try { return new URL(currentState.currentUrl).hostname; } catch (e) { return ''; }
}

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 2200);
}

function copyText(text, message = 'Copied to clipboard') {
  navigator.clipboard.writeText(text).then(
    () => showToast(message),
    () => showAlert('Could not access the clipboard.')
  );
}

function requireDataTab() {
  if (DATA_TABS.includes(currentState.activeTab)) return true;
  showToast('This action works on the Local, Session and Cookies tabs.');
  return false;
}

function truncate(text, max = 80) {
  const s = String(text ?? '');
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

// ---------------------------------------------------------------------------
// Sizes
// ---------------------------------------------------------------------------

const utf8 = new TextEncoder();

// Web Storage counts UTF-16 code units (2 bytes each); cookies are sent as bytes.
function itemBytes(item) {
  if (item.isCookie) return utf8.encode(`${item.key}=${item.value}`).length;
  return (String(item.key).length + String(item.value ?? '').length) * 2;
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

// Chrome allows about 5 million characters per origin for localStorage, and the
// same per tab for sessionStorage (10 MB as UTF-16).
const STORAGE_QUOTA_BYTES = 10 * 1024 * 1024;
const COOKIE_MAX_BYTES = 4096;

function updateSizeSummary(items) {
  const el = document.getElementById('sizeSummary');
  if (!el) return;
  if (!DATA_TABS.includes(currentState.activeTab)) {
    el.style.display = 'none';
    return;
  }
  el.style.display = 'flex';

  const total = items.reduce((sum, i) => sum + itemBytes(i), 0);
  const shown = items.filter(matchesSearch).length;
  const countText = currentState.searchTerm && shown !== items.length
    ? `${shown} of ${items.length}`
    : `${items.length}`;
  const live = prefs.settings.liveUpdates ? `<span class="live-dot" title="The list updates by itself when the page changes storage">Live</span>` : '';

  if (currentState.activeTab === 'cookies') {
    const oversized = items.filter(i => itemBytes(i) > COOKIE_MAX_BYTES).length;
    el.innerHTML = `
      <span>${countText} cookie${items.length === 1 ? '' : 's'} · ${formatBytes(total)}</span>
      ${oversized ? `<span class="size-warn" title="Browsers reject cookies over 4 KB">${oversized} over 4 KB</span>` : ''}
      ${live}`;
    return;
  }

  const pct = Math.min(100, (total / STORAGE_QUOTA_BYTES) * 100);
  const pctText = pct < 0.1 && total > 0 ? '<0.1' : pct.toFixed(pct < 10 ? 1 : 0);
  el.innerHTML = `
    <span>${countText} key${items.length === 1 ? '' : 's'} · ${formatBytes(total)}</span>
    <span class="quota" title="Chrome allows about 5 million characters (10 MB as UTF-16) per origin">
      <span class="quota-bar"><span style="width: ${Math.max(pct, total ? 1 : 0)}%;${pct > 80 ? ' background: #ef4444;' : ''}"></span></span>
      ${pctText}% of quota
    </span>
    ${live}`;
}

// ---------------------------------------------------------------------------
// Search and order
// ---------------------------------------------------------------------------

// Plain, case-insensitive search over keys and values.
function matchesSearch(item) {
  const term = currentState.searchTerm;
  if (!term) return true;
  return String(item.key).toLowerCase().includes(term) ||
    String(item.value ?? '').toLowerCase().includes(term);
}

// Original order, with pinned items first.
function sortItems(items) {
  return items.filter(isPinned).concat(items.filter(i => !isPinned(i)));
}

function updateListToolbar() {
  if (!DATA_TABS.includes(currentState.activeTab)) {
    const summary = document.getElementById('sizeSummary');
    if (summary) summary.style.display = 'none';
  }
  const placeholder = {
    indexedDB: 'Search databases, stores or records...',
    profiles: 'Search snapshots...'
  }[currentState.activeTab] || 'Search keys or values...';
  document.getElementById('searchInput').placeholder = placeholder;
}

// ---------------------------------------------------------------------------
// Pins and watches
// ---------------------------------------------------------------------------

function pinBucket(area) {
  return `${area === 'cookies' ? currentHost() : currentOrigin()}::${area}`;
}

function isPinned(item) {
  return (prefs.pins[pinBucket(item.area)] || []).includes(item.key);
}

function togglePin(item) {
  const bucket = pinBucket(item.area);
  const list = new Set(prefs.pins[bucket] || []);
  if (list.has(item.key)) list.delete(item.key);
  else list.add(item.key);
  if (list.size) prefs.pins[bucket] = Array.from(list);
  else delete prefs.pins[bucket];
  chrome.storage.local.set({ pinnedKeys: prefs.pins });
  render();
}

function watchEntryFor(item) {
  if (item.isCookie) {
    return { area: 'cookies', key: item.key, host: String(item.raw.domain).replace(/^\./, '') };
  }
  return { area: item.area, key: item.key, origin: currentOrigin() };
}

function sameWatch(a, b) {
  return a.area === b.area && a.key === b.key && (a.origin || '') === (b.origin || '') && (a.host || '') === (b.host || '');
}

function isWatched(item) {
  const entry = watchEntryFor(item);
  return prefs.watches.some(w => sameWatch(w, entry));
}

function toggleWatch(item) {
  const entry = watchEntryFor(item);
  if (prefs.watches.some(w => sameWatch(w, entry))) {
    prefs.watches = prefs.watches.filter(w => !sameWatch(w, entry));
    showToast(`Stopped watching "${truncate(item.key, 40)}"`);
  } else {
    prefs.watches = prefs.watches.concat(entry);
    showToast(`Watching "${truncate(item.key, 40)}": you'll get a notification when it changes`);
  }
  chrome.storage.local.set({ watchedKeys: prefs.watches });
  render();
}

// ---------------------------------------------------------------------------
// Copy as code
// ---------------------------------------------------------------------------

function itemAsCode(item) {
  if (!item.isCookie) {
    return `${item.area}.setItem(${JSON.stringify(item.key)}, ${JSON.stringify(String(item.value ?? ''))});`;
  }
  const c = item.raw;
  const parts = [`${c.name}=${c.value}`, `path=${c.path || '/'}`];
  if (!c.hostOnly && c.domain) parts.push(`domain=${c.domain.replace(/^\./, '')}`);
  if (c.expirationDate && !c.session) parts.push(`expires=${new Date(c.expirationDate * 1000).toUTCString()}`);
  if (c.secure) parts.push('secure');
  const sameSite = { no_restriction: 'None', lax: 'Lax', strict: 'Strict' }[c.sameSite];
  if (sameSite) parts.push(`samesite=${sameSite}`);
  if (c.partitionKey) parts.push('partitioned');
  let code = `document.cookie = ${JSON.stringify(parts.join('; '))};`;
  if (c.httpOnly) {
    code += `\n// Note: this cookie is HttpOnly, so page JavaScript can't set it. Send it as a Set-Cookie header instead:\n// Set-Cookie: ${parts.join('; ')}; HttpOnly`;
  }
  return code;
}

// ---------------------------------------------------------------------------
// Item "more" menu
// ---------------------------------------------------------------------------

function setupItemMenu() {
  document.addEventListener('click', (e) => {
    const menu = document.getElementById('itemMenu');
    if (menu.classList.contains('show') && !menu.contains(e.target)) closeItemMenu();
  });
  document.getElementById('content-wrapper').addEventListener('scroll', closeItemMenu);
}

function closeItemMenu() {
  const menu = document.getElementById('itemMenu');
  if (menu) menu.classList.remove('show');
}

function openItemMenu(anchor, item) {
  const menu = document.getElementById('itemMenu');
  const options = [
    { label: isPinned(item) ? 'Unpin' : 'Pin to top', run: () => togglePin(item) },
    { label: isWatched(item) ? 'Stop watching' : 'Watch for changes', run: () => toggleWatch(item) },
    { label: 'Copy as code', run: () => copyText(itemAsCode(item), 'Code copied') },
    { label: item.isCookie ? 'Copy cookie name' : 'Copy key', run: () => copyText(item.key, 'Key copied') }
  ];
  menu.innerHTML = options.map((o, i) => `<button type="button" data-i="${i}">${escapeHtml(o.label)}</button>`).join('');
  menu.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeItemMenu();
      options[Number(btn.dataset.i)].run();
    });
  });

  menu.classList.add('show');
  const rect = anchor.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();
  let top = rect.bottom + 4;
  if (top + menuRect.height > window.innerHeight - 8) top = rect.top - menuRect.height - 4;
  const left = Math.max(8, Math.min(rect.right - menuRect.width, window.innerWidth - menuRect.width - 8));
  menu.style.top = `${Math.max(8, top)}px`;
  menu.style.left = `${left}px`;
  menu.querySelector('button').focus();
}

// ---------------------------------------------------------------------------
// JWT expiry
// ---------------------------------------------------------------------------

function humanDuration(ms) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d`;
}

function jwtStatus(token) {
  const decoded = decodeJWT(token);
  if (!decoded || typeof decoded.payload.exp !== 'number') return { label: 'no expiry', cls: 'jwt-none' };
  const ms = decoded.payload.exp * 1000 - Date.now();
  if (ms <= 0) return { label: `expired ${humanDuration(-ms)} ago`, cls: 'jwt-expired' };
  if (ms < 5 * 60 * 1000) return { label: `expires in ${humanDuration(ms)}`, cls: 'jwt-soon' };
  return { label: `expires in ${humanDuration(ms)}`, cls: 'jwt-ok' };
}

let jwtCountdownTimer = null;

// Live countdown in the JWT dialog, plus issued-at / not-before times.
function startJwtCountdown(payload) {
  stopJwtCountdown();
  const el = document.getElementById('jwtExpiryInfo');
  const extra = [];
  if (typeof payload.iat === 'number') extra.push(`Issued: ${new Date(payload.iat * 1000).toLocaleString()}`);
  if (typeof payload.nbf === 'number') extra.push(`Not before: ${new Date(payload.nbf * 1000).toLocaleString()}`);

  const tick = () => {
    if (typeof payload.exp !== 'number') {
      el.style.color = 'var(--text-muted)';
      el.textContent = ['Token has no expiration (exp) claim.', ...extra].join('\n');
      return;
    }
    const expDate = new Date(payload.exp * 1000);
    const ms = expDate - Date.now();
    let status;
    if (ms <= 0) {
      el.style.color = '#ef4444';
      status = `EXPIRED ${humanDuration(-ms)} ago`;
    } else {
      el.style.color = ms < 5 * 60 * 1000 ? '#d97706' : '#10b981';
      const s = Math.floor(ms / 1000);
      const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
      const clock = `${hh ? hh + 'h ' : ''}${mm}m ${String(ss).padStart(2, '0')}s`;
      status = `${ms < 5 * 60 * 1000 ? 'EXPIRING SOON' : 'ACTIVE'}: expires in ${clock}`;
    }
    el.textContent = [`Expires: ${expDate.toLocaleString()} (${status})`, ...extra].join('\n');
  };
  tick();
  jwtCountdownTimer = setInterval(tick, 1000);
}

function stopJwtCountdown() {
  clearInterval(jwtCountdownTimer);
  jwtCountdownTimer = null;
}

// ---------------------------------------------------------------------------
// Live updates
// ---------------------------------------------------------------------------

let liveTimer = null;

function setupLiveUpdates() {
  // Content scripts report every storage change with runtime.sendMessage, which
  // reaches all extension pages, including this one.
  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (msg.action !== 'logChange' || !sender.tab || sender.tab.id !== currentState.tabId) return;
    if (!prefs.settings.liveUpdates) return;
    if (msg.key && currentState.activeTab === msg.source) markFlash(msg.key);
    if (currentState.activeTab === msg.source || currentState.activeTab === 'history') scheduleLiveRefresh();
  });

  chrome.cookies.onChanged.addListener(({ cookie, removed }) => {
    if (!prefs.settings.liveUpdates) return;
    if (!['cookies', 'history'].includes(currentState.activeTab)) return;
    const host = currentHost();
    const d = String(cookie.domain).replace(/^\./, '');
    const related = host === d || host.endsWith('.' + d);
    if (!related) return;
    if (!removed) markFlash(cookieId(cookie));
    scheduleLiveRefresh();
  });
}

function markFlash(id) {
  currentState.flashKeys.add(id);
  clearTimeout(markFlash.timer);
  markFlash.timer = setTimeout(() => {
    currentState.flashKeys.clear();
    document.querySelectorAll('.storage-item.flash').forEach(el => el.classList.remove('flash'));
  }, 1800);
}

function isUserBusy() {
  return !!document.querySelector('.modal.show') ||
    document.getElementById('itemMenu').classList.contains('show') ||
    !!document.querySelector('.json-edit-input');
}

function scheduleLiveRefresh() {
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => {
    // Don't re-render under an open dialog or menu; try again shortly.
    if (isUserBusy()) {
      scheduleLiveRefresh();
      return;
    }
    loadData({ silent: true });
  }, 400);
}

// ---------------------------------------------------------------------------
// Keyboard shortcuts
// ---------------------------------------------------------------------------

const TAB_ORDER = ['localStorage', 'sessionStorage', 'cookies', 'indexedDB', 'history', 'profiles'];

const SHORTCUTS_HELP = [
  '/  or  Ctrl+F    Focus search',
  'Esc              Close dialog / menu, or clear search',
  'Ctrl+Enter       Save / confirm the open dialog',
  '1 – 6            Switch tabs',
  'R                Refresh',
  'N                Add new item',
  '?                Show this help'
].join('\n');

function closeTopModal(modal) {
  if (modal.id === 'jsonTreeModal') { closeJsonTreeModal(); return; }
  if (modal.id === 'jwtModal') { closeJwtModal(); return; }
  const btn = modal.querySelector('[id^="cancel"], [id^="close"], #confirmCancelBtn, #alertOk');
  if (btn) btn.click();
  else modal.classList.remove('show');
}

function setupShortcuts() {
  document.addEventListener('keydown', (e) => {
    const target = e.target;
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable;
    const modals = Array.from(document.querySelectorAll('.modal.show'));
    const topModal = modals[modals.length - 1];
    const mod = e.ctrlKey || e.metaKey;

    if (e.key === 'Escape') {
      if (document.getElementById('itemMenu').classList.contains('show')) {
        closeItemMenu();
      } else if (topModal) {
        closeTopModal(topModal);
      } else if (target.id === 'searchInput' && target.value) {
        target.value = '';
        target.dispatchEvent(new Event('input'));
      } else {
        return;
      }
      e.preventDefault();
      return;
    }

    if (mod && e.key === 'Enter' && topModal) {
      const primary = topModal.querySelector('.modal-actions button.primary:not([disabled])');
      if (primary) {
        e.preventDefault();
        primary.click();
      }
      return;
    }

    if (mod && e.key.toLowerCase() === 'f' && !topModal) {
      e.preventDefault();
      document.getElementById('searchInput').focus();
      return;
    }

    if (typing || topModal || mod || e.altKey) return;

    if (e.key === '/') {
      e.preventDefault();
      document.getElementById('searchInput').focus();
    } else if (/^[1-6]$/.test(e.key)) {
      switchTab(TAB_ORDER[Number(e.key) - 1]);
    } else if (e.key.toLowerCase() === 'r') {
      loadData();
    } else if (e.key.toLowerCase() === 'n') {
      openAddModal();
    } else if (e.key === '?') {
      showAlert(SHORTCUTS_HELP, 'Keyboard shortcuts');
    }
  });
}

// ---------------------------------------------------------------------------
// Settings (history privacy, display)
// ---------------------------------------------------------------------------

function applyBlurSetting() {
  document.body.classList.toggle('blur-values', !!prefs.settings.blurValues);
}

function setupSettingsModal() {
  document.getElementById('settingsBtn').addEventListener('click', openSettingsModal);
  document.getElementById('cancelSettings').addEventListener('click', () => {
    document.getElementById('settingsModal').classList.remove('show');
  });
  document.getElementById('saveSettings').addEventListener('click', saveSettings);
  document.getElementById('clearWatchesBtn').addEventListener('click', () => {
    prefs.watches = [];
    chrome.storage.local.set({ watchedKeys: [] });
    updateWatchCount();
    render();
  });
  document.getElementById('clearPinsBtn').addEventListener('click', () => {
    prefs.pins = {};
    chrome.storage.local.set({ pinnedKeys: {} });
    updateWatchCount();
    render();
  });
  document.getElementById('setRecordHistory').addEventListener('change', syncSettingsDisabled);
}

function syncSettingsDisabled() {
  const on = document.getElementById('setRecordHistory').checked;
  ['setRecordValues', 'setRecordCookies', 'setHistoryLimit', 'setSiteFilter'].forEach(id => {
    document.getElementById(id).disabled = !on;
  });
}

function updateWatchCount() {
  const pinCount = Object.values(prefs.pins).reduce((n, list) => n + list.length, 0);
  document.getElementById('watchCount').textContent =
    `${prefs.watches.length} watched key${prefs.watches.length === 1 ? '' : 's'}, ${pinCount} pinned`;
}

function openSettingsModal() {
  const s = prefs.settings;
  document.getElementById('setRecordHistory').checked = s.recordHistory;
  document.getElementById('setRecordValues').checked = s.recordValues;
  document.getElementById('setRecordCookies').checked = s.recordCookies;
  document.getElementById('setHistoryLimit').value = String(s.historyLimit);
  document.getElementById('setSiteFilter').value = s.siteFilter || '';
  document.getElementById('setBlurValues').checked = s.blurValues;
  document.getElementById('setLiveUpdates').checked = s.liveUpdates;
  syncSettingsDisabled();
  updateWatchCount();
  document.getElementById('settingsModal').classList.add('show');
}

function saveSettings() {
  prefs.settings = {
    ...prefs.settings,
    recordHistory: document.getElementById('setRecordHistory').checked,
    recordValues: document.getElementById('setRecordValues').checked,
    recordCookies: document.getElementById('setRecordCookies').checked,
    historyLimit: Number(document.getElementById('setHistoryLimit').value) || 100,
    siteFilter: document.getElementById('setSiteFilter').value.trim(),
    blurValues: document.getElementById('setBlurValues').checked,
    liveUpdates: document.getElementById('setLiveUpdates').checked
  };
  chrome.storage.local.set({ settings: prefs.settings }, () => {
    document.getElementById('settingsModal').classList.remove('show');
    applyBlurSetting();
    showToast('Settings saved');
    render();
  });
}

// ---------------------------------------------------------------------------
// Snapshot diff, compare and import
// ---------------------------------------------------------------------------

// Read the active page's storage and cookies right now.
function fetchLiveState(callback) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab) { callback({ localStorage: {}, sessionStorage: {}, cookies: [], error: 'No active tab' }); return; }
    getPageStorage(tab.id, (err, response) => {
      getPageCookies(tab.url, (cookies) => {
        callback({
          localStorage: (response && response.localStorage) || {},
          sessionStorage: (response && response.sessionStorage) || {},
          cookies,
          error: err || null
        });
      });
    });
  });
}

function diffMaps(from = {}, to = {}) {
  const added = [], removed = [], changed = [];
  let same = 0;
  Object.keys(to).forEach(k => {
    if (!(k in from)) added.push({ key: k, to: to[k] });
    else if (String(from[k]) !== String(to[k])) changed.push({ key: k, from: from[k], to: to[k] });
    else same++;
  });
  Object.keys(from).forEach(k => {
    if (!(k in to)) removed.push({ key: k, from: from[k] });
  });
  return { added, removed, changed, same };
}

function cookieMap(cookies = []) {
  const map = {};
  cookies.forEach(c => { map[`${c.name} (${String(c.domain || '').replace(/^\./, '')}${c.path || '/'})`] = c.value; });
  return map;
}

// Changes needed to go from snapshot/state `from` to `to`.
function diffSnapshots(from, to) {
  return {
    localStorage: diffMaps(from.localStorage, to.localStorage),
    sessionStorage: diffMaps(from.sessionStorage, to.sessionStorage),
    cookies: diffMaps(cookieMap(from.cookies), cookieMap(to.cookies)),
    error: from.error || to.error || null
  };
}

function renderDiffHTML(diff, options = {}) {
  const areas = [['localStorage', 'Local storage'], ['sessionStorage', 'Session storage'], ['cookies', 'Cookies']];
  let total = 0;
  let html = '<div class="diff-view">';
  if (diff.error) {
    html += `<div class="diff-note">Couldn't read this page's storage (${escapeHtml(truncate(diff.error, 80))}), so it is treated as empty.</div>`;
  }
  areas.forEach(([area, label]) => {
    const d = diff[area];
    const keptRemovals = area === 'cookies' && options.cookieRemovalsKept;
    const count = d.added.length + d.changed.length + d.removed.length;
    total += d.added.length + d.changed.length + (keptRemovals ? 0 : d.removed.length);
    if (!count) return;
    html += `<div class="diff-area"><div class="diff-title">${label}
      <span class="diff-counts">
        ${d.added.length ? `<span class="diff-add">+${d.added.length}</span>` : ''}
        ${d.changed.length ? `<span class="diff-change">~${d.changed.length}</span>` : ''}
        ${d.removed.length ? `<span class="diff-remove">−${d.removed.length}</span>` : ''}
        ${d.same ? `<span class="diff-same">${d.same} same</span>` : ''}
      </span></div>`;
    d.added.forEach(r => {
      html += `<div class="diff-row diff-add"><b>+ ${escapeHtml(truncate(r.key, 50))}</b> <span>${escapeHtml(truncate(r.to, 60))}</span></div>`;
    });
    d.changed.forEach(r => {
      html += `<div class="diff-row diff-change"><b>~ ${escapeHtml(truncate(r.key, 50))}</b> <span>${escapeHtml(truncate(r.from, 40))} → ${escapeHtml(truncate(r.to, 40))}</span></div>`;
    });
    d.removed.forEach(r => {
      html += `<div class="diff-row ${keptRemovals ? 'diff-same' : 'diff-remove'}"><b>${keptRemovals ? '=' : '−'} ${escapeHtml(truncate(r.key, 50))}</b> <span>${keptRemovals ? 'kept (not in snapshot)' : escapeHtml(truncate(r.from, 60))}</span></div>`;
    });
    html += '</div>';
  });
  if (!total) html += `<div class="diff-note">No differences: ${escapeHtml(options.rightLabel || 'the target')} matches ${escapeHtml(options.leftLabel || 'the source')}.</div>`;
  html += '</div>';
  return html;
}

let compareBaseId = null;

function setupCompareModal() {
  document.getElementById('closeCompare').addEventListener('click', () => {
    document.getElementById('compareModal').classList.remove('show');
  });
  document.getElementById('compareTarget').addEventListener('change', renderCompare);
}

function openCompareModal(profileId) {
  const base = currentState.profiles.find(p => p.id === profileId);
  if (!base) return;
  compareBaseId = profileId;
  document.getElementById('compareBaseName').textContent = base.name;
  const select = document.getElementById('compareTarget');
  select.innerHTML = `<option value="__page__">Current page</option>` +
    currentState.profiles
      .filter(p => p.id !== profileId)
      .map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
      .join('');
  document.getElementById('compareModal').classList.add('show');
  renderCompare();
}

function renderCompare() {
  const base = currentState.profiles.find(p => p.id === compareBaseId);
  if (!base) return;
  const body = document.getElementById('compareBody');
  const targetId = document.getElementById('compareTarget').value;
  if (targetId === '__page__') {
    body.innerHTML = '<div class="diff-note">Reading the current page...</div>';
    fetchLiveState((live) => {
      body.innerHTML = renderDiffHTML(diffSnapshots(base, live), { leftLabel: base.name, rightLabel: 'the current page' });
    });
    return;
  }
  const target = currentState.profiles.find(p => p.id === targetId);
  if (target) body.innerHTML = renderDiffHTML(diffSnapshots(base, target), { leftLabel: base.name, rightLabel: target.name });
}

function setupImportModal() {
  const input = document.getElementById('importProfilesInput');
  document.getElementById('cancelImportProfiles').addEventListener('click', () => {
    document.getElementById('importProfilesModal').classList.remove('show');
  });
  document.getElementById('confirmImportProfiles').addEventListener('click', confirmImportProfiles);
  input.addEventListener('input', validateImportInput);
  document.getElementById('importProfilesFileBtn').addEventListener('click', () => {
    document.getElementById('importProfilesFile').click();
  });
  document.getElementById('importProfilesFile').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    file.text().then(text => {
      input.value = text;
      validateImportInput();
    });
    e.target.value = '';
  });
}

function openImportProfilesModal() {
  document.getElementById('importProfilesInput').value = '';
  validateImportInput();
  document.getElementById('importProfilesModal').classList.add('show');
  document.getElementById('importProfilesInput').focus();
}

function isStringMap(obj) {
  return obj && typeof obj === 'object' && !Array.isArray(obj);
}

// Accepts one exported profile, an "Export All" array, or old-format snapshots.
function parseImportedProfiles(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return { error: 'Not valid JSON.' };
  }
  const list = Array.isArray(parsed) ? parsed : [parsed];
  const profiles = [];
  for (const raw of list) {
    const p = normalizeProfile(raw);
    if (!p || typeof p.name !== 'string' || !p.name.trim()) return { error: 'Every snapshot needs a "name".' };
    if (p.localStorage && !isStringMap(p.localStorage)) return { error: `"${p.name}": localStorage must be an object.` };
    if (p.sessionStorage && !isStringMap(p.sessionStorage)) return { error: `"${p.name}": sessionStorage must be an object.` };
    if (p.cookies && !Array.isArray(p.cookies)) return { error: `"${p.name}": cookies must be an array.` };
    const toStrings = (obj = {}) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
    profiles.push({
      id: p.id ? String(p.id) : '',
      name: p.name.trim().slice(0, 60),
      host: typeof p.host === 'string' ? p.host : '',
      created: Number(p.created) || Date.now(),
      localStorage: toStrings(p.localStorage),
      sessionStorage: toStrings(p.sessionStorage),
      cookies: (p.cookies || []).filter(c => c && typeof c.name === 'string').map(c => ({ ...c, value: String(c.value ?? '') }))
    });
  }
  if (!profiles.length) return { error: 'No snapshots found.' };
  return { profiles };
}

function validateImportInput() {
  const text = document.getElementById('importProfilesInput').value.trim();
  const msg = document.getElementById('importProfilesMessage');
  const btn = document.getElementById('confirmImportProfiles');
  if (!text) {
    msg.textContent = 'Paste exported snapshot JSON, or choose a file.';
    msg.style.color = 'var(--text-muted)';
    btn.disabled = true;
    return null;
  }
  const result = parseImportedProfiles(text);
  if (result.error) {
    msg.textContent = result.error;
    msg.style.color = '#ef4444';
    btn.disabled = true;
    return null;
  }
  msg.textContent = `Ready to import ${result.profiles.length} snapshot${result.profiles.length === 1 ? '' : 's'}: ${result.profiles.map(p => p.name).join(', ')}`;
  msg.style.color = '#10b981';
  btn.disabled = false;
  return result.profiles;
}

function confirmImportProfiles() {
  const imported = validateImportInput();
  if (!imported) return;
  chrome.storage.local.get(['storageProfiles'], (result) => {
    const existing = result.storageProfiles || [];
    const ids = new Set(existing.map(p => String(p.id)));
    imported.forEach(p => {
      if (!p.id || ids.has(p.id)) p.id = 'prof_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      ids.add(p.id);
    });
    chrome.storage.local.set({ storageProfiles: imported.concat(existing) }, () => {
      document.getElementById('importProfilesModal').classList.remove('show');
      showToast(`Imported ${imported.length} snapshot${imported.length === 1 ? '' : 's'}`);
      loadProfiles();
    });
  });
}

// ---------------------------------------------------------------------------
// Side panel
// ---------------------------------------------------------------------------

function setupSidePanel() {
  const btn = document.getElementById('sidePanelBtn');
  if (!IS_POPUP) {
    document.body.classList.add('panel-mode');
    if (btn) btn.style.display = 'none';
    // The panel stays open while you browse: follow the active tab.
    chrome.tabs.onActivated.addListener(({ windowId }) => {
      if (currentState.windowId == null || windowId === currentState.windowId) loadData();
    });
    chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
      if (!tab.active || (currentState.windowId != null && tab.windowId !== currentState.windowId)) return;
      if (info.status === 'complete' || info.url) loadData({ silent: true });
    });
    return;
  }
  if (!btn) return;
  if (!chrome.sidePanel || !chrome.sidePanel.open) {
    btn.style.display = 'none';
    return;
  }
  btn.addEventListener('click', () => {
    // Must be called directly in the click handler (user gesture), so use the
    // window id remembered by loadData instead of looking it up asynchronously.
    const opening = currentState.windowId != null
      ? chrome.sidePanel.open({ windowId: currentState.windowId })
      : chrome.sidePanel.open({ tabId: currentState.tabId });
    opening.then(() => window.close()).catch(e => showAlert(`Could not open the side panel: ${e.message}`));
  });
}

// ---------------------------------------------------------------------------
// Misc
// ---------------------------------------------------------------------------

function setupMiscButtons() {
  const saveTreeBtn = document.getElementById('saveJsonTreeBtn');
  if (saveTreeBtn) saveTreeBtn.addEventListener('click', saveJsonTree);
  const helpBtn = document.getElementById('shortcutsHint');
  if (helpBtn) helpBtn.addEventListener('click', () => showAlert(SHORTCUTS_HELP, 'Keyboard shortcuts'));
}
