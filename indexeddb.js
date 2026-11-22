// IndexedDB viewer tab: lists the page's databases and object stores, pages
// through records, and lets you view (JSON tree), edit, delete and clear.
// All database access happens in content.js (the page's origin).

currentState.idb = {
  databases: null,   // [{ name, version, stores: [{ name, count, keyPath, autoIncrement }] }]
  view: null,        // null = database list, or { db, store }
  records: [],
  total: 0,
  keyPath: null,
  error: null,
  blocked: false
};

const IDB_PAGE_SIZE = 50;
let idbEditing = null;

function idbRequest(message, callback) {
  sendToTab(currentState.tabId, message, (err, response) => {
    if (err) { callback({ message: err, blocked: true }); return; }
    if (!response) { callback({ message: 'No response from the page' }); return; }
    if (!response.success) { callback({ message: response.error || 'Request failed' }); return; }
    callback(null, response);
  });
}

function loadIndexedDB(options = {}) {
  const st = currentState.idb;
  if (st.view) {
    loadIdbRecords(false);
    return;
  }
  idbRequest({ action: 'idbList' }, (err, res) => {
    setLoading(false);
    st.error = err ? err.message : null;
    st.blocked = !!(err && err.blocked);
    st.databases = err ? [] : res.databases;
    render();
  });
}

function loadIdbRecords(append) {
  const st = currentState.idb;
  const offset = append ? st.records.length : 0;
  idbRequest({
    action: 'idbRecords',
    db: st.view.db,
    store: st.view.store,
    offset,
    limit: IDB_PAGE_SIZE
  }, (err, res) => {
    setLoading(false);
    if (err) {
      st.error = err.message;
      st.blocked = !!err.blocked;
      render();
      return;
    }
    st.error = null;
    st.blocked = false;
    st.records = append ? st.records.concat(res.records) : res.records;
    st.total = res.total;
    st.keyPath = res.keyPath;
    render();
  });
}

function idbKeyText(key) {
  return typeof key === 'string' ? key : JSON.stringify(key);
}

function idbValueText(value) {
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function renderIndexedDB() {
  const content = document.getElementById('content');
  const st = currentState.idb;

  if (st.blocked) {
    renderConnectionLost(content);
    return;
  }

  if (st.error) {
    content.innerHTML = `
      <div class="empty notice-panel">
        <div class="notice-title">Couldn't read IndexedDB</div>
        <div class="notice-body">${escapeHtml(st.error)}</div>
        <button id="idbRetryBtn" class="action-btn primary">Try again</button>
      </div>`;
    document.getElementById('idbRetryBtn').onclick = () => { st.view = null; loadData(); };
    return;
  }

  if (st.view) {
    renderIdbStore(content);
    return;
  }

  const term = currentState.searchTerm;
  const dbs = (st.databases || []).filter(db =>
    !term || db.name.toLowerCase().includes(term) || db.stores.some(s => s.name.toLowerCase().includes(term)));

  if (!st.databases || st.databases.length === 0) {
    content.innerHTML = `<div class="empty">This page has no IndexedDB databases</div>`;
    return;
  }
  if (dbs.length === 0) {
    content.innerHTML = `<div class="empty">No databases or stores match this search</div>`;
    return;
  }

  content.innerHTML = dbs.map(db => `
    <div class="storage-item idb-db">
      <div class="key-label" style="padding-right: 0;">
        🗄️ ${escapeHtml(db.name)} <span class="size-chip">v${escapeHtml(String(db.version ?? '?'))}</span>
      </div>
      ${db.error ? `<div class="idb-error">${escapeHtml(db.error)}</div>` : ''}
      <div class="idb-stores">
        ${db.stores.length === 0 && !db.error ? '<div class="idb-empty-note">No object stores</div>' : ''}
        ${db.stores.map(s => `
          <button class="idb-store-row" data-db="${encodeURIComponent(db.name)}" data-store="${encodeURIComponent(s.name)}">
            <span class="idb-store-name">${escapeHtml(s.name)}</span>
            <span class="idb-store-meta">${s.count} record${s.count === 1 ? '' : 's'}${s.keyPath !== null && s.keyPath !== undefined ? ` · key: ${escapeHtml(JSON.stringify(s.keyPath))}` : ''}${s.autoIncrement ? ' · auto' : ''}</span>
          </button>`).join('')}
      </div>
    </div>`).join('');

  content.querySelectorAll('.idb-store-row').forEach(row => {
    row.onclick = () => {
      st.view = { db: decodeURIComponent(row.dataset.db), store: decodeURIComponent(row.dataset.store) };
      st.records = [];
      setLoading(true);
      loadIdbRecords(false);
    };
  });
}

function renderIdbStore(content) {
  const st = currentState.idb;
  const rows = st.records
    .map((r, index) => ({ ...r, index, keyText: idbKeyText(r.key), valueText: idbValueText(r.value) }))
    .filter(r => matchesSearch({ key: r.keyText, value: r.valueText }));

  let html = `
    <div class="idb-breadcrumb">
      <button id="idbBackBtn" class="action-btn" title="Back to databases">← Databases</button>
      <span class="idb-path">${escapeHtml(st.view.db)} › <b>${escapeHtml(st.view.store)}</b></span>
      <button id="idbClearBtn" class="action-btn idb-clear" title="Delete every record in this store">Clear store</button>
    </div>
    <div class="idb-count">Showing ${st.records.length} of ${st.total} record${st.total === 1 ? '' : 's'}${rows.length !== st.records.length ? ` · ${rows.length} match` : ''}</div>`;

  if (rows.length === 0) {
    html += `<div class="empty">${st.total ? 'No records match this search' : 'This store is empty'}</div>`;
  }

  rows.forEach(r => {
    const isObject = r.value !== null && typeof r.value === 'object';
    const expanded = currentState.expandedKeys.has(`idb:${r.keyText}`);
    html += `
      <div class="storage-item" data-index="${r.index}">
        <div class="item-actions">
          ${isObject ? `<button class="action-btn idb-tree-btn" title="Inspect JSON tree" style="color: #2563eb;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v8M12 14v8M2 12h8M14 12h8"/></svg>
          </button>` : ''}
          <button class="action-btn idb-expand-btn" title="Expand value">${ICONS.expand}</button>
          <button class="action-btn idb-copy-btn" title="Copy value">${ICONS.copy}</button>
          ${r.lossy
            ? `<span class="idb-lossy" title="Contains Dates, binary data, Maps or similar that can't be edited as JSON">read-only</span>`
            : `<button class="action-btn idb-edit-btn" title="Edit">${ICONS.edit}</button>`}
          <button class="action-btn idb-delete-btn delete" title="Delete record">${ICONS.delete}</button>
        </div>
        <div class="meta">
          <div class="key-label">${escapeHtml(truncate(r.keyText, 80))}<span class="size-chip">${formatBytes(r.valueText.length * 2)}</span></div>
          <div class="value-text${expanded ? ' expanded' : ''}">${escapeHtml(r.valueText)}</div>
        </div>
      </div>`;
  });

  if (st.records.length < st.total) {
    html += `<button id="idbMoreBtn" class="action-btn idb-more">Load ${Math.min(IDB_PAGE_SIZE, st.total - st.records.length)} more</button>`;
  }

  const wrapper = document.getElementById('content-wrapper');
  const scrollTop = wrapper.scrollTop;
  content.innerHTML = html;
  wrapper.scrollTop = scrollTop;

  document.getElementById('idbBackBtn').onclick = () => {
    st.view = null;
    loadData();
  };
  document.getElementById('idbClearBtn').onclick = () => {
    showConfirm('Clear store', `Delete all ${st.total} records in "${st.view.store}"? This can't be undone.`, () => {
      idbRequest({ action: 'idbClear', db: st.view.db, store: st.view.store }, (err) => {
        if (err) showAlert(`Could not clear the store: ${err.message}`);
        loadIdbRecords(false);
      });
    }, { okLabel: 'Clear store' });
  };
  const more = document.getElementById('idbMoreBtn');
  if (more) more.onclick = () => loadIdbRecords(true);

  const recordFor = (el) => st.records[Number(el.closest('.storage-item').dataset.index)];

  content.querySelectorAll('.idb-expand-btn').forEach(btn => {
    btn.onclick = () => {
      const r = recordFor(btn);
      const valueEl = btn.closest('.storage-item').querySelector('.value-text');
      valueEl.classList.toggle('expanded');
      const id = `idb:${idbKeyText(r.key)}`;
      if (valueEl.classList.contains('expanded')) currentState.expandedKeys.add(id);
      else currentState.expandedKeys.delete(id);
    };
  });
  content.querySelectorAll('.idb-copy-btn').forEach(btn => {
    btn.onclick = () => copyText(idbValueText(recordFor(btn).value), 'Value copied');
  });
  content.querySelectorAll('.idb-tree-btn').forEach(btn => {
    btn.onclick = () => {
      const r = recordFor(btn);
      openJsonTreeModal(idbKeyText(r.key), JSON.stringify(r.value), {
        onSave: r.lossy ? null : (newValue, done) => idbPutRecord(r, JSON.parse(newValue), done)
      });
    };
  });
  content.querySelectorAll('.idb-edit-btn').forEach(btn => {
    btn.onclick = () => openIdbEditModal(recordFor(btn));
  });
  content.querySelectorAll('.idb-delete-btn').forEach(btn => {
    btn.onclick = () => {
      const r = recordFor(btn);
      showConfirm('Delete record', `Delete the record with key ${truncate(idbKeyText(r.key), 60)}? This can't be undone.`, () => {
        idbRequest({ action: 'idbDelete', db: st.view.db, store: st.view.store, key: r.key }, (err) => {
          if (err) showAlert(`Could not delete the record: ${err.message}`);
          loadIdbRecords(false);
        });
      }, { okLabel: 'Delete' });
    };
  });
}

function idbPutRecord(record, value, done) {
  const st = currentState.idb;
  idbRequest({ action: 'idbPut', db: st.view.db, store: st.view.store, key: record.key, value }, (err) => {
    done(err ? err.message : null);
    if (!err) loadIdbRecords(false);
  });
}

function openIdbEditModal(record) {
  idbEditing = record;
  document.getElementById('idbEditKey').textContent = `Key: ${idbKeyText(record.key)}`;
  document.getElementById('idbEditInput').value = JSON.stringify(record.value, null, 2);
  document.getElementById('idbEditError').textContent = '';
  document.getElementById('idbEditModal').classList.add('show');
}

function closeIdbEditModal() {
  idbEditing = null;
  document.getElementById('idbEditModal').classList.remove('show');
}

function saveIdbEdit() {
  if (!idbEditing) return;
  let value;
  try {
    value = JSON.parse(document.getElementById('idbEditInput').value);
  } catch (e) {
    document.getElementById('idbEditError').textContent = `Invalid JSON: ${e.message}`;
    return;
  }
  idbPutRecord(idbEditing, value, (err) => {
    if (err) {
      document.getElementById('idbEditError').textContent = err;
      return;
    }
    closeIdbEditModal();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('cancelIdbEdit').addEventListener('click', closeIdbEditModal);
  document.getElementById('saveIdbEdit').addEventListener('click', saveIdbEdit);
});
