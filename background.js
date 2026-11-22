// Storage History Management
//
// Settings (chrome.storage.local "settings"), edited from the popup's Settings dialog:
//   recordHistory  – log changes at all
//   recordValues   – keep old/new values (off = only key + action are kept, values masked)
//   recordCookies  – log cookie changes (cookies change constantly on most sites)
//   historyLimit   – max entries kept
//   siteFilter     – newline-separated hosts; when non-empty only these sites (and subdomains) are logged
const DEFAULT_SETTINGS = {
  recordHistory: true,
  recordValues: true,
  recordCookies: true,
  historyLimit: 100,
  siteFilter: ''
};

let settings = { ...DEFAULT_SETTINGS };
let watchedKeys = [];

const ready = chrome.storage.local.get(['settings', 'watchedKeys']).then((data) => {
  settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  watchedKeys = data.watchedKeys || [];
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.settings) settings = { ...DEFAULT_SETTINGS, ...(changes.settings.newValue || {}) };
  if (changes.watchedKeys) watchedKeys = changes.watchedKeys.newValue || [];
});

function hostMatches(host, pattern) {
  host = String(host || '').replace(/^\./, '').toLowerCase();
  pattern = String(pattern || '').trim().replace(/^\*?\./, '').toLowerCase();
  return !!pattern && (host === pattern || host.endsWith('.' + pattern));
}

function isSiteAllowed(host) {
  const patterns = String(settings.siteFilter || '').split(/[\n,]/).map(s => s.trim()).filter(Boolean);
  if (patterns.length === 0) return true;
  return patterns.some(p => hostMatches(host, p));
}

let isProcessingHistory = false;
const historyQueue = [];

async function processQueue() {
  if (isProcessingHistory || historyQueue.length === 0) return;
  isProcessingHistory = true;

  const entry = historyQueue.shift();
  try {
    const { storageHistory = [] } = await chrome.storage.local.get('storageHistory');
    const newEntry = {
      id: Date.now() + Math.random().toString(36).slice(2, 11),
      timestamp: Date.now(),
      ...entry
    };

    storageHistory.unshift(newEntry);
    const limit = Math.max(10, Number(settings.historyLimit) || DEFAULT_SETTINGS.historyLimit);
    if (storageHistory.length > limit) storageHistory.length = limit;

    await chrome.storage.local.set({ storageHistory });
  } catch (e) {
    console.error('History logging error:', e);
  } finally {
    isProcessingHistory = false;
    processQueue();
  }
}

async function logHistory(entry, host) {
  await ready;
  if (!settings.recordHistory) return;
  if (entry.source === 'cookies' && !settings.recordCookies) return;
  if (!isSiteAllowed(host)) return;
  if (!settings.recordValues) {
    entry = { ...entry, oldValue: null, newValue: null, masked: true };
  }
  historyQueue.push(entry);
  processQueue();
}

// --- Watched keys: notify when a watched key changes ---
const lastNotified = new Map();

async function checkWatched({ source, key, host, origin, action, tabId }) {
  await ready;
  if (!key || watchedKeys.length === 0) return;
  const match = watchedKeys.find(w => {
    if (source === 'cookies') {
      return w.area === 'cookies' && w.key === key && (hostMatches(host, w.host) || hostMatches(w.host, host));
    }
    return w.area === source && w.key === key && w.origin === origin;
  });
  if (!match) return;

  // Throttle: at most one notification per watched key every 5 seconds
  const id = `${match.area}|${match.origin || match.host}|${match.key}`;
  const now = Date.now();
  if (now - (lastNotified.get(id) || 0) < 5000) return;
  lastNotified.set(id, now);

  const where = match.area === 'cookies' ? 'Cookie' : (match.area === 'localStorage' ? 'Local storage' : 'Session storage');
  try {
    chrome.notifications.create(`watch-${now}`, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: `Watched key ${action}`,
      message: `${where} "${key}" was ${action} on ${host || origin}.`,
      priority: 0
    });
  } catch (e) {
    console.warn('Notification failed:', e);
  }
  if (tabId != null) {
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#b45309' }).catch(() => {});
    chrome.action.setBadgeText({ tabId, text: '!' }).catch(() => {});
  }
}

// Monitor Cookie Changes
const cookieOverwriteMap = new Map();

chrome.cookies.onChanged.addListener(async (changeInfo) => {
  const { cause, cookie, removed } = changeInfo;
  const cookieKey = `${cookie.domain}${cookie.path}${cookie.name}`;

  if (removed && cause === 'overwrite') {
    // Store the old value temporarily to use in the subsequent 'explicit' set event
    cookieOverwriteMap.set(cookieKey, cookie.value);
    return;
  }

  let type = 'added';
  let oldValue = null;

  if (removed) {
    if (cause === 'explicit' || cause === 'expired' || cause === 'evicted' || cause === 'expired_overwrite') {
      type = 'deleted';
      oldValue = cookie.value;
    } else return; // Already handled (overwrite)
  } else {
    // Not removed - it's a set event
    if (cookieOverwriteMap.has(cookieKey)) {
      type = 'updated';
      oldValue = cookieOverwriteMap.get(cookieKey);
      cookieOverwriteMap.delete(cookieKey);
    } else {
      type = 'added';
      oldValue = null;
    }
  }

  const host = cookie.domain.replace(/^\./, '');
  checkWatched({ source: 'cookies', key: cookie.name, host, action: type });

  logHistory({
    source: 'cookies',
    action: type,
    key: cookie.name,
    oldValue: oldValue,
    newValue: removed ? null : cookie.value,
    domain: cookie.domain,
    path: cookie.path,
    expirationDate: cookie.expirationDate,
    hostOnly: cookie.hostOnly,
    httpOnly: cookie.httpOnly,
    sameSite: cookie.sameSite,
    secure: cookie.secure,
    session: cookie.session
  }, host);
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "logChange") {
    let host = '';
    let origin = '';
    try {
      const u = new URL(sender.tab?.url || sender.url || '');
      host = u.hostname;
      origin = u.origin;
    } catch (e) {}

    checkWatched({
      source: request.source,
      key: request.key,
      host,
      origin,
      action: request.type,
      tabId: sender.tab?.id
    });

    logHistory({
      source: request.source, // 'localStorage' or 'sessionStorage'
      action: request.type,   // 'added', 'updated', 'deleted', 'cleared', 'rollback'
      key: request.key,
      oldValue: request.oldValue,
      newValue: request.newValue,
      url: sender.tab?.url
    }, host);
  } else if (request.action === "getHistory") {
    chrome.storage.local.get("storageHistory", (data) => {
      sendResponse({ history: data.storageHistory || [] });
    });
    return true;
  } else if (request.action === "clearHistory") {
    chrome.storage.local.set({ storageHistory: [] }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
});
