// Storage History Management
const MAX_HISTORY = 100;
let isProcessingHistory = false;
const historyQueue = [];

async function processQueue() {
  if (isProcessingHistory || historyQueue.length === 0) return;
  isProcessingHistory = true;
  
  const entry = historyQueue.shift();
  try {
    const { storageHistory = [] } = await chrome.storage.local.get('storageHistory');
    const newEntry = {
      id: Date.now() + Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      ...entry
    };
    
    storageHistory.unshift(newEntry);
    if (storageHistory.length > MAX_HISTORY) storageHistory.pop();
    
    await chrome.storage.local.set({ storageHistory });
  } catch (e) {
    console.error('History logging error:', e);
  } finally {
    isProcessingHistory = false;
    processQueue();
  }
}

function logHistory(entry) {
  historyQueue.push(entry);
  processQueue();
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
    if (cause === 'explicit' || cause === 'expired' || cause === 'evicted') {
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
  });
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "logChange") {
    logHistory({
      source: request.source, // 'localStorage' or 'sessionStorage'
      action: request.type,   // 'added', 'updated', 'deleted', 'cleared'
      key: request.key,
      oldValue: request.oldValue,
      newValue: request.newValue,
      url: sender.tab?.url
    });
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
  // ... rest of existing background logic ...
});
