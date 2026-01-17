// Inject script to proxy Storage methods
const script = document.createElement('script');
script.src = chrome.runtime.getURL('inject.js');
(document.head || document.documentElement).appendChild(script);
script.onload = function() {
  this.remove();
};

// Listen for changes from the injected script
window.addEventListener('storage_change_detected', (e) => {
  // Check if extension context is still valid
  if (chrome.runtime?.id) {
    chrome.runtime.sendMessage({
      action: 'logChange',
      ...e.detail
    });
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "getAllStorage") {
    const localStorageData = {};
    const sessionStorageData = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        localStorageData[key] = localStorage.getItem(key);
      }
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        sessionStorageData[key] = sessionStorage.getItem(key);
      }
    } catch (e) {
      console.error("Error accessing storage:", e);
    }
    sendResponse({ localStorage: localStorageData, sessionStorage: sessionStorageData });
  } else if (request.action === "rollback") {
    try {
      const storage = request.source === 'localStorage' ? localStorage : sessionStorage;
      const oldValue = storage.getItem(request.key);
      if (request.oldValue === null) {
        storage.removeItem(request.key);
      } else {
        storage.setItem(request.key, request.oldValue);
      }
      // Log rollback
      if (chrome.runtime?.id) {
        chrome.runtime.sendMessage({
          action: 'logChange',
          source: request.source,
          type: 'rollback',
          key: request.key,
          oldValue: oldValue,
          newValue: request.oldValue
        });
      }
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  } else if (request.action === "setStorageItem") {
    try {
      const storage = request.type === "localStorage" ? localStorage : sessionStorage;
      const oldValue = storage.getItem(request.key);
      storage.setItem(request.key, request.value);
      
      if (chrome.runtime?.id) {
        chrome.runtime.sendMessage({
          action: 'logChange',
          source: request.type,
          type: oldValue === null ? 'added' : 'updated',
          key: request.key,
          oldValue: oldValue,
          newValue: request.value
        });
      }
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  } else if (request.action === "removeStorageItem") {
    try {
      const storage = request.type === "localStorage" ? localStorage : sessionStorage;
      const oldValue = storage.getItem(request.key);
      storage.removeItem(request.key);
      
      if (chrome.runtime?.id) {
        chrome.runtime.sendMessage({
          action: 'logChange',
          source: request.type,
          type: 'deleted',
          key: request.key,
          oldValue: oldValue,
          newValue: null
        });
      }
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  } else if (request.action === "clearLocalStorage") {
    try {
      localStorage.clear();
      if (chrome.runtime?.id) {
        chrome.runtime.sendMessage({ action: 'logChange', source: 'localStorage', type: 'cleared', key: null, oldValue: null, newValue: null });
      }
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  } else if (request.action === "clearSessionStorage") {
    try {
      sessionStorage.clear();
      if (chrome.runtime?.id) {
        chrome.runtime.sendMessage({ action: 'logChange', source: 'sessionStorage', type: 'cleared', key: null, oldValue: null, newValue: null });
      }
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  } else if (request.action === "removeStorageItems") {
    try {
      const { type, keys } = request;
      const storage = type === "localStorage" ? localStorage : sessionStorage;
      if (Array.isArray(keys)) {
        keys.forEach(key => {
          const oldValue = storage.getItem(key);
          storage.removeItem(key);
          if (chrome.runtime?.id) {
            chrome.runtime.sendMessage({ action: 'logChange', source: type, type: 'deleted', key: key, oldValue: oldValue, newValue: null });
          }
        });
      }
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  } else if (request.action === "bulkSetStorage") {
    try {
      const { type, data } = request;
      const storage = type === "localStorage" ? localStorage : sessionStorage;
      Object.entries(data).forEach(([key, value]) => {
        const val = typeof value === 'object' ? JSON.stringify(value) : String(value);
        const oldValue = storage.getItem(key);
        storage.setItem(key, val);
        if (chrome.runtime?.id) {
          chrome.runtime.sendMessage({ action: 'logChange', source: type, type: oldValue === null ? 'added' : 'updated', key: key, oldValue: oldValue, newValue: val });
        }
      });
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  } else if (request.action === "bulkRestore") {
    try {
      const { localStorage: ls, sessionStorage: ss } = request;
      
      // Clear all first
      localStorage.clear();
      sessionStorage.clear();

      // Restore LocalStorage
      if (ls) {
        Object.entries(ls).forEach(([key, value]) => {
          localStorage.setItem(key, value);
        });
      }

      // Restore SessionStorage
      if (ss) {
        Object.entries(ss).forEach(([key, value]) => {
          sessionStorage.setItem(key, value);
        });
      }
      
      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  } else {
    sendResponse({ success: false, error: "Unknown action" });
  }
  return true; 
});
