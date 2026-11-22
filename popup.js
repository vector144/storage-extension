// State Management
let currentState = {
  localStorage: {},
  sessionStorage: {},
  cookies: [],
  history: [],
  profiles: [],
  activeTab: 'localStorage',
  searchTerm: '',        // lower-cased search text
  expandedKeys: new Set(),
  flashKeys: new Set(),
  editingItem: null,
  deletingItem: null,
  currentUrl: null,
  tabId: null,
  windowId: null
};

// Format Detector Helpers
function tryParseJSON(val) {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'object' && parsed !== null) return parsed;
    } catch (e) {}
  }
  return null;
}

function tryParseBase64(val) {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (trimmed.length < 4 || isBase64Image(trimmed) || isJWT(trimmed)) return null;
  const b64Regex = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  if (b64Regex.test(trimmed)) {
    try {
      const decoded = atob(trimmed);
      if (/^[\x20-\x7E\s\r\n\t]+$/.test(decoded) && decoded !== trimmed) {
        return decoded;
      }
    } catch (e) {}
  }
  return null;
}

function tryParseURLEncoded(val) {
  if (typeof val !== 'string') return null;
  if (val.includes('%20') || val.includes('%7B') || val.includes('%22') || val.includes('%3A') || val.includes('%2C') || val.includes('%2F')) {
    try {
      const decoded = decodeURIComponent(val);
      if (decoded !== val) return decoded;
    } catch (e) {}
  }
  return null;
}

function tryParseEpochTimestamp(val) {
  if (!val) return null;
  const num = Number(val);
  if (!isNaN(num) && String(val).trim().length >= 10 && String(val).trim().length <= 13) {
    const ts = num < 10000000000 ? num * 1000 : num;
    const date = new Date(ts);
    const year = date.getFullYear();
    if (year >= 2000 && year <= 2100) {
      return date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    }
  }
  return null;
}

// Icons (Simple SVGs)
const ICONS = {
  copy: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`,
  edit: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`,
  delete: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`,
  expand: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`,
  moon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`,
  sun: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`,
  jwt: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="M12 8v4"></path><path d="M12 16h.01"></path></svg>`,
  more: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"></circle><circle cx="12" cy="12" r="1.8"></circle><circle cx="19" cy="12" r="1.8"></circle></svg>`
};

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  setupEventListeners();
  // initFeatures (features.js) loads pins, watches and settings before the first render.
  initFeatures().catch(e => console.warn('Feature init failed:', e)).finally(loadData);
});

function initTheme() {
  const savedTheme = localStorage.getItem('theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;

  if (savedTheme === 'dark' || (!savedTheme && prefersDark)) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
  updateThemeIcon();
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const newTheme = current === 'dark' ? 'light' : 'dark';

  document.documentElement.setAttribute('data-theme', newTheme);
  localStorage.setItem('theme', newTheme);
  updateThemeIcon();
}

function updateThemeIcon() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const btn = document.getElementById('themeBtn');
  if (btn) btn.innerHTML = isDark ? ICONS.sun : ICONS.moon;
}

function setupEventListeners() {
  // Tabs
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', (e) => switchTab(e.currentTarget.dataset.tab));
  });

  // Search
  document.getElementById('searchInput').addEventListener('input', (e) => {
    currentState.searchTerm = e.target.value.toLowerCase();
    render();
  });

  // Bulk Copy
  document.getElementById('bulkCopyBtn').addEventListener('click', bulkCopyData);

  // Bulk Paste
  document.getElementById('bulkPasteBtn').addEventListener('click', openBulkPasteModal);

  // Delete All
  document.getElementById('deleteAllBtn').addEventListener('click', deleteAllData);

  // Export
  document.getElementById('exportBtn').addEventListener('click', exportData);

  // Refresh
  document.getElementById('refreshBtn').addEventListener('click', loadData);

  // Add New
  document.getElementById('addNewBtn').addEventListener('click', openAddModal);

  // Modal Actions
  document.getElementById('cancelEdit').addEventListener('click', closeEditModal);
  document.getElementById('saveEdit').addEventListener('click', saveEdit);

  document.getElementById('cancelDelete').addEventListener('click', closeDeleteModal);
  document.getElementById('confirmDelete').addEventListener('click', confirmDelete);

  document.getElementById('cancelDeleteAll').addEventListener('click', closeDeleteAllModal);
  document.getElementById('confirmDeleteAll').addEventListener('click', confirmDeleteAll);

  document.getElementById('cancelAdd').addEventListener('click', closeAddModal);
  document.getElementById('saveAdd').addEventListener('click', saveAdd);

  // Profile Modal
  document.getElementById('confirmSaveProfile').addEventListener('click', saveProfile);
  document.getElementById('cancelSaveProfile').addEventListener('click', closeSaveProfileModal);

  // Bulk Paste Modal
  document.getElementById('cancelBulkPaste').addEventListener('click', closeBulkPasteModal);
  document.getElementById('confirmBulkPaste').addEventListener('click', confirmBulkPaste);
  document.getElementById('bulkPasteInput').addEventListener('input', validatePastedData);

  document.getElementById('alertOk').addEventListener('click', closeAlert);

  // JWT Modal
  document.getElementById('closeJwt').addEventListener('click', closeJwtModal);
  document.getElementById('jwtOk').addEventListener('click', closeJwtModal);

  // JSON Tree Modal
  const closeJsonTreeBtn = document.getElementById('closeJsonTree');
  if (closeJsonTreeBtn) closeJsonTreeBtn.addEventListener('click', closeJsonTreeModal);
  const jsonTreeOkBtn = document.getElementById('jsonTreeOk');
  if (jsonTreeOkBtn) jsonTreeOkBtn.addEventListener('click', closeJsonTreeModal);
  const expandAllBtn = document.getElementById('expandAllJsonNodes');
  if (expandAllBtn) expandAllBtn.addEventListener('click', () => toggleAllJsonNodes(true));
  const collapseAllBtn = document.getElementById('collapseAllJsonNodes');
  if (collapseAllBtn) collapseAllBtn.addEventListener('click', () => toggleAllJsonNodes(false));
  const copyJsonTreeBtn = document.getElementById('copyJsonTreeBtn');
  if (copyJsonTreeBtn) copyJsonTreeBtn.addEventListener('click', copyJsonTreeData);

  // Decoder Modal
  const closeDecoderBtn = document.getElementById('closeDecoder');
  if (closeDecoderBtn) closeDecoderBtn.addEventListener('click', closeDecoderModal);
  const decoderOkBtn = document.getElementById('decoderOk');
  if (decoderOkBtn) decoderOkBtn.addEventListener('click', closeDecoderModal);
  const copyDecoderBtn = document.getElementById('copyDecoderOutputBtn');
  if (copyDecoderBtn) copyDecoderBtn.addEventListener('click', copyDecoderOutputData);

  // History Actions
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');
  if (clearHistoryBtn) clearHistoryBtn.addEventListener('click', clearHistory);

  // Theme Toggle
  const themeBtn = document.getElementById('themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', toggleTheme);

  // Clear Date Buttons
  document.getElementById('clearAddDate').addEventListener('click', () => {
    document.getElementById('customDate').value = '';
  });
  document.getElementById('clearEditDate').addEventListener('click', () => {
    document.getElementById('editCustomDate').value = '';
  });

  // Delete All Modal dynamic controls
  document.getElementById('skipKeysSearch').addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    document.querySelectorAll('.skip-key-item').forEach(item => {
      const key = item.dataset.key.toLowerCase();
      item.style.display = key.includes(term) ? 'flex' : 'none';
    });
  });

  document.getElementById('toggleAllSkip').addEventListener('click', (e) => {
    const checkboxes = document.querySelectorAll('.skip-key-check');
    const allChecked = Array.from(checkboxes).every(cb => cb.checked);
    checkboxes.forEach(cb => cb.checked = !allChecked);
    e.target.textContent = allChecked ? 'Select All' : 'Deselect All';
  });
}

// Helper to get local ISO string for datetime-local input
function getLocalDateTimeString(date) {
  const d = date || new Date();
  const tzo = d.getTimezoneOffset();
  const adjustedDate = new Date(d.getTime() - (tzo * 60000));
  return adjustedDate.toISOString().slice(0, 16);
}

// Custom Alert Function
function showAlert(message, title = 'Alert') {
  document.getElementById('alertTitle').textContent = title;
  document.getElementById('alertMessage').textContent = message;
  document.getElementById('alertModal').classList.add('show');
}

function closeAlert() {
  document.getElementById('alertModal').classList.remove('show');
}

let loadingTimeout;

function setLoading(visible) {
  clearTimeout(loadingTimeout);
  const loading = document.getElementById("loading");
  if (!loading) return;
  if (visible) {
    // Show loading after a small delay to prevent flicker for fast loads
    loadingTimeout = setTimeout(() => { loading.style.display = "block"; }, 150);
  } else {
    loading.style.display = "none";
  }
}

const DATA_TABS = ['localStorage', 'sessionStorage', 'cookies'];

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach(t => {
    t.classList.toggle('active', t.dataset.tab === tabName);
  });
  currentState.activeTab = tabName;
  loadData();
}

// options.silent: refresh in the background (live updates) without the loader.
function loadData(options = {}) {
  if (!options.silent) setLoading(true);

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) {
      setLoading(false);
      return;
    }
    const url = tabs[0].url;
    if (url !== currentState.currentUrl) {
      // A different page: per-page UI state no longer applies.
      currentState.expandedKeys.clear();
      if (currentState.idb) currentState.idb.view = null;
    }
    currentState.currentUrl = url;
    currentState.tabId = tabs[0].id;
    currentState.windowId = tabs[0].windowId;
    updateListToolbar();

    // History and Profiles read from extension storage (fast), so cancel the
    // pending "Scanning..." loader; otherwise it fires after they render and never hides.
    if (currentState.activeTab === 'history' || currentState.activeTab === 'profiles') {
      setLoading(false);
      if (currentState.activeTab === 'history') loadHistory();
      else loadProfiles();
      return;
    }

    if (currentState.activeTab === 'indexedDB') {
      loadIndexedDB(options);
      return;
    }

    getPageStorage(tabs[0].id, (error, response) => {
      currentState.connectionLost = !!error;
      if (error) {
        console.info('Page storage unavailable:', error);
        currentState.localStorage = {};
        currentState.sessionStorage = {};
      } else if (response) {
        currentState.localStorage = response.localStorage || {};
        currentState.sessionStorage = response.sessionStorage || {};
      } else {
        currentState.localStorage = {};
        currentState.sessionStorage = {};
      }

      getPageCookies(url, (cookies) => {
        currentState.cookies = cookies;
        setLoading(false);
        render();
      });
    });
  });
}

// Cookies for the page, including partitioned (CHIPS) cookies.
function getPageCookies(url, callback) {
  const queries = [{ url }];

  const all = [];
  let pending = queries.length;
  const finish = () => {
    if (--pending > 0) return;
    const seen = new Set();
    callback(all.filter(c => {
      const id = cookieId(c);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    }));
  };

  queries.forEach(query => {
    // partitionKey: {} asks for partitioned cookies too (Chrome 119+). Older
    // versions reject it, so fall back to a plain query.
    chrome.cookies.getAll({ ...query, partitionKey: {} }, (cookies) => {
      if (chrome.runtime.lastError || !cookies) {
        chrome.cookies.getAll(query, (plain) => {
          if (chrome.runtime.lastError) console.error('Cookie API error:', chrome.runtime.lastError.message);
          all.push(...(plain || []));
          finish();
        });
        return;
      }
      all.push(...cookies);
      finish();
    });
  });
}

// Build list items for the active storage tab.
function getItemsForActiveTab() {
  if (currentState.activeTab === 'localStorage') {
    return Object.entries(currentState.localStorage).map(([key, value]) => ({ key, value, area: 'localStorage' }));
  }
  if (currentState.activeTab === 'sessionStorage') {
    return Object.entries(currentState.sessionStorage).map(([key, value]) => ({ key, value, area: 'sessionStorage' }));
  }
  if (currentState.activeTab === 'cookies') {
    return currentState.cookies.map(c => ({
      key: c.name,
      id: cookieId(c),
      value: c.value,
      isCookie: true,
      area: 'cookies',
      raw: c
    }));
  }
  return [];
}

function render() {
  const content = document.getElementById("content");
  updateListToolbar();

  if (currentState.activeTab === 'history') {
    renderHistory();
    return;
  }
  if (currentState.activeTab === 'profiles') {
    renderProfiles();
    return;
  }
  if (currentState.activeTab === 'indexedDB') {
    renderIndexedDB();
    return;
  }

  // Page storage is unreachable (content script missing, e.g. tab opened before
  // the extension was installed/updated). Cookies still work via the cookies API.
  if (currentState.connectionLost && currentState.activeTab !== 'cookies') {
    renderConnectionLost(content);
    updateSizeSummary([]);
    return;
  }

  const allItems = getItemsForActiveTab();
  updateSizeSummary(allItems);

  const items = sortItems(allItems.filter(matchesSearch));

  if (items.length === 0) {
    content.innerHTML = `<div class="empty">${allItems.length ? 'No matches for this search' : 'No data found'}</div>`;
    return;
  }

  const wrapper = document.getElementById('content-wrapper');
  const scrollTop = wrapper.scrollTop;
  content.innerHTML = items.map(createItemHTML).join('');
  attachItemListeners();
  wrapper.scrollTop = scrollTop;
}

// Send a message to the content script in a tab. If it isn't running there
// (tab opened before the extension was installed/reloaded), inject it and retry
// once. Fails on pages extensions can't touch (chrome://, Web Store, etc.).
function sendToTab(tabId, message, callback) {
  chrome.tabs.sendMessage(tabId, message, (response) => {
    if (!chrome.runtime.lastError) {
      callback(null, response);
      return;
    }
    chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] }, () => {
      if (chrome.runtime.lastError) {
        callback(chrome.runtime.lastError.message);
        return;
      }
      // Also add the change tracker in the page's own JS world (it guards against double patching).
      chrome.scripting.executeScript({ target: { tabId }, files: ['inject.js'], world: 'MAIN' }, () => {
        void chrome.runtime.lastError; // tracking is optional; reading storage still works without it
      });
      chrome.tabs.sendMessage(tabId, message, (retryResponse) => {
        callback(chrome.runtime.lastError ? chrome.runtime.lastError.message : null, retryResponse);
      });
    });
  });
}

function getPageStorage(tabId, callback) {
  sendToTab(tabId, { action: "getAllStorage" }, callback);
}

// --- Cookie helpers ---

// Several cookies can share a name (different domain, path or partition), so
// cookies are identified by all of these together.
function cookieId(c) {
  return [c.name, c.domain, c.path, (c.partitionKey && c.partitionKey.topLevelSite) || '', c.storeId || ''].join('|');
}

function findCookieById(id) {
  return currentState.cookies.find(c => cookieId(c) === id);
}

function cookieUrl(c, secure = c.secure) {
  return `http${secure ? 's' : ''}://${String(c.domain).replace(/^\./, '')}${c.path || '/'}`;
}

// Details for chrome.cookies.set that keep the cookie's identity (host-only vs
// domain cookie, partition, store) while applying the given changes.
function cookieSetDetails(c, changes = {}) {
  const merged = { ...c, ...changes };
  const details = {
    url: cookieUrl(merged),
    name: merged.name,
    value: merged.value,
    path: merged.path || '/',
    secure: !!merged.secure,
    httpOnly: !!merged.httpOnly
  };
  if (!merged.hostOnly && merged.domain) details.domain = merged.domain;
  if (merged.sameSite) details.sameSite = merged.sameSite;
  if (merged.expirationDate && !merged.session) details.expirationDate = merged.expirationDate;
  if (merged.storeId) details.storeId = merged.storeId;
  if (merged.partitionKey) details.partitionKey = merged.partitionKey;
  return details;
}

function cookieRemoveDetails(c) {
  const details = { url: cookieUrl(c), name: c.name };
  if (c.storeId) details.storeId = c.storeId;
  if (c.partitionKey) details.partitionKey = c.partitionKey;
  return details;
}

// Write one value back: page storage via the content script, cookies via the cookies API.
function writeItemValue(area, keyOrId, value, callback) {
  if (area === 'cookies') {
    const cookie = findCookieById(keyOrId);
    if (!cookie) { callback('Cookie not found'); return; }
    chrome.cookies.set(cookieSetDetails(cookie, { value }), (result) => {
      callback(result ? null : (chrome.runtime.lastError?.message || 'Failed to update cookie'));
    });
    return;
  }
  sendToTab(currentState.tabId, { action: 'setStorageItem', type: area, key: keyOrId, value }, (err, response) => {
    callback(err || (response && response.success ? null : (response?.error || 'Failed to save value')));
  });
}

// Classify why page storage can't be reached, based on the tab URL.
//   'blocked' – browser/internal pages and extension galleries; Chrome never lets extensions in.
//   'file'    – file:// pages; needs "Allow access to file URLs" turned on for the extension.
//   'unknown' – a normal website where the content script still couldn't be reached.
function getPageAccessIssue(url) {
  if (!url) return { kind: 'blocked', label: 'this page' };
  let parsed;
  try { parsed = new URL(url); } catch (e) { return { kind: 'blocked', label: 'this page' }; }

  const blockedProtocols = [
    'chrome:', 'chrome-extension:', 'chrome-search:', 'chrome-untrusted:', 'devtools:',
    'edge:', 'brave:', 'opera:', 'vivaldi:', 'about:', 'view-source:', 'data:', 'javascript:'
  ];
  if (blockedProtocols.includes(parsed.protocol)) {
    return { kind: 'blocked', label: 'browser pages like this one' };
  }
  if (parsed.protocol === 'file:') {
    return { kind: 'file', label: 'local files' };
  }

  const host = parsed.hostname;
  const isWebStore =
    host === 'chromewebstore.google.com' ||
    (host === 'chrome.google.com' && parsed.pathname.startsWith('/webstore'));
  const isEdgeAddons =
    host === 'microsoftedge.microsoft.com' && parsed.pathname.startsWith('/addons');
  if (isWebStore) return { kind: 'blocked', label: 'the Chrome Web Store' };
  if (isEdgeAddons) return { kind: 'blocked', label: 'the Edge Add-ons store' };

  return { kind: 'unknown', label: 'this page' };
}

function renderConnectionLost(content) {
  const issue = getPageAccessIssue(currentState.currentUrl);
  let title, body, button = null;

  if (issue.kind === 'blocked') {
    title = 'Not available on this page';
    body = `Chrome doesn't let extensions read or change storage on ${escapeHtml(issue.label)}. Open a regular website to use the Local and Session tabs. Cookies may still be available.`;
  } else if (issue.kind === 'file') {
    title = 'File access is off';
    body = `To inspect storage on local files, turn on <b>Allow access to file URLs</b> in this extension's settings, then reload the page.`;
    button = { id: 'openExtSettingsBtn', label: 'Open extension settings' };
  } else {
    title = "Can't reach this page";
    body = `The page didn't respond. It may still be loading, or it was opened before the extension was updated. Refreshing usually fixes this.`;
    button = { id: 'reloadTabBtn', label: 'Refresh page' };
  }

  content.innerHTML = `
    <div class="empty notice-panel">
      <div class="notice-title">${title}</div>
      <div class="notice-body">${body}</div>
      ${button ? `<button id="${button.id}" class="action-btn primary">${button.label}</button>` : ''}
    </div>`;

  // Inline onclick handlers are blocked by the MV3 CSP, so attach them here.
  const reloadBtn = document.getElementById('reloadTabBtn');
  if (reloadBtn) {
    reloadBtn.addEventListener('click', () => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) chrome.tabs.reload(tabs[0].id);
        closePopup(); // no-op in the side panel, which refreshes itself when the page reloads
      });
    });
  }
  const settingsBtn = document.getElementById('openExtSettingsBtn');
  if (settingsBtn) {
    settingsBtn.addEventListener('click', () => {
      chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
    });
  }
}

function createItemHTML(item) {
  let metaHtml = '';
  let formatBtns = '';
  
  if (item.isCookie && item.raw) {
    const expiry = item.raw.expirationDate 
      ? new Date(item.raw.expirationDate * 1000).toLocaleString() 
      : 'Session';
    
    const flags = [];
    if (item.raw.httpOnly) flags.push('<span class="tag http">HTTP</span>');
    if (item.raw.secure) flags.push('<span class="tag secure">SECURE</span>');
    if (item.raw.session) flags.push('<span class="tag session">SESS</span>');
    if (item.raw.sameSite) flags.push(`<span class="tag samesite">${escapeHtml(item.raw.sameSite.toUpperCase())}</span>`);
    if (item.raw.partitionKey) {
      const site = item.raw.partitionKey.topLevelSite || 'unknown site';
      flags.push(`<span class="tag partitioned" title="Partitioned (CHIPS) cookie, only sent when the top-level site is ${escapeHtml(site)}">PARTITIONED</span>`);
    }

    metaHtml = `
      <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 4px; flex-wrap: wrap;">
        <div class="cookie-expiry" style="margin-bottom: 0;">Expires: ${expiry}</div>
        <div class="cookie-tags" style="display: flex; gap: 3px; flex-wrap: wrap;">
          ${flags.join('')}
        </div>
      </div>
      <div class="cookie-domain">${escapeHtml(item.raw.domain)}${escapeHtml(item.raw.path || '/')}</div>
    `;
  }

  // Format Detections
  const jsonParsed = tryParseJSON(item.value);
  const b64Decoded = tryParseBase64(item.value);
  const urlDecoded = tryParseURLEncoded(item.value);
  const epochFormatted = tryParseEpochTimestamp(item.value);

  let badgeRow = '<div style="display: flex; gap: 4px; flex-wrap: wrap; margin-top: 4px; align-items: center;">';
  let hasBadges = false;

  if (jsonParsed) {
    formatBtns += `
      <button class="action-btn json-tree-btn" title="Inspect JSON Tree" style="color: #2563eb;">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v8M12 14v8M2 12h8M14 12h8"/></svg>
      </button>
    `;
    badgeRow += `<span class="badge-fmt fmt-json json-tree-btn">{ } JSON Tree</span>`;
    hasBadges = true;
  }

  if (b64Decoded) {
    formatBtns += `
      <button class="action-btn b64-btn" title="Decode Base64" style="color: #9333ea;">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
      </button>
    `;
    badgeRow += `<span class="badge-fmt fmt-b64 b64-btn">b64 Decode</span>`;
    hasBadges = true;
  }

  if (urlDecoded && !jsonParsed) {
    formatBtns += `
      <button class="action-btn url-btn" title="URL Decode" style="color: #0d9488;">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
      </button>
    `;
    badgeRow += `<span class="badge-fmt fmt-url url-btn">URL Decoded</span>`;
    hasBadges = true;
  }

  if (epochFormatted) {
    badgeRow += `<span class="badge-fmt fmt-epoch">📅 ${epochFormatted}</span>`;
    hasBadges = true;
  }

  badgeRow += '</div>';

  // Check if value is a JWT
  if (isJWT(item.value)) {
    formatBtns += `
      <button class="action-btn jwt-btn" title="Decode JWT" style="color: #f59e0b;">
        ${ICONS.jwt}
      </button>
    `;
    const status = jwtStatus(item.value);
    metaHtml += `<div class="cookie-expiry jwt-status ${status.cls}" style="margin-top: 2px;">JWT · ${escapeHtml(status.label)}</div>`;
  }

  // For cookies the id (name|domain|path|partition) identifies the item; for storage the key does.
  const itemId = item.id || item.key;
  const pinned = isPinned(item);
  const watched = isWatched(item);
  const expanded = currentState.expandedKeys.has(itemId);
  const flash = currentState.flashKeys.has(itemId);
  const markers =
    (pinned ? `<span class="item-marker pin" title="Pinned to top">📌</span>` : '') +
    (watched ? `<span class="item-marker watch" title="Watching for changes">👁</span>` : '');

  return `
    <div class="storage-item${pinned ? ' pinned' : ''}${flash ? ' flash' : ''}" data-key="${encodeURIComponent(itemId)}" data-label="${encodeURIComponent(item.key)}" data-is-cookie="${item.isCookie || false}">
      <div class="item-actions">
        ${formatBtns}
        <!-- Expand Button -->
        <button class="action-btn expand-btn" title="Expand Value">${ICONS.expand}</button>
        <!-- Copy Button -->
        <button class="action-btn copy-btn" title="Copy value" data-value="${encodeURIComponent(item.value)}">${ICONS.copy}</button>
        <!-- Edit/Delete Buttons -->
        <button class="action-btn edit-btn" title="Edit">${ICONS.edit}</button>
        <button class="action-btn delete-btn delete" title="Delete">${ICONS.delete}</button>
        <button class="action-btn more-btn" title="More: pin, watch, copy as code">${ICONS.more}</button>
      </div>
      <div class="meta">
        <div class="key-label">${markers}${escapeHtml(item.key)}<span class="size-chip" title="Size">${formatBytes(itemBytes(item))}</span></div>
        ${metaHtml}
        ${hasBadges ? badgeRow : ''}
        ${isBase64Image(item.value) ? `
          <div class="image-preview" style="margin: 8px 0; padding: 4px; background: var(--bg-secondary); border-radius: 6px; border: 1px solid var(--border); display: inline-block;">
            <img src="${escapeHtml(item.value)}" alt="Preview" style="max-width: 100%; max-height: 120px; object-fit: contain; display: block; border-radius: 4px;" loading="lazy" />
            <div style="font-size: 9px; color: var(--text-muted); margin-top: 4px; text-align: center; font-family: var(--font-mono);">Base64 Preview</div>
          </div>
        ` : ''}
        <div class="value-text${expanded ? ' expanded' : ''}">${formatValue(item.value)}</div>
      </div>
    </div>
  `;
}

function attachItemListeners() {
  // JWT Decode
  document.querySelectorAll('.jwt-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const parent = e.target.closest('.storage-item');
      const copyBtn = parent.querySelector('.copy-btn');
      const value = decodeURIComponent(copyBtn.dataset.value);
      openJwtModal(value);
    });
  });

  // JSON Tree Decode
  document.querySelectorAll('.json-tree-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const parent = e.target.closest('.storage-item');
      const id = decodeURIComponent(parent.dataset.key);
      const label = decodeURIComponent(parent.dataset.label);
      const copyBtn = parent.querySelector('.copy-btn');
      const value = decodeURIComponent(copyBtn.dataset.value);
      const area = currentState.activeTab;
      // Editable tree: saving writes the edited JSON back to this item.
      openJsonTreeModal(label, value, {
        onSave: (newValue, done) => writeItemValue(area, id, newValue, (err) => {
          done(err);
          if (!err) loadData({ silent: true });
        })
      });
    });
  });

  // Base64 Decode
  document.querySelectorAll('.b64-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const parent = e.target.closest('.storage-item');
      const key = decodeURIComponent(parent.dataset.label);
      const copyBtn = parent.querySelector('.copy-btn');
      const rawVal = decodeURIComponent(copyBtn.dataset.value);
      const decoded = tryParseBase64(rawVal);
      if (decoded) {
        openDecoderModal(`Base64 Decoder (${key})`, rawVal, decoded);
      }
    });
  });

  // URL Decode
  document.querySelectorAll('.url-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const parent = e.target.closest('.storage-item');
      const key = decodeURIComponent(parent.dataset.label);
      const copyBtn = parent.querySelector('.copy-btn');
      const rawVal = decodeURIComponent(copyBtn.dataset.value);
      const decoded = tryParseURLEncoded(rawVal);
      if (decoded) {
        openDecoderModal(`URL Decoder (${key})`, rawVal, decoded);
      }
    });
  });

  // Expand
  document.querySelectorAll('.expand-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const parent = e.target.closest('.storage-item');
      const valueText = parent.querySelector('.value-text');
      valueText.classList.toggle('expanded');
      // Remember it so live refreshes keep the item expanded.
      const id = decodeURIComponent(parent.dataset.key);
      if (valueText.classList.contains('expanded')) currentState.expandedKeys.add(id);
      else currentState.expandedKeys.delete(id);

      // Rotate icon
      const svg = btn.querySelector('svg');
      if (valueText.classList.contains('expanded')) {
        svg.style.transform = 'rotate(180deg)';
      } else {
        svg.style.transform = 'rotate(0deg)';
      }
    });
  });

  // Copy
  document.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const value = decodeURIComponent(e.currentTarget.dataset.value);
      copyToClipboard(value, e.currentTarget);
    });
  });

  // Edit (now supports cookies too)
  document.querySelectorAll('.edit-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const parent = e.target.closest('.storage-item');
      const key = decodeURIComponent(parent.dataset.key);
      const isCookie = parent.dataset.isCookie === 'true';
      
      if (isCookie) {
        // For cookies, data-key is the cookie id (name|domain|path|partition)
        const cookie = findCookieById(key);
        if (cookie) {
          openEditModal(cookie.name, cookie.value, true, cookie);
        }
      } else {
        // For localStorage/sessionStorage
        const value = currentState[currentState.activeTab][key];
        openEditModal(key, value, false);
      }
    });
  });

  // Delete
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const parent = e.target.closest('.storage-item');
      const key = decodeURIComponent(parent.dataset.key);
      openDeleteModal(key, decodeURIComponent(parent.dataset.label));
    });
  });

  // More menu (pin, watch, copy as code)
  document.querySelectorAll('.more-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const parent = e.target.closest('.storage-item');
      const id = decodeURIComponent(parent.dataset.key);
      const item = getItemsForActiveTab().find(i => (i.id || i.key) === id);
      if (item) openItemMenu(e.currentTarget, item);
    });
  });
}

// --- CRUD Operations ---

// key: the storage key, or the cookie id on the Cookies tab. label: what to show.
function openDeleteModal(key, label = key) {
  currentState.deletingItem = key;
  document.getElementById('deleteItemKey').textContent = label;
  document.getElementById('deleteModal').classList.add('show');
}

function closeDeleteModal() {
  document.getElementById('deleteModal').classList.remove('show');
  currentState.deletingItem = null;
}

function confirmDelete() {
  const key = currentState.deletingItem;
  if (!key) return;

  if (currentState.activeTab === 'cookies') {
    // Delete cookie
    const cookie = findCookieById(key);
    if (cookie) {
      // cookieRemoveDetails strips the leading "." from domain cookies and
      // passes the partition key, which the old inline URL got wrong.
      chrome.cookies.remove(cookieRemoveDetails(cookie), (details) => {
        if (details) {
          closeDeleteModal();
          loadData(); // Reload
        } else {
          showAlert("Failed to delete cookie.");
        }
      });
    }
  } else {
    // Delete localStorage/sessionStorage
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      chrome.tabs.sendMessage(tabs[0].id, {
        action: "removeStorageItem",
        type: currentState.activeTab,
        key: key
      }, (response) => {
        if (response && response.success) {
          closeDeleteModal();
          loadData(); // Reload
        } else {
          showAlert("Failed to delete item.");
        }
      });
    });
  }
}

function openEditModal(key, value, isCookie = false, cookieData = null) {
  let displayValue = value;
  let isJson = false;

  // Store cookie data if editing a cookie
  if (isCookie && cookieData) {
    currentState.editingCookie = cookieData;
  } else {
    currentState.editingCookie = null;
  }

  // Try to pretty print if it's JSON
  try {
    const parsed = JSON.parse(value);
    // Only treat objects and arrays as "JSON" for formatting purposes
    if (typeof parsed === 'object' && parsed !== null) {
      displayValue = JSON.stringify(parsed, null, 2);
      isJson = true;
    }
  } catch (e) {
    // Not JSON, keep original string
  }

  currentState.editingItem = { key, value, type: currentState.activeTab, isJson };
  const textarea = document.getElementById('editValueInput');
  textarea.value = displayValue;

  // Update modal title
  const title = document.querySelector('#editModal h4');
  if (title) {
    title.textContent = `Edit ${isJson ? 'JSON' : ''}: ${key}`;
  }

  // Show/hide cookie expiration fields
  const editCookieFields = document.getElementById('editCookieFields');
  if (isCookie && cookieData) {
    editCookieFields.style.display = 'block';
    
    // Set min date to now
    const nowStr = getLocalDateTimeString();
    document.getElementById('editCustomDate').min = nowStr;
    
    // Clear existing date
    document.getElementById('editCustomDate').value = '';
    
    // If cookie has expiration, show it
    if (cookieData.expirationDate) {
      document.getElementById('editCustomDate').value = getLocalDateTimeString(new Date(cookieData.expirationDate * 1000));
    }
    
    // Set Secure/HttpOnly checkboxes
    document.getElementById('editCookieSecure').checked = cookieData.secure || false;
    document.getElementById('editCookieHttpOnly').checked = cookieData.httpOnly || false;
  } else {
    editCookieFields.style.display = 'none';
  }

  // Update character count
  updateCharCount();

  // Add input listener for real-time character count
  textarea.removeEventListener('input', updateCharCount); // Remove old listener
  textarea.addEventListener('input', updateCharCount);

  document.getElementById('editModal').classList.add('show');
}

function updateCharCount() {
  const textarea = document.getElementById('editValueInput');
  const charCount = document.getElementById('charCount');
  const length = textarea.value.length;
  const lines = textarea.value.split('\n').length;
  
  charCount.textContent = `${length.toLocaleString()} chars · ${lines} lines`;
}

function closeEditModal() {
  document.getElementById('editModal').classList.remove('show');
  currentState.editingItem = null;
  currentState.editingCookie = null;
}

function saveEdit() {
  if (!currentState.editingItem) return;

  let newValue = document.getElementById('editValueInput').value;
  const { key, type, isJson } = currentState.editingItem;

  // If it was valid JSON originally, ensure it stays valid JSON
  if (isJson) {
    try {
      // Parse to validate syntax
      const parsed = JSON.parse(newValue);
      // Minify back for storage (standard practice)
      newValue = JSON.stringify(parsed);
    } catch (e) {
      showAlert("Invalid JSON syntax. Please correct the error before saving.", "Invalid JSON");
      return;
    }
  }

  // Check if editing a cookie
  if (currentState.editingCookie) {
    const cookie = currentState.editingCookie;
    let expirationDate = null;
    const customDate = document.getElementById('editCustomDate').value;
    if (customDate) {
      expirationDate = new Date(customDate).getTime() / 1000;
    }
    
    const secure = document.getElementById('editCookieSecure').checked;
    const httpOnly = document.getElementById('editCookieHttpOnly').checked;
    
    // cookieSetDetails keeps host-only cookies host-only (the old code always
    // passed `domain`, turning them into domain cookies) and keeps the partition.
    const cookieDetails = cookieSetDetails(cookie, {
      value: newValue,
      secure,
      httpOnly,
      expirationDate: expirationDate || undefined,
      session: !expirationDate
    });

    chrome.cookies.set(cookieDetails, (newCookie) => {
      if (newCookie) {
        // Changing Secure changes the cookie's URL scheme only; same cookie, so no cleanup needed.
        closeEditModal();
        loadData(); // Reload
      } else {
        showAlert("Failed to update cookie. " + (chrome.runtime.lastError?.message || ''));
      }
    });
  } else {
    // Edit localStorage/sessionStorage
    writeItemValue(type, key, newValue, (err) => {
      if (!err) {
        closeEditModal();
        loadData(); // Reload
      } else {
        showAlert("Failed to save value. " + err);
      }
    });
  }
}

// --- Helpers ---

function copyToClipboard(text, button) {
  navigator.clipboard.writeText(text).then(() => {
    button.classList.add("copied");
    setTimeout(() => button.classList.remove("copied"), 2000);
  });
}

function formatValue(value) {
  try {
    const parsed = JSON.parse(value);
    return `<pre>${escapeHtml(JSON.stringify(parsed, null, 2))}</pre>`;
  } catch {
    return escapeHtml(value);
  }
}

function escapeHtml(text) {
  if (!text) return text;
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Export Data Function
function exportData() {
  if (!requireDataTab()) return;
  let data;
  let filename;
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);

  if (currentState.activeTab === 'localStorage') {
    if (Object.keys(currentState.localStorage).length === 0) {
      return; // No data to export
    }
    data = currentState.localStorage;
    filename = `localStorage-${timestamp}.json`;
  } else if (currentState.activeTab === 'sessionStorage') {
    if (Object.keys(currentState.sessionStorage).length === 0) {
      return; // No data to export
    }
    data = currentState.sessionStorage;
    filename = `sessionStorage-${timestamp}.json`;
  } else if (currentState.activeTab === 'cookies') {
    if (currentState.cookies.length === 0) {
      return; // No data to export
    }
    // Convert cookies array to a more readable format
    data = currentState.cookies.map(cookie => ({
      name: cookie.name,
      value: cookie.value,
      domain: cookie.domain,
      path: cookie.path,
      secure: cookie.secure,
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite,
      expirationDate: cookie.expirationDate ? new Date(cookie.expirationDate * 1000).toISOString() : null
    }));
    filename = `cookies-${timestamp}.json`;
  }

  // Create blob and download
  const jsonString = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  console.log(`✅ Exported ${currentState.activeTab} to ${filename}`);
}

// Bulk Copy Data Function
function bulkCopyData() {
  if (!requireDataTab()) return;
  let data;
  let dataName;

  if (currentState.activeTab === 'localStorage') {
    if (Object.keys(currentState.localStorage).length === 0) {
      return; // No data to copy
    }
    // Parse JSON values for cleaner output
    data = {};
    for (const [key, value] of Object.entries(currentState.localStorage)) {
      try {
        // Try to parse as JSON
        data[key] = JSON.parse(value);
      } catch (e) {
        // If not JSON, keep as string
        data[key] = value;
      }
    }
    dataName = 'Local Storage';
  } else if (currentState.activeTab === 'sessionStorage') {
    if (Object.keys(currentState.sessionStorage).length === 0) {
      return; // No data to copy
    }
    // Parse JSON values for cleaner output
    data = {};
    for (const [key, value] of Object.entries(currentState.sessionStorage)) {
      try {
        // Try to parse as JSON
        data[key] = JSON.parse(value);
      } catch (e) {
        // If not JSON, keep as string
        data[key] = value;
      }
    }
    dataName = 'Session Storage';
  } else if (currentState.activeTab === 'cookies') {
    if (currentState.cookies.length === 0) {
      return; // No data to copy
    }
    // Convert cookies to readable format
    data = currentState.cookies.map(cookie => ({
      name: cookie.name,
      value: cookie.value,
      domain: cookie.domain,
      path: cookie.path,
      secure: cookie.secure,
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite,
      expirationDate: cookie.expirationDate ? new Date(cookie.expirationDate * 1000).toISOString() : null
    }));
    dataName = 'Cookies';
  }

  // Copy to clipboard
  const jsonString = JSON.stringify(data, null, 2);
  navigator.clipboard.writeText(jsonString).then(() => {
    // Visual feedback - change button color temporarily
    const btn = document.getElementById('bulkCopyBtn');
    const originalColor = btn.style.color;
    const originalBg = btn.style.backgroundColor;
    const originalBorder = btn.style.borderColor;
    
    btn.style.color = 'white';
    btn.style.backgroundColor = '#10b981';
    btn.style.borderColor = '#10b981';
    
    setTimeout(() => {
      btn.style.color = originalColor;
      btn.style.backgroundColor = originalBg;
      btn.style.borderColor = originalBorder;
    }, 1000);

    console.log(`✅ Copied all ${dataName} to clipboard`);
  }).catch(err => {
    console.error('Failed to copy:', err);
  });
}

// Delete All Data Function
function deleteAllData() {
  if (!requireDataTab()) return;
  const tabName = currentState.activeTab === 'localStorage' ? 'Local Storage' :
                  currentState.activeTab === 'sessionStorage' ? 'Session Storage' : 'Cookies';
  
  let itemCount = 0;
  if (currentState.activeTab === 'localStorage') {
    itemCount = Object.keys(currentState.localStorage).length;
  } else if (currentState.activeTab === 'sessionStorage') {
    itemCount = Object.keys(currentState.sessionStorage).length;
  } else if (currentState.activeTab === 'cookies') {
    itemCount = currentState.cookies.length;
  }

  if (itemCount === 0) {
    // No data to delete, just return silently
    return;
  }

  // Open custom modal
  openDeleteAllModal(tabName, itemCount);
}

function openDeleteAllModal(tabName, itemCount) {
  document.getElementById('deleteAllType').textContent = tabName;
  document.getElementById('deleteAllCount').textContent = `${itemCount} item${itemCount > 1 ? 's' : ''}`;
  document.getElementById('deleteAllTypeName').textContent = tabName;
  
  // Clear search and reset toggle text
  document.getElementById('skipKeysSearch').value = '';
  document.getElementById('toggleAllSkip').textContent = 'Select All';

  // Populate Keys
  const container = document.getElementById('skipKeysContainer');
  container.innerHTML = '';
  
  let keys = [];
  if (currentState.activeTab === 'localStorage') {
    keys = Object.keys(currentState.localStorage);
  } else if (currentState.activeTab === 'sessionStorage') {
    keys = Object.keys(currentState.sessionStorage);
  } else if (currentState.activeTab === 'cookies') {
    keys = currentState.cookies.map(c => c.name);
  }

  keys.sort().forEach(key => {
    const div = document.createElement('div');
    div.className = 'skip-key-item';
    div.dataset.key = key;
    div.style.display = 'flex';
    div.style.alignItems = 'center';
    div.style.gap = '8px';
    
    div.innerHTML = `
      <input type="checkbox" class="skip-key-check" value="${escapeHtml(key)}" style="width: 14px; height: 14px;">
      <span style="font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text-main);" title="${escapeHtml(key)}">${escapeHtml(key)}</span>
    `;
    container.appendChild(div);
  });

  document.getElementById('deleteAllModal').classList.add('show');
}

function closeDeleteAllModal() {
  document.getElementById('deleteAllModal').classList.remove('show');
}

function confirmDeleteAll() {
  const tabName = currentState.activeTab === 'localStorage' ? 'Local Storage' :
                  currentState.activeTab === 'sessionStorage' ? 'Session Storage' : 'Cookies';
  
  // Get all keys that are CHECKED (these are the keys we want to SKIP)
  const keysToSkip = Array.from(document.querySelectorAll('.skip-key-check:checked'))
    .map(cb => cb.value);

  if (currentState.activeTab === 'cookies') {
    let cookiesToDelete = currentState.cookies.filter(c => !keysToSkip.includes(c.name));

    if (cookiesToDelete.length === 0) {
      closeDeleteAllModal();
      return;
    }

    let deletedCount = 0;
    cookiesToDelete.forEach((cookie, index) => {
      chrome.cookies.remove({
        url: `http${cookie.secure ? 's' : ''}://${cookie.domain}${cookie.path}`,
        name: cookie.name
      }, (details) => {
        if (details) deletedCount++;
        
        if (index === cookiesToDelete.length - 1) {
          setTimeout(() => {
            closeDeleteAllModal();
            loadData();
            console.log(`✅ Deleted ${deletedCount} cookies`);
          }, 100);
        }
      });
    });
  } else {
    // localStorage/sessionStorage
    let allKeys = currentState.activeTab === 'localStorage' 
      ? Object.keys(currentState.localStorage) 
      : Object.keys(currentState.sessionStorage);
    
    let keysToDelete = allKeys.filter(k => !keysToSkip.includes(k));

    if (keysToDelete.length === 0) {
      closeDeleteAllModal();
      return;
    }

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) {
        showAlert("No active tab found");
        return;
      }
      
      chrome.tabs.sendMessage(tabs[0].id, {
        action: "removeStorageItems",
        type: currentState.activeTab,
        keys: keysToDelete
      }, (response) => {
        if (chrome.runtime.lastError) {
          showAlert("Communication error: " + chrome.runtime.lastError.message);
          return;
        }
        
        if (response && response.success) {
          closeDeleteAllModal();
          loadData();
          console.log(`✅ Cleared ${keysToDelete.length} items from ${tabName}`);
        } else {
          showAlert(`Failed to clear ${tabName}: ` + (response?.error || "Unknown error"));
        }
      });
    });
  }
}

// Add New Item Functions
function openAddModal() {
  if (!requireDataTab()) return;
  const tabName = currentState.activeTab === 'localStorage' ? 'Local Storage' :
                  currentState.activeTab === 'sessionStorage' ? 'Session Storage' : 'Cookie';
  
  document.getElementById('addModalTitle').textContent = `Add New ${tabName}`;
  document.getElementById('addKeyInput').value = '';
  document.getElementById('addValueInput').value = '';
  
  // Show/hide cookie fields
  const cookieFields = document.getElementById('cookieFields');
  if (currentState.activeTab === 'cookies') {
    cookieFields.style.display = 'block';
    
    // Set min date to now
    const nowStr = getLocalDateTimeString();
    document.getElementById('customDate').min = nowStr;
    
    // Set default expiration to 1 day from now
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    document.getElementById('customDate').value = getLocalDateTimeString(tomorrow);
    
    document.getElementById('cookieSecure').checked = false;
    document.getElementById('cookieHttpOnly').checked = false;
  } else {
    cookieFields.style.display = 'none';
  }
  
  document.getElementById('addModal').classList.add('show');
}

function closeAddModal() {
  document.getElementById('addModal').classList.remove('show');
}

function saveAdd() {
  const key = document.getElementById('addKeyInput').value.trim();
  const value = document.getElementById('addValueInput').value;
  
  if (!key) {
    showAlert('Please enter a key/name');
    return;
  }
  
  if (currentState.activeTab === 'cookies') {
    // Add cookie
    addCookie(key, value);
  } else {
    // Add to localStorage or sessionStorage
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      chrome.tabs.sendMessage(tabs[0].id, {
        action: "setStorageItem",
        type: currentState.activeTab,
        key: key,
        value: value
      }, (response) => {
        if (response && response.success) {
          closeAddModal();
          loadData();
          console.log(`✅ Added ${key} to ${currentState.activeTab}`);
        } else {
          showAlert("Failed to add item. " + (response?.error || ''));
        }
      });
    });
  }
}

function addCookie(name, value) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const url = tabs[0].url;
    let urlObj;
    try {
      urlObj = new URL(url);
    } catch (e) {
      showAlert('Invalid URL');
      return;
    }
    
    const secure = document.getElementById('cookieSecure').checked;
    const httpOnly = document.getElementById('cookieHttpOnly').checked;
    
    let expirationDate = null;
    const customDate = document.getElementById('customDate').value;
    if (customDate) {
      expirationDate = new Date(customDate).getTime() / 1000;
    }
    
    const cookieDetails = {
      url: url,
      name: name,
      value: value,
      path: '/',
      secure: secure,
      httpOnly: httpOnly,
      sameSite: 'lax'
    };
    
    if (expirationDate) {
      cookieDetails.expirationDate = expirationDate;
    }
    
    chrome.cookies.set(cookieDetails, (cookie) => {
      if (cookie) {
        closeAddModal();
        loadData();
        console.log(`✅ Added cookie: ${name}`);
      } else {
        showAlert('Failed to add cookie. Make sure you are on a valid HTTP(S) page.');
      }
    });
  });
}

// Bulk Paste Functions
function openBulkPasteModal() {
  if (!requireDataTab()) return;
  const tabName = currentState.activeTab === 'localStorage' ? 'Local Storage' :
                  currentState.activeTab === 'sessionStorage' ? 'Session Storage' : 'Cookies';
  
  document.getElementById('pasteTargetName').textContent = tabName;
  document.getElementById('bulkPasteInput').value = '';
  document.getElementById('pasteValidationMessage').textContent = '';
  document.getElementById('bulkPasteModal').classList.add('show');
}

function closeBulkPasteModal() {
  document.getElementById('bulkPasteModal').classList.remove('show');
}

function validatePastedData() {
  const input = document.getElementById('bulkPasteInput').value.trim();
  const msg = document.getElementById('pasteValidationMessage');
  
  if (!input) {
    msg.textContent = '';
    return false;
  }

  try {
    const data = JSON.parse(input);
    if (currentState.activeTab === 'cookies') {
      if (!Array.isArray(data)) {
        msg.textContent = ' Cookies must be an array of objects.';
        msg.style.color = '#ef4444';
        return false;
      }
      if (data.length > 0 && (typeof data[0] !== 'object' || !data[0].name || data[0].value === undefined)) {
         msg.textContent = ' Invalid cookie format. Expected [{name: "...", value: "..."}]';
         msg.style.color = '#ef4444';
         return false;
      }
    } else {
      if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        msg.textContent = ' Storage data must be a JSON object.';
        msg.style.color = '#ef4444';
        return false;
      }
    }
    msg.textContent = ' Valid JSON format.';
    msg.style.color = '#10b981';
    return true;
  } catch (e) {
    msg.textContent = ' Invalid JSON: ' + e.message;
    msg.style.color = '#ef4444';
    return false;
  }
}

function confirmBulkPaste() {
  if (!validatePastedData()) {
    showAlert('Please provide valid JSON data.');
    return;
  }

  const input = document.getElementById('bulkPasteInput').value.trim();
  const data = JSON.parse(input);

  if (currentState.activeTab === 'cookies') {
    const url = currentState.currentUrl;
    if (!url) {
       showAlert('No active page URL found.');
       return;
    }

    let processedCount = 0;
    let successCount = 0;
    let errors = [];

    data.forEach((rawCookie) => {
      // Normalize field names (some tools yield 'Name' or 'Value')
      const name = rawCookie.name || rawCookie.Name;
      const value = rawCookie.value !== undefined ? rawCookie.value : rawCookie.Value;
      
      if (!name || value === undefined) {
        processedCount++;
        return;
      }

      const newCookie = {
        url: url,
        name: String(name),
        value: String(value),
        path: rawCookie.path || rawCookie.Path || '/',
        secure: rawCookie.secure !== undefined ? rawCookie.secure : (rawCookie.Secure || false),
        httpOnly: rawCookie.httpOnly !== undefined ? rawCookie.httpOnly : (rawCookie.HttpOnly || false)
      };

      // Support Domain if provided
      const domain = rawCookie.domain || rawCookie.Domain;
      if (domain) {
        newCookie.domain = domain;
      }

      // Handle SameSite
      const rawSameSite = rawCookie.sameSite || rawCookie.SameSite;
      if (rawSameSite) {
        let ss = String(rawSameSite).toLowerCase();
        if (ss === 'none') ss = 'no_restriction';
        
        if (ss === 'no_restriction') {
          newCookie.sameSite = 'no_restriction';
          newCookie.secure = true;
        } else if (['lax', 'strict', 'unspecified'].includes(ss)) {
          newCookie.sameSite = ss;
        }
      }

      const expDate = rawCookie.expirationDate || rawCookie.ExpirationDate || rawCookie.expiry || rawCookie.expires;
      if (expDate) {
        // Handle various expiration formats
        if (typeof expDate === 'string') {
          const parsedDate = new Date(expDate);
          if (!isNaN(parsedDate.getTime())) {
            newCookie.expirationDate = Math.floor(parsedDate.getTime() / 1000);
          }
        } else if (typeof expDate === 'number') {
          // If it's a very large number, it might be milliseconds
          if (expDate > 1000000000000) {
            newCookie.expirationDate = Math.floor(expDate / 1000);
          } else {
            newCookie.expirationDate = expDate;
          }
        }
      }

      chrome.cookies.set(newCookie, (result) => {
        processedCount++;
        if (chrome.runtime.lastError) {
          errors.push(`${name}: ${chrome.runtime.lastError.message}`);
        } else if (result) {
          successCount++;
        }

        if (processedCount === data.length) {
          closeBulkPasteModal();
          loadData();
          if (errors.length > 0) {
            showAlert(`Imported ${successCount} cookies. ${errors.length} failed.\n\nFirst error: ${errors[0]}`, 'Import Complete');
          } else {
            showAlert(`Successfully imported all ${successCount} cookies.`);
          }
        }
      });
    });
  } else {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      chrome.tabs.sendMessage(tabs[0].id, {
        action: "bulkSetStorage",
        type: currentState.activeTab,
        data: data
      });
    });
  }
}

// options.html: trusted markup built by this file (all page data escaped) shown
// instead of the plain-text message. options.okLabel: text for the OK button.
function showConfirm(title, message, onConfirm, options = {}) {
  document.getElementById('confirmTitle').textContent = title;
  const msgEl = document.getElementById('confirmMessage');
  if (options.html) msgEl.innerHTML = options.html;
  else msgEl.innerText = message;
  document.getElementById('confirmModal').classList.add('show');
  
  const okBtn = document.getElementById('confirmOkBtn');
  const cancelBtn = document.getElementById('confirmCancelBtn');
  okBtn.textContent = options.okLabel || 'OK';
  
  // Use onclick to replace any previous handler cleanly
  okBtn.onclick = () => {
    document.getElementById('confirmModal').classList.remove('show');
    if (onConfirm) onConfirm();
  };
  
  cancelBtn.onclick = () => {
    document.getElementById('confirmModal').classList.remove('show');
  };
}
// Image Helper
function isBase64Image(value) {
  if (typeof value !== 'string') return false;
  // Accept any image mime type
  return /^data:image\/[a-zA-Z0-9+.-]+;base64,/.test(value) && value.length > 20;
}


// JWT Helpers
function isJWT(value) {
  if (typeof value !== 'string') return false;
  const parts = value.split('.');
  if (parts.length !== 3) return false;
  
  try {
    // Simple check if parts look like base64
    return parts.every(part => /^[A-Za-z0-9_-]+$/.test(part) && part.length > 0);
  } catch (e) {
    return false;
  }
}

function decodeJWT(token) {
  try {
    const parts = token.split('.');
    const header = JSON.parse(atob(parts[0].replace(/-/g, '+').replace(/_/g, '/')));
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return { header, payload };
  } catch (e) {
    return null;
  }
}

function openJwtModal(token) {
  const decoded = decodeJWT(token);
  if (!decoded) {
    showAlert('Failed to decode JWT');
    return;
  }

  document.getElementById('jwtHeader').textContent = JSON.stringify(decoded.header, null, 2);
  document.getElementById('jwtPayload').textContent = JSON.stringify(decoded.payload, null, 2);
  
  // Live countdown to expiry, plus issued-at / not-before (features.js)
  startJwtCountdown(decoded.payload);

  document.getElementById('jwtModal').classList.add('show');
}

function closeJwtModal() {
  stopJwtCountdown();
  document.getElementById('jwtModal').classList.remove('show');
}

// --- History Helpers ---

function loadHistory() {
  chrome.runtime.sendMessage({ action: "getHistory" }, (response) => {
    const allHistory = response?.history || [];
    
    // Filter history to only show items relevant to the current page/origin
    currentState.history = allHistory.filter(item => {
      try {
        if (!currentState.currentUrl) return false;
        
        const currentUrlObj = new URL(currentState.currentUrl);
        
        if (item.source === 'cookies') {
          // Cookie logic: current hostname must include the cookie domain
          let domain = item.domain || '';
          if (domain.startsWith('.')) domain = domain.slice(1);
          return currentUrlObj.hostname === domain || currentUrlObj.hostname.endsWith('.' + domain);
        } else {
          // Storage logic: Origin must match
          if (!item.url) return false;
          return new URL(item.url).origin === currentUrlObj.origin;
        }
      } catch (e) {
        return false;
      }
    });

    clearTimeout(loadingTimeout);
    const loading = document.getElementById("loading");
    if (loading) loading.style.display = "none";
    render();
  });
}

function clearHistory() {
  chrome.runtime.sendMessage({ action: "clearHistory" }, (response) => {
    if (response?.success) {
      currentState.history = [];
      render();
      showAlert('Change history cleared.');
    }
  });
}

function exportHistory() {
  if (currentState.history.length === 0) {
    showAlert('No history to export.');
    return;
  }
  const data = JSON.stringify(currentState.history, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `storage_history_${new Date().getTime()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function renderHistory() {
  const content = document.getElementById('content');
  const history = currentState.history;
  const loading = document.getElementById("loading");
  if (loading) loading.style.display = "none";

  if (history.length === 0) {
    content.innerHTML = `
      <div style="padding: 40px 20px; text-align: center; color: var(--text-muted);">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom: 16px; opacity: 0.3;">
          <circle cx="12" cy="12" r="10"></circle>
          <polyline points="12 6 12 12 16 14"></polyline>
        </svg>
        <p style="font-size: 13px; font-weight: 600; color: var(--text-main);">No changes tracked yet</p>
        <p style="font-size: 11px; margin-top: 4px;">Changes to localStorage, sessionStorage or cookies will appear here automatically.</p>
      </div>
    `;
    return;
  }

  let html = `
    <div style="display: flex; justify-content: flex-end; padding: 0 0 12px 0; gap: 8px;">
      <button id="exportHistoryBtn" class="action-btn" style="padding: 6px 12px; font-size: 11px; display: flex; align-items: center; gap: 6px;">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
        Export JSON
      </button>
      <button id="clearHistoryBtnUI" class="action-btn danger" style="padding: 6px 12px; font-size: 11px; display: flex; align-items: center; gap: 6px;">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
        Clear History
      </button>
    </div>
    <div class="history-timeline" style="display: flex; flex-direction: column; gap: 12px;">
  `;
  
  history.forEach(item => {
    const time = new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const actionColor = item.action === 'added' ? '#10b981' : (item.action === 'deleted' ? '#ef4444' : '#f59e0b');
    
    // Cookie flags display
    let flagsHtml = '';
    if (item.source === 'cookies') {
      const flags = [];
      if (item.httpOnly) flags.push('<span class="tag" style="background: rgba(239, 68, 68, 0.1); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.2); font-size: 8px; padding: 0 4px; border-radius: 3px;">HTTP</span>');
      if (item.secure) flags.push('<span class="tag" style="background: rgba(16, 185, 129, 0.1); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.2); font-size: 8px; padding: 0 4px; border-radius: 3px;">SECURE</span>');
      if (item.session) flags.push('<span class="tag" style="background: rgba(59, 130, 246, 0.1); color: #3b82f6; border: 1px solid rgba(59, 130, 246, 0.2); font-size: 8px; padding: 0 4px; border-radius: 3px;">SESS</span>');
      
      const expiry = item.expirationDate 
        ? new Date(item.expirationDate * 1000).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })
        : (item.session ? 'Session' : 'Permanent');

      flagsHtml = `
        <div style="display: flex; gap: 4px; margin-top: 4px; align-items: center; flex-wrap: wrap;">
          ${flags.join('')}
          <span style="font-size: 9px; color: var(--text-muted); font-weight: 500;">Exp: ${expiry}</span>
          ${item.sameSite ? `<span style="font-size: 9px; color: var(--text-muted); font-weight: 500; margin-left: 4px;">(${item.sameSite})</span>` : ''}
        </div>
      `;
    }

    html += `
      <div class="storage-item history-item" style="border-left: 3px solid ${actionColor}; padding-left: 12px; margin-bottom: 0;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span class="badge" style="background: ${actionColor}20; color: ${actionColor}; border: 1px solid ${actionColor}40; padding: 1px 6px; border-radius: 4px; font-size: 9px; font-weight: 800; letter-spacing: 0.5px;">
              ${escapeHtml(String(item.action).toUpperCase())}
            </span>
            <span style="font-size: 11px; font-weight: 700; color: var(--accent); text-transform: capitalize;">${escapeHtml(String(item.source))}</span>
            <span style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">${time}</span>
          </div>
          ${item.masked ? `<span class="masked-note" title="Values were not recorded (History settings), so this change can't be rolled back">values not recorded</span>` : `
          <button class="action-btn rollback-btn" data-id="${item.id}" title="Rollback" style="padding: 4px 8px; color: var(--accent); border: 1px solid var(--accent)20; border-radius: 4px; display: flex; align-items: center; gap: 4px;">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v6h6"></path><path d="M3 13a9 9 0 1 0 3-7.7L3 8"></path></svg>
            <span style="font-size: 10px; font-weight: 700;">Rollback</span>
          </button>`}
        </div>
        <div class="item-key" style="font-size: 12px; font-weight: 600; color: var(--text-main); margin-bottom: 2px; word-break: break-all; font-family: var(--font-mono);">${item.key ? escapeHtml(String(item.key)) : '(Multiple Keys)'}</div>
        ${flagsHtml}
        <div style="display: flex; flex-direction: column; gap: 6px; background: rgba(0,0,0,0.03); border-radius: 6px; padding: 6px; margin-top: 6px;">
           ${item.oldValue ? `
            <div style="font-size: 11px; display: flex; flex-direction: column; gap: 2px;">
              <span style="color: var(--text-muted); font-weight: 700; font-size: 9px; text-transform: uppercase;">Old Value</span>
              <div class="value-snippet" style="opacity: 0.6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-family: var(--font-mono); font-size: 10px;">${escapeHtml(String(item.oldValue))}</div>
            </div>` : ''}
           ${item.newValue ? `
            <div style="font-size: 11px; display: flex; flex-direction: column; gap: 2px;">
              <span style="color: var(--text-muted); font-weight: 700; font-size: 9px; text-transform: uppercase;">New Value</span>
              <div class="value-snippet" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-family: var(--font-mono); font-size: 10px;">${escapeHtml(String(item.newValue))}</div>
            </div>` : ''}
        </div>
      </div>
    `;
  });

  html += '</div>';
  content.innerHTML = html;

  // Click listeners for History UI
  const clearBtn = document.getElementById('clearHistoryBtnUI');
  if (clearBtn) clearBtn.onclick = clearHistory;

  const exportBtn = document.getElementById('exportHistoryBtn');
  if (exportBtn) exportBtn.onclick = exportHistory;
  
  document.querySelectorAll('.rollback-btn').forEach(btn => {
    btn.onclick = (e) => {
      const id = e.currentTarget.dataset.id;
      const entry = currentState.history.find(h => h.id === id);
      if (entry) rollbackEntry(entry);
    };
  });
}

function rollbackEntry(entry) {
  if (entry.source === 'cookies') {
    if (entry.action === 'added') {
      chrome.cookies.remove({ url: currentState.currentUrl, name: entry.key }, (details) => {
        if (details) showAlert(`Rolled back: Deleted cookie "${entry.key}"`);
        loadData();
      });
    } else {
      const newCookie = {
        url: currentState.currentUrl,
        name: entry.key,
        value: entry.oldValue || '',
        path: entry.path || '/',
        domain: entry.domain
      };
      chrome.cookies.set(newCookie, (result) => {
        if (result) showAlert(`Rolled back: Restored cookie "${entry.key}"`);
        loadData();
      });
    }
  } else {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) return;
      chrome.tabs.sendMessage(tabs[0].id, {
        action: "rollback",
        source: entry.source,
        key: entry.key,
        oldValue: entry.oldValue
      }, (response) => {
        if (response?.success) {
          showAlert(`Rolled back: Restored "${entry.key}" in ${entry.source}`);
          loadData();
        } else {
          showAlert('Failed to rollback. This usually happens if the page was refreshed or changed.');
        }
      });
    });
  }
}

// --- Interactive JSON Tree Viewer (with inline editing) ---
// Click a value (string, number, true/false/null) to edit it. Edits are kept in
// memory until "Save changes", which calls options.onSave with the new JSON.
let currentRawJsonData = null;
let jsonTreeState = { data: null, onSave: null, dirty: false };

function openJsonTreeModal(key, valStr, options = {}) {
  const json = tryParseJSON(valStr);
  if (!json) return;
  currentRawJsonData = valStr;
  jsonTreeState = { data: json, onSave: options.onSave || null, dirty: false };
  document.getElementById('jsonTreeItemKey').textContent = `Key: ${key}`;
  renderJsonTree();
  updateJsonTreeSaveButton();
  document.getElementById('jsonTreeHint').style.display = jsonTreeState.onSave ? 'block' : 'none';
  document.getElementById('jsonTreeModal').classList.add('show');
}

function closeJsonTreeModal() {
  if (jsonTreeState.dirty) {
    showConfirm('Discard changes?', 'You have unsaved edits in the JSON tree. Close without saving?', () => {
      jsonTreeState.dirty = false;
      document.getElementById('jsonTreeModal').classList.remove('show');
    });
    return;
  }
  document.getElementById('jsonTreeModal').classList.remove('show');
}

function renderJsonTree() {
  const container = document.getElementById('jsonTreeBody');
  container.innerHTML = createJsonTreeHTML(jsonTreeState.data, true, []);
  attachJsonTreeListeners();
}

function updateJsonTreeSaveButton() {
  const btn = document.getElementById('saveJsonTreeBtn');
  if (!btn) return;
  btn.style.display = jsonTreeState.onSave ? '' : 'none';
  btn.disabled = !jsonTreeState.dirty;
}

function jsonLeafHTML(data, path) {
  const editable = jsonTreeState.onSave ? ' json-editable' : '';
  const pathAttr = `data-path="${encodeURIComponent(JSON.stringify(path))}"`;
  const title = jsonTreeState.onSave ? ' title="Click to edit"' : '';
  if (data === null) return `<span class="json-null${editable}" ${pathAttr}${title}>null</span>`;
  if (typeof data === 'boolean') return `<span class="json-boolean${editable}" ${pathAttr}${title}>${data}</span>`;
  if (typeof data === 'number') return `<span class="json-number${editable}" ${pathAttr}${title}>${data}</span>`;
  return `<span class="json-string${editable}" ${pathAttr}${title}>"${escapeHtml(data)}"</span>`;
}

function createJsonTreeHTML(data, isRoot = true, path = []) {
  if (data === null || typeof data !== 'object') return jsonLeafHTML(data, path);

  const isArray = Array.isArray(data);
  const entries = Object.entries(data);
  const openBrack = isArray ? '[' : '{';
  const closeBrack = isArray ? ']' : '}';

  if (entries.length === 0) return `<span>${openBrack}${closeBrack}</span>`;

  let html = `<div class="json-tree-node ${isRoot ? 'root' : ''}">`;
  html += `<span class="json-toggle">-</span><span style="font-weight: bold; color: var(--text-muted);">${openBrack}</span>`;
  html += `<div class="json-node-children">`;

  entries.forEach(([key, val], idx) => {
    const isLast = idx === entries.length - 1;
    const comma = isLast ? '' : '<span style="color: var(--text-muted); font-weight: bold;">,</span>';
    html += `<div style="margin-left: 12px; margin-top: 2px;">`;
    if (!isArray) {
      html += `<span class="json-key">"${escapeHtml(key)}"</span>: `;
    }
    html += createJsonTreeHTML(val, false, path.concat(isArray ? Number(key) : key)) + comma;
    html += `</div>`;
  });

  html += `</div><span style="font-weight: bold; color: var(--text-muted);">${closeBrack}</span></div>`;
  return html;
}

function getJsonAtPath(root, path) {
  return path.reduce((node, k) => node[k], root);
}

function setJsonAtPath(root, path, value) {
  if (path.length === 0) return value;
  const parent = getJsonAtPath(root, path.slice(0, -1));
  parent[path[path.length - 1]] = value;
  return root;
}

// Turn the typed text into a JSON value. Numbers, true/false/null and quoted
// strings are parsed; anything else is kept as a plain string.
function parseLeafInput(text, previous) {
  const t = text.trim();
  if (typeof previous === 'string' && !/^".*"$/s.test(t)) return text;
  try {
    const parsed = JSON.parse(t);
    if (parsed === null || typeof parsed !== 'object') return parsed;
  } catch (e) {}
  return text;
}

function startLeafEdit(span) {
  if (span.querySelector('input')) return;
  const path = JSON.parse(decodeURIComponent(span.dataset.path));
  const current = getJsonAtPath(jsonTreeState.data, path);
  const input = document.createElement('input');
  input.className = 'json-edit-input';
  input.value = typeof current === 'string' ? current : JSON.stringify(current);
  span.textContent = '';
  span.appendChild(input);
  input.focus();
  input.select();

  let finished = false;
  const finish = (commit) => {
    if (finished) return;
    finished = true;
    if (commit) {
      const next = parseLeafInput(input.value, current);
      if (next !== current) {
        jsonTreeState.data = setJsonAtPath(jsonTreeState.data, path, next);
        jsonTreeState.dirty = true;
      }
    }
    renderJsonTree();
    updateJsonTreeSaveButton();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
  });
  input.addEventListener('blur', () => finish(true));
}

function saveJsonTree() {
  if (!jsonTreeState.onSave || !jsonTreeState.dirty) return;
  const newValue = JSON.stringify(jsonTreeState.data);
  const btn = document.getElementById('saveJsonTreeBtn');
  btn.disabled = true;
  jsonTreeState.onSave(newValue, (err) => {
    if (err) {
      btn.disabled = false;
      showAlert(`Could not save: ${err}`, 'Save failed');
      return;
    }
    currentRawJsonData = newValue;
    jsonTreeState.dirty = false;
    updateJsonTreeSaveButton();
    document.getElementById('jsonTreeModal').classList.remove('show');
  });
}

function attachJsonTreeListeners() {
  document.querySelectorAll('#jsonTreeBody .json-toggle').forEach(toggle => {
    toggle.onclick = (e) => {
      e.stopPropagation();
      const parent = toggle.closest('.json-tree-node');
      const children = parent ? parent.querySelector('.json-node-children') : null;
      if (!children) return;
      if (children.style.display === 'none') {
        children.style.display = 'block';
        toggle.textContent = '-';
      } else {
        children.style.display = 'none';
        toggle.textContent = '+';
      }
    };
  });
  document.querySelectorAll('#jsonTreeBody .json-editable').forEach(span => {
    span.onclick = (e) => {
      e.stopPropagation();
      startLeafEdit(span);
    };
  });
}

function toggleAllJsonNodes(expand) {
  document.querySelectorAll('#jsonTreeBody .json-node-children').forEach(children => {
    children.style.display = expand ? 'block' : 'none';
  });
  document.querySelectorAll('#jsonTreeBody .json-toggle').forEach(toggle => {
    toggle.textContent = expand ? '-' : '+';
  });
}

function copyJsonTreeData() {
  const textToCopy = jsonTreeState.data ? JSON.stringify(jsonTreeState.data, null, 2) : currentRawJsonData;
  if (textToCopy) {
    navigator.clipboard.writeText(textToCopy).then(() => {
      showAlert('Formatted JSON copied to clipboard!', 'Copied');
    });
  }
}

// --- Universal Decoder Modal ---
let currentDecoderOutput = null;

function openDecoderModal(title, rawInput, decodedOutput) {
  currentDecoderOutput = decodedOutput;
  document.getElementById('decoderModalTitle').textContent = title;
  document.getElementById('decoderRawInput').textContent = rawInput;
  document.getElementById('decoderOutput').textContent = decodedOutput;
  document.getElementById('decoderModal').classList.add('show');
}

function closeDecoderModal() {
  document.getElementById('decoderModal').classList.remove('show');
}

function copyDecoderOutputData() {
  if (currentDecoderOutput) {
    navigator.clipboard.writeText(currentDecoderOutput).then(() => {
      showAlert('Decoded output copied to clipboard!', 'Copied');
    });
  }
}

// --- Profile Presets & Environment Switcher ---
function loadProfiles() {
  const loading = document.getElementById("loading");
  if (loading) loading.style.display = "none";

  chrome.storage.local.get(['storageProfiles'], (result) => {
    currentState.profiles = (result.storageProfiles || []).map(normalizeProfile);
    renderProfiles();
  });
}

// Snapshots saved by older versions used { timestamp, url, data: { localStorage, sessionStorage, cookies } }.
// Convert them to the current flat shape so they still display and restore correctly.
function normalizeProfile(p) {
  if (!p || !p.data) return p;
  let host = p.host || '';
  if (!host && p.url) {
    try { host = new URL(p.url).hostname; } catch (e) {}
  }
  return {
    id: String(p.id),
    name: p.name,
    host,
    created: p.created || p.timestamp,
    localStorage: p.data.localStorage || {},
    sessionStorage: p.data.sessionStorage || {},
    cookies: p.data.cookies || []
  };
}

function renderProfiles() {
  const content = document.getElementById("content");
  
  let filtered = currentState.profiles;
  if (currentState.searchTerm) {
    filtered = filtered.filter(p => 
      p.name.toLowerCase().includes(currentState.searchTerm) ||
      (p.host && p.host.toLowerCase().includes(currentState.searchTerm))
    );
  }

  let html = `
    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; padding: 0 2px;">
      <div style="font-size: 13px; font-weight: 700; color: var(--text-main); white-space: nowrap;">Snapshots (${filtered.length})</div>
      <div style="display: flex; gap: 6px;">
        <button id="saveProfileBtnUI" class="action-btn primary" title="Save the current page's storage and cookies as a snapshot" style="padding: 6px 10px; font-size: 11px; display: flex; align-items: center; gap: 4px; white-space: nowrap;">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          Save
        </button>
        <button id="importProfilesBtn" class="action-btn" title="Import snapshots from a JSON file or pasted JSON" style="padding: 6px 10px; font-size: 11px; border: 1px solid var(--border);">
          Import
        </button>
        <button id="exportAllProfilesBtn" class="action-btn" style="padding: 6px 10px; font-size: 11px; border: 1px solid var(--border);">
          Export All
        </button>
      </div>
    </div>
  `;

  if (filtered.length === 0) {
    html += `
      <div class="empty" style="padding: 30px 20px; text-align: center;">
        <p style="font-weight: 600; margin-bottom: 6px; font-size: 14px;">No Profiles Saved</p>
        <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 16px;">Save your active storage & cookies as a snapshot profile to restore anytime in 1-click.</p>
        <button id="emptySaveProfileBtn" class="action-btn primary" style="padding: 6px 16px; margin: 0 auto; display: inline-flex; font-size: 12px;">+ Save Current Snapshot</button>
      </div>
    `;
    content.innerHTML = html;
    attachProfileHeaderListeners();
    return;
  }

  html += `<div class="profiles-list" style="display: flex; flex-direction: column; gap: 10px;">`;

  filtered.forEach(p => {
    const dateStr = new Date(p.created).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const lsCount = p.localStorage ? Object.keys(p.localStorage).length : 0;
    const ssCount = p.sessionStorage ? Object.keys(p.sessionStorage).length : 0;
    const cookieCount = p.cookies ? p.cookies.length : 0;

    html += `
      <div class="profile-card" data-id="${p.id}">
        <div class="profile-header">
          <div>
            <div class="profile-title">${escapeHtml(p.name)}</div>
            <div class="profile-domain">${escapeHtml(p.host || 'All Domains')} • ${dateStr}</div>
          </div>
          <button class="action-btn apply-profile-btn" data-id="${p.id}" title="Apply this snapshot to the current page">Apply</button>
        </div>
        <div class="profile-counts">
          <span class="profile-badge">Local: ${lsCount}</span>
          <span class="profile-badge">Session: ${ssCount}</span>
          <span class="profile-badge">Cookies: ${cookieCount}</span>
        </div>
        <div class="profile-actions" style="display: flex; justify-content: flex-end; gap: 6px;">
          <button class="action-btn compare-profile-btn" data-id="${p.id}" title="Compare with the current page or another snapshot" style="font-size: 10px; padding: 4px 8px; border: 1px solid var(--border);">Compare</button>
          <button class="action-btn export-profile-btn" data-id="${p.id}" style="font-size: 10px; padding: 4px 8px; border: 1px solid var(--border);">Export</button>
          <button class="action-btn delete-profile-btn danger" data-id="${p.id}" style="font-size: 10px; padding: 4px 8px;">Delete</button>
        </div>
      </div>
    `;
  });

  html += `</div>`;
  content.innerHTML = html;
  attachProfileHeaderListeners();
  attachProfileItemListeners();
}

function attachProfileHeaderListeners() {
  const saveBtn = document.getElementById('saveProfileBtnUI');
  if (saveBtn) saveBtn.onclick = openSaveProfileModal;

  const emptyBtn = document.getElementById('emptySaveProfileBtn');
  if (emptyBtn) emptyBtn.onclick = openSaveProfileModal;

  const exportAllBtn = document.getElementById('exportAllProfilesBtn');
  if (exportAllBtn) exportAllBtn.onclick = exportAllProfiles;

  const importBtn = document.getElementById('importProfilesBtn');
  if (importBtn) importBtn.onclick = openImportProfilesModal;
}

function attachProfileItemListeners() {
  document.querySelectorAll('.apply-profile-btn').forEach(btn => {
    btn.onclick = (e) => {
      const id = e.currentTarget.dataset.id;
      applyProfile(id);
    };
  });

  document.querySelectorAll('.compare-profile-btn').forEach(btn => {
    btn.onclick = (e) => openCompareModal(e.currentTarget.dataset.id);
  });

  document.querySelectorAll('.export-profile-btn').forEach(btn => {
    btn.onclick = (e) => {
      const id = e.currentTarget.dataset.id;
      exportProfile(id);
    };
  });

  document.querySelectorAll('.delete-profile-btn').forEach(btn => {
    btn.onclick = (e) => {
      const id = e.currentTarget.dataset.id;
      deleteProfile(id);
    };
  });
}

function openSaveProfileModal() {
  document.getElementById('profileNameInput').value = '';
  document.getElementById('saveProfileModal').classList.add('show');
  document.getElementById('profileNameInput').focus();
}

function closeSaveProfileModal() {
  document.getElementById('saveProfileModal').classList.remove('show');
}

function saveProfile() {
  const nameInput = document.getElementById('profileNameInput');
  const name = nameInput.value.trim();
  if (!name) {
    showAlert('Please enter a profile name.');
    return;
  }

  let host = '';
  try {
    if (currentState.currentUrl) {
      host = new URL(currentState.currentUrl).hostname;
    }
  } catch (e) {}

  const newProfile = {
    id: 'prof_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    name: name,
    host: host,
    created: Date.now(),
    localStorage: { ...currentState.localStorage },
    sessionStorage: { ...currentState.sessionStorage },
    cookies: JSON.parse(JSON.stringify(currentState.cookies || []))
  };

  chrome.storage.local.get(['storageProfiles'], (result) => {
    const profiles = result.storageProfiles || [];
    profiles.unshift(newProfile);
    chrome.storage.local.set({ storageProfiles: profiles }, () => {
      closeSaveProfileModal();
      showAlert(`Profile "${name}" saved!`, 'Success');
      if (currentState.activeTab === 'profiles') {
        loadProfiles();
      }
    });
  });
}

function applyProfile(profileId) {
  const profile = currentState.profiles.find(p => p.id === profileId);
  if (!profile) return;

  const doApply = () => runApplyProfile(profile);
  // Show exactly what will change (diff against the page's live data) before applying.
  const confirmApply = () => fetchLiveState((live) => {
    const diff = diffSnapshots(live, profile);
    showConfirm(
      "Apply Snapshot",
      '',
      doApply,
      {
        html: `<p style="margin: 0 0 10px;">Apply <b>${escapeHtml(profile.name)}</b> to this page? Local and session storage are replaced; saved cookies are set (other cookies are kept).</p>` +
              renderDiffHTML(diff, { leftLabel: 'Current page', rightLabel: 'Snapshot', cookieRemovalsKept: true }),
        okLabel: 'Apply'
      }
    );
  });

  let currentHost = '';
  try { currentHost = new URL(currentState.currentUrl).hostname; } catch (e) {}

  if (profile.host && currentHost && profile.host !== currentHost) {
    showConfirm(
      "Website Mismatch",
      `This snapshot was saved on "${profile.host}" but you are on "${currentHost}".\n\nRestoring cookies may fail.\n\nContinue anyway?`,
      () => setTimeout(confirmApply, 0)
    );
    return;
  }
  confirmApply();
}

function runApplyProfile(profile) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) return;
    
    // 1. Restore LocalStorage and SessionStorage
    chrome.tabs.sendMessage(tabs[0].id, {
      action: "bulkRestore",
      localStorage: profile.localStorage || {},
      sessionStorage: profile.sessionStorage || {}
    }, (response) => {
      if (chrome.runtime.lastError || (response && response.success === false)) {
        const msg = chrome.runtime.lastError ? chrome.runtime.lastError.message : response.error;
        showAlert(`Could not restore storage on this page: ${msg}`, 'Restore Failed');
        return;
      }

      // 2. Restore Cookies if any
      if (Array.isArray(profile.cookies) && profile.cookies.length > 0) {
        let restoredCount = 0;
        let failed = 0;
        profile.cookies.forEach(c => {
          // Restore each cookie to its own domain/path/partition, keeping host-only cookies host-only.
          const cookieDetails = cookieSetDetails(c);
          chrome.cookies.set(cookieDetails, (result) => {
            if (!result) failed++;
            restoredCount++;
            if (restoredCount === profile.cookies.length) {
              const note = failed ? `\n\n${failed} cookie(s) could not be set (expired, or blocked by the browser).` : '';
              showAlert(`Applied profile "${profile.name}" successfully!${note}`, 'Profile Applied');
              loadData();
            }
          });
        });
      } else {
        showAlert(`Applied profile "${profile.name}" successfully!`, 'Profile Applied');
        loadData();
      }
    });
  });
}

function deleteProfile(profileId) {
  const profile = currentState.profiles.find(p => p.id === profileId);
  if (!profile) return;

  showConfirm("Delete Snapshot", `Permanently delete snapshot "${profile.name}"?`, () => {
    chrome.storage.local.get(['storageProfiles'], (result) => {
      let profiles = result.storageProfiles || [];
      profiles = profiles.filter(p => String(p.id) !== String(profileId));
      chrome.storage.local.set({ storageProfiles: profiles }, () => {
        if (chrome.runtime.lastError) {
          showAlert('Failed to delete snapshot.');
          return;
        }
        loadProfiles();
      });
    });
  });
}

function exportProfile(profileId) {
  const profile = currentState.profiles.find(p => p.id === profileId);
  if (!profile) return;
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(profile, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `profile_${profile.name.replace(/\s+/g, '_')}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

function exportAllProfiles() {
  if (currentState.profiles.length === 0) return;
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(currentState.profiles, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `all_storage_profiles.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}
