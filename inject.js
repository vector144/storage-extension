(function() {
  // Only patch once per page, even if the content script is injected again
  // (e.g. after the extension reloads); otherwise every change is logged twice.
  if (window.__storageExtPatched) return;
  window.__storageExtPatched = true;

  const storagePrototypes = [localStorage, sessionStorage];
  storagePrototypes.forEach(storage => {
    const originalSetItem = storage.setItem;
    const originalRemoveItem = storage.removeItem;
    const originalClear = storage.clear;
    const type = storage === localStorage ? 'localStorage' : 'sessionStorage';

    storage.setItem = function(key, value) {
      const oldValue = storage.getItem(key);
      originalSetItem.apply(this, arguments);
      window.dispatchEvent(new CustomEvent('storage_change_detected', {
        detail: { 
          source: type, 
          type: oldValue === null ? 'added' : 'updated', 
          key, 
          oldValue, 
          newValue: value 
        }
      }));
    };

    storage.removeItem = function(key) {
      const oldValue = storage.getItem(key);
      originalRemoveItem.apply(this, arguments);
      window.dispatchEvent(new CustomEvent('storage_change_detected', {
        detail: { source: type, type: 'deleted', key, oldValue, newValue: null }
      }));
    };

    storage.clear = function() {
      originalClear.apply(this, arguments);
      window.dispatchEvent(new CustomEvent('storage_change_detected', {
        detail: { source: type, type: 'cleared', key: null, oldValue: null, newValue: null }
      }));
    };
  });
})();
