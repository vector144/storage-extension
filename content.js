// inject.js (which proxies Storage methods) is registered in manifest.json as a
// MAIN-world content script, so no <script> tag is needed here. A tag would be
// blocked on pages with a strict CSP or Trusted Types (e.g. YouTube).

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

// --- IndexedDB access (used by the popup's IndexedDB tab) ---
// `var` + guard so the file can be injected again by the popup without redeclaration errors.
var StorageExtIDB = typeof StorageExtIDB !== 'undefined' ? StorageExtIDB : (() => {
  const reqToPromise = (req) => new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  // Open an existing database without creating or upgrading it.
  function open(name) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(name);
      req.onupgradeneeded = () => {
        // The database doesn't exist (any more); don't create an empty one.
        req.transaction.abort();
      };
      req.onsuccess = () => {
        const db = req.result;
        // Never block the page from upgrading its own database.
        db.onversionchange = () => db.close();
        resolve(db);
      };
      req.onerror = () => reject(req.error || new Error(`Could not open database "${name}"`));
      req.onblocked = () => reject(new Error(`Database "${name}" is blocked by another connection`));
    });
  }

  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  // Keys can be numbers, strings, Dates, binary or arrays of those. Encode
  // them into JSON so the popup can send them back for delete/put.
  function encodeKey(k) {
    if (k instanceof Date) return { $date: k.toISOString() };
    if (Array.isArray(k)) return k.map(encodeKey);
    if (k instanceof ArrayBuffer) return { $binary: bytesToBase64(new Uint8Array(k)) };
    if (ArrayBuffer.isView(k)) return { $binary: bytesToBase64(new Uint8Array(k.buffer, k.byteOffset, k.byteLength)) };
    return k;
  }

  function decodeKey(k) {
    if (Array.isArray(k)) return k.map(decodeKey);
    if (k && typeof k === 'object') {
      if ('$date' in k) return new Date(k.$date);
      if ('$binary' in k) return Uint8Array.from(atob(k.$binary), c => c.charCodeAt(0)).buffer;
    }
    return k;
  }

  // Convert a structured-clone value into JSON. `state.lossy` is set when
  // something can't round-trip (Dates, Blobs, Maps...), which disables editing.
  function toJSONSafe(v, state, depth = 0) {
    if (depth > 40) { state.lossy = true; return '[…]'; }
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') {
      if (Number.isFinite(v)) return v;
      state.lossy = true; return String(v);
    }
    if (typeof v === 'undefined') { state.lossy = true; return null; }
    if (typeof v === 'bigint') { state.lossy = true; return `${v}n`; }
    if (v instanceof Date) { state.lossy = true; return { $date: isNaN(v) ? null : v.toISOString() }; }
    if (typeof Blob !== 'undefined' && v instanceof Blob) { state.lossy = true; return `[${v.constructor.name} ${v.type || 'unknown type'}, ${v.size} bytes]`; }
    if (v instanceof ArrayBuffer) { state.lossy = true; return `[ArrayBuffer ${v.byteLength} bytes]`; }
    if (ArrayBuffer.isView(v)) { state.lossy = true; return `[${v.constructor.name} ${v.byteLength} bytes]`; }
    if (v instanceof Map) { state.lossy = true; return { $map: Array.from(v, ([a, b]) => [toJSONSafe(a, state, depth + 1), toJSONSafe(b, state, depth + 1)]) }; }
    if (v instanceof Set) { state.lossy = true; return { $set: Array.from(v, x => toJSONSafe(x, state, depth + 1)) }; }
    if (v instanceof RegExp) { state.lossy = true; return String(v); }
    if (Array.isArray(v)) return v.map(x => toJSONSafe(x, state, depth + 1));
    if (typeof v === 'object') {
      const out = {};
      for (const [k, val] of Object.entries(v)) out[k] = toJSONSafe(val, state, depth + 1);
      return out;
    }
    state.lossy = true;
    return String(v);
  }

  async function list() {
    if (!indexedDB.databases) throw new Error('This browser cannot list IndexedDB databases.');
    const infos = await indexedDB.databases();
    const out = [];
    for (const info of infos) {
      if (!info.name) continue;
      try {
        const db = await open(info.name);
        const names = Array.from(db.objectStoreNames);
        let stores = [];
        if (names.length) {
          const tx = db.transaction(names, 'readonly');
          stores = await Promise.all(names.map(async (n) => {
            const s = tx.objectStore(n);
            return {
              name: n,
              keyPath: s.keyPath,
              autoIncrement: s.autoIncrement,
              indexes: Array.from(s.indexNames),
              count: await reqToPromise(s.count())
            };
          }));
        }
        out.push({ name: info.name, version: db.version, stores });
        db.close();
      } catch (e) {
        out.push({ name: info.name, version: info.version, stores: [], error: e.message || String(e) });
      }
    }
    return { databases: out };
  }

  async function records(dbName, storeName, offset = 0, limit = 50) {
    const db = await open(dbName);
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const countReq = store.count();
        const rows = [];
        let skipped = offset === 0;
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) return;
          if (!skipped) {
            skipped = true;
            cursor.advance(offset);
            return;
          }
          const state = { lossy: false };
          rows.push({
            key: encodeKey(cursor.primaryKey),
            value: toJSONSafe(cursor.value, state),
            lossy: state.lossy
          });
          if (rows.length < limit) cursor.continue();
        };
        tx.oncomplete = () => resolve({
          records: rows,
          total: countReq.result,
          keyPath: store.keyPath,
          autoIncrement: store.autoIncrement
        });
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
      });
    } finally {
      db.close();
    }
  }

  async function write(dbName, storeName, fn) {
    const db = await open(dbName);
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        fn(tx.objectStore(storeName));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
      });
      return {};
    } finally {
      db.close();
    }
  }

  async function handle(req) {
    switch (req.action) {
      case 'idbList':
        return list();
      case 'idbRecords':
        return records(req.db, req.store, req.offset, req.limit);
      case 'idbDelete':
        return write(req.db, req.store, s => s.delete(decodeKey(req.key)));
      case 'idbPut':
        return write(req.db, req.store, s => {
          if (s.keyPath !== null) s.put(req.value);
          else s.put(req.value, decodeKey(req.key));
        });
      case 'idbClear':
        return write(req.db, req.store, s => s.clear());
      default:
        throw new Error('Unknown IndexedDB action');
    }
  }

  return { handle };
})();

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (typeof request.action === 'string' && request.action.startsWith('idb')) {
    StorageExtIDB.handle(request)
      .then(result => sendResponse({ success: true, ...result }))
      .catch(e => sendResponse({ success: false, error: (e && e.message) || String(e) }));
    return true;
  }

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

      // Replace a storage area with the snapshot, logging each key-level change
      // (as 'rollback') so the restore shows in History and can itself be undone.
      const restoreArea = (storage, source, snapshot) => {
        if (!snapshot) return;
        const before = {};
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          before[k] = storage.getItem(k);
        }
        storage.clear();
        Object.entries(snapshot).forEach(([key, value]) => {
          storage.setItem(key, value);
        });
        if (!chrome.runtime?.id) return;
        const keys = new Set([...Object.keys(before), ...Object.keys(snapshot)]);
        keys.forEach(key => {
          const oldValue = key in before ? before[key] : null;
          const newValue = key in snapshot ? String(snapshot[key]) : null;
          if (oldValue === newValue) return;
          chrome.runtime.sendMessage({ action: 'logChange', source, type: 'rollback', key, oldValue, newValue });
        });
      };

      restoreArea(localStorage, 'localStorage', ls);
      restoreArea(sessionStorage, 'sessionStorage', ss);

      sendResponse({ success: true });
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  } else {
    sendResponse({ success: false, error: "Unknown action" });
  }
  return true; 
});
