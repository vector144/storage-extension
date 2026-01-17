// State Management
let currentState = {
  localStorage: {},
  sessionStorage: {},
  cookies: [],
  history: [],
  activeTab: 'localStorage',
  searchTerm: '',
  editingItem: null, 
  deletingItem: null,
  currentUrl: null
};

// Icons (Simple SVGs)
const ICONS = {
  copy: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`,
  edit: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`,
  delete: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`,
  expand: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`,
  moon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`,
  sun: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`,
  jwt: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="M12 8v4"></path><path d="M12 16h.01"></path></svg>`
};

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  loadData();
  setupEventListeners();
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
    tab.addEventListener('click', (e) => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      e.target.classList.add('active');
      currentState.activeTab = e.target.dataset.tab;
      loadData(); // This will call loadHistory() if activeTab is 'history'
    });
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

function loadData() {
  // Show loading after a small delay to prevent flicker for fast loads
  clearTimeout(loadingTimeout);
  loadingTimeout = setTimeout(() => {
    const loading = document.getElementById("loading");
    if (loading) loading.style.display = "block";
  }, 150);

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) {
      clearTimeout(loadingTimeout);
      const loading = document.getElementById("loading");
      if (loading) loading.style.display = "none";
      return;
    }
    const url = tabs[0].url;
    currentState.currentUrl = url;

    if (currentState.activeTab === 'history') {
      loadHistory();
      return;
    }

    if (currentState.activeTab === 'profiles') {
      loadProfiles();
      return;
    }

    chrome.tabs.sendMessage(tabs[0].id, { action: "getAllStorage" }, (response) => {
      if (chrome.runtime.lastError) {
        console.warn('Communication error:', chrome.runtime.lastError.message);
        document.getElementById("content").innerHTML = `
          <div class="empty" style="padding: 20px; text-align: center;">
            <p style="color: #ef4444; font-weight: 600;">Connection Lost</p>
            <p style="font-size: 11px; margin-top: 8px;">The connection to the website was interrupted (happens after extension updates).</p>
            <button class="action-btn primary" onclick="chrome.tabs.reload(null);" style="margin-top: 12px; width: auto; padding: 6px 16px;">Refresh Website</button>
          </div>`;
        currentState.localStorage = {};
        currentState.sessionStorage = {};
      } else if (response) {
        currentState.localStorage = response.localStorage || {};
        currentState.sessionStorage = response.sessionStorage || {};
      } else {
        currentState.localStorage = {};
        currentState.sessionStorage = {};
      }

      chrome.cookies.getAll({ url: url }, (cookies) => {
        if (chrome.runtime.lastError) {
          console.error('Cookie API error:', chrome.runtime.lastError);
          currentState.cookies = [];
        } else {
          currentState.cookies = cookies || [];
        }

        clearTimeout(loadingTimeout);
        const loading = document.getElementById("loading");
        if (loading) loading.style.display = "none";
        render();
      });
    });
  });
}

function render() {
  const content = document.getElementById("content");
  let items = [];
  let html = '';

  // Filter Data based on Active Tab
  if (currentState.activeTab === 'history') {
    renderHistory();
    return;
  }

  if (currentState.activeTab === 'localStorage') {
    items = Object.entries(currentState.localStorage).map(([key, value]) => ({ key, value }));
  } else if (currentState.activeTab === 'sessionStorage') {
    items = Object.entries(currentState.sessionStorage).map(([key, value]) => ({ key, value }));
  } else if (currentState.activeTab === 'cookies') {
    items = currentState.cookies.map(c => ({
      key: c.name,
      value: c.value,
      isCookie: true,
      raw: c
    }));
  }

  // Filter Search
  if (currentState.searchTerm) {
    items = items.filter(item =>
      item.key.toLowerCase().includes(currentState.searchTerm) ||
      String(item.value).toLowerCase().includes(currentState.searchTerm)
    );
  }

  if (items.length === 0) {
    content.innerHTML = '<div class="empty">No data found</div>';
    return;
  }

  items.forEach(item => {
    html += createItemHTML(item);
  });

  content.innerHTML = html;
  attachItemListeners();
}

function createItemHTML(item) {
  let metaHtml = '';
  let jwtBtn = '';
  
  if (item.isCookie && item.raw) {
    const expiry = item.raw.expirationDate 
      ? new Date(item.raw.expirationDate * 1000).toLocaleString() 
      : 'Session';
    
    const flags = [];
    if (item.raw.httpOnly) flags.push('<span class="tag http">HTTP</span>');
    if (item.raw.secure) flags.push('<span class="tag secure">SECURE</span>');
    if (item.raw.session) flags.push('<span class="tag session">SESS</span>');
    if (item.raw.sameSite) flags.push(`<span class="tag samesite">${item.raw.sameSite.toUpperCase()}</span>`);

    metaHtml = `
      <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 4px;">
        <div class="cookie-expiry">Expires: ${expiry}</div>
        <div class="cookie-tags" style="display: flex; gap: 3px;">
          ${flags.join('')}
        </div>
      </div>
    `;
  }

  // Check if value is a JWT
  if (isJWT(item.value)) {
    jwtBtn = `
      <button class="action-btn jwt-btn" title="Decode JWT" style="color: #f59e0b;">
        ${ICONS.jwt}
      </button>
    `;
    metaHtml += `<div class="cookie-expiry" style="color: #f59e0b;">JWT Token Detected</div>`;
  }

  return `
    <div class="storage-item" data-key="${encodeURIComponent(item.key)}" data-is-cookie="${item.isCookie || false}">
      <div class="item-actions">
        <!-- JWT Button -->
        ${jwtBtn}
        <!-- Expand Button -->
        <button class="action-btn expand-btn" title="Expand Value">${ICONS.expand}</button>
        <!-- Copy Button -->
        <button class="action-btn copy-btn" title="Copy" data-value="${encodeURIComponent(item.value)}">${ICONS.copy}</button>
        <!-- Edit/Delete Buttons (now enabled for cookies too) -->
        <button class="action-btn edit-btn" title="Edit">${ICONS.edit}</button>
        <button class="action-btn delete-btn delete" title="Delete">${ICONS.delete}</button>
      </div>
      <div class="meta">
        <div class="key-label">${escapeHtml(item.key)}</div>
        ${metaHtml}
        ${isBase64Image(item.value) ? `
          <div class="image-preview" style="margin: 8px 0; padding: 4px; background: var(--bg-secondary); border-radius: 6px; border: 1px solid var(--border); display: inline-block;">
            <img src="${item.value}" alt="Preview" style="max-width: 100%; max-height: 120px; object-fit: contain; display: block; border-radius: 4px;" loading="lazy" />
            <div style="font-size: 9px; color: var(--text-muted); margin-top: 4px; text-align: center; font-family: var(--font-mono);">Base64 Preview</div>
          </div>
        ` : ''}
        <div class="value-text">${formatValue(item.value)}</div>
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

  // Expand
  document.querySelectorAll('.expand-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const parent = e.target.closest('.storage-item');
      const valueText = parent.querySelector('.value-text');
      valueText.classList.toggle('expanded');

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
        // For cookies, find the cookie object
        const cookie = currentState.cookies.find(c => c.name === key);
        if (cookie) {
          openEditModal(key, cookie.value, true, cookie);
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
      openDeleteModal(key);
    });
  });
}

// --- CRUD Operations ---

function openDeleteModal(key) {
  currentState.deletingItem = key;
  document.getElementById('deleteItemKey').textContent = key;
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
    const cookie = currentState.cookies.find(c => c.name === key);
    if (cookie) {
      chrome.cookies.remove({
        url: `http${cookie.secure ? 's' : ''}://${cookie.domain}${cookie.path}`,
        name: cookie.name
      }, (details) => {
        if (details) {
          closeDeleteModal();
          loadData(); // Reload
        } else {
          alert("Failed to delete cookie.");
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
          alert("Failed to delete item.");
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
      alert("Invalid JSON syntax!\n\nPlease correct the error before saving.");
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
    
    const cookieDetails = {
      url: `http${secure ? 's' : ''}://${cookie.domain}${cookie.path}`,
      name: cookie.name,
      value: newValue,
      domain: cookie.domain,
      path: cookie.path,
      secure: secure,
      httpOnly: httpOnly,
      sameSite: cookie.sameSite
    };
    
    if (expirationDate) {
      cookieDetails.expirationDate = expirationDate;
    }
    
    chrome.cookies.set(cookieDetails, (newCookie) => {
      if (newCookie) {
        closeEditModal();
        loadData(); // Reload
      } else {
        showAlert("Failed to update cookie.");
      }
    });
  } else {
    // Edit localStorage/sessionStorage
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      chrome.tabs.sendMessage(tabs[0].id, {
        action: "setStorageItem",
        type: type,
        key: key,
        value: newValue
      }, (response) => {
        if (response && response.success) {
          closeEditModal();
          loadData(); // Reload
        } else {
          alert("Failed to save value. " + (response?.error || ''));
        }
      });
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
      domain: urlObj.hostname,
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

// --- Profiles Logic ---

function loadProfiles() {
  chrome.storage.local.get("storageProfiles", (data) => {
    clearTimeout(loadingTimeout);
    if (currentState.activeTab !== 'profiles') return;
    currentState.profiles = data.storageProfiles || [];
    renderProfiles();
  });
}

function renderProfiles() {
  const content = document.getElementById("content");
  const loading = document.getElementById("loading");
  
  // Ensure loading is hidden
  if (loading) loading.style.display = "none";
  
  const profiles = currentState.profiles;

  if (profiles.length === 0) {
    content.innerHTML = `
      <div class="empty">
        <div style="margin-bottom: 15px; color: var(--text-muted); opacity: 0.5;">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
            <circle cx="12" cy="13" r="4"></circle>
          </svg>
        </div>
        <p style="font-weight: 600; color: var(--text-main); margin-bottom: 5px;">No Snapshots Saved</p>
        <p style="font-size: 11px;">Save the current state of this page to restore it later.</p>
        <button id="createProfileBtn" class="action-btn primary" style="margin-top: 15px; width: auto; padding: 8px 16px;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: 6px;"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
          Create New Snapshot
        </button>
      </div>
    `;
    document.getElementById('createProfileBtn').addEventListener('click', openSaveProfileModal);
    return;
  }

  let html = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 0 4px;">
      <h3 style="margin: 0; font-size: 15px;">Saved Snapshots (${profiles.length})</h3>
      <button id="createProfileHeaderBtn" class="action-btn primary" style="padding: 6px 12px; font-size: 11px;">
        + New Snapshot
      </button>
    </div>
    <div style="display: flex; flex-direction: column; gap: 12px;">
  `;

  profiles.forEach(p => {
    const time = new Date(p.timestamp).toLocaleString();
    const itemCount = (Object.keys(p.data.localStorage || {}).length) + 
                      (Object.keys(p.data.sessionStorage || {}).length) + 
                      (p.data.cookies || []).length;

    html += `
      <div class="storage-item" style="border-left: 3px solid var(--accent); padding-left: 16px;">
        <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 8px;">
          <div>
            <div style="font-size: 14px; font-weight: 700; color: var(--text-main); margin-bottom: 4px;">${escapeHtml(p.name)}</div>
            <div style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">${time}</div>
          </div>
          <div style="display: flex; gap: 6px;">
            <button class="action-btn restore-profile-btn" data-id="${p.id}" title="Restore" style="color: #10b981; border-color: rgba(16, 185, 129, 0.3);">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>
            </button>
            <button class="action-btn delete-profile-btn" data-id="${p.id}" title="Delete" style="color: #ef4444; border-color: rgba(239, 68, 68, 0.3);">
              ${ICONS.delete}
            </button>
          </div>
        </div>
        <div style="font-size: 11px; color: var(--text-muted); display: flex; gap: 12px;">
          <span>Custom: <b>${Object.keys(p.data.localStorage || {}).length}</b> Local</span>
          <span><b>${Object.keys(p.data.sessionStorage || {}).length}</b> Session</span>
          <span><b>${(p.data.cookies || []).length}</b> Cookies</span>
        </div>
      </div>
    `;
  });

  html += '</div>';
  content.innerHTML = html;

  document.getElementById('createProfileHeaderBtn').addEventListener('click', openSaveProfileModal);
  
  document.querySelectorAll('.restore-profile-btn').forEach(btn => {
    btn.onclick = () => restoreProfile(btn.dataset.id);
  });
  
  document.querySelectorAll('.delete-profile-btn').forEach(btn => {
    btn.onclick = () => deleteProfile(btn.dataset.id);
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
  const name = document.getElementById('profileNameInput').value.trim();
  if (!name) {
    showAlert("Please enter a profile name");
    return;
  }

  // Gather current state
  const profileData = {
    localStorage: currentState.localStorage,
    sessionStorage: currentState.sessionStorage,
    cookies: currentState.cookies
  };

  chrome.storage.local.get("storageProfiles", (result) => {
    const profiles = result.storageProfiles || [];
    const newProfile = {
      id: Date.now().toString(),
      name: name,
      timestamp: Date.now(),
      url: currentState.currentUrl, // Optional: warn if restoring on different URL
      data: profileData
    };
    
    profiles.unshift(newProfile); // Add to top
    chrome.storage.local.set({ storageProfiles: profiles }, () => {
      closeSaveProfileModal();
      currentState.profiles = profiles;
      renderProfiles(); // Re-render if we are on profiles tab
      showAlert(`Snapshot "${name}" saved successfully!`);
    });
  });
}

function deleteProfile(id) {
  showConfirm("Delete Snapshot", "Are you sure you want to permanently delete this snapshot?", () => {
    chrome.storage.local.get("storageProfiles", (result) => {
      const profiles = result.storageProfiles || [];
      const updated = profiles.filter(p => p.id !== id);
      
      chrome.storage.local.set({ storageProfiles: updated }, () => {
        currentState.profiles = updated;
        renderProfiles();
      });
    });
  });
}

function restoreProfile(id) {
  const profile = currentState.profiles.find(p => p.id === id);
  if (!profile) return;

  const doRestore = () => {
    // Restore process
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) return;
      
      // Update loading status
      document.getElementById("loading").textContent = "Restoring...";
      document.getElementById("loading").style.display = "block";
      document.getElementById("content").innerHTML = "";

      chrome.tabs.sendMessage(tabs[0].id, {
        action: "bulkRestore", 
        localStorage: profile.data.localStorage,
        sessionStorage: profile.data.sessionStorage
      }, (response) => {
        
        // Restore Cookies
        const cookies = profile.data.cookies || [];
        cookies.forEach(c => {
          const details = {
            url: currentState.currentUrl, 
            name: c.name,
            value: c.value,
            path: c.path,
            secure: c.secure,
            httpOnly: c.httpOnly,
            storeId: c.storeId
          };
          if (c.domain && !c.hostOnly) details.domain = c.domain;
          if (c.expirationDate) details.expirationDate = c.expirationDate;
          if (c.sameSite) details.sameSite = c.sameSite;
          
          delete details.hostOnly;
          delete details.session;
          
          try {
            chrome.cookies.set(details);
          } catch(e) { console.error(e); }
        });

        showAlert(`Restored Snapshot "${profile.name}"!\n\nReloading page to apply changes...`);
        setTimeout(() => {
          chrome.tabs.reload(tabs[0].id);
          window.close(); // Close popup
        }, 1500);
      });
    });
  };

  if (profile.url && currentState.currentUrl) {
    let profileHost = '';
    let currentHost = '';
    try {
      profileHost = new URL(profile.url).hostname;
      currentHost = new URL(currentState.currentUrl).hostname;
    } catch(e) {}
    
    if (profileHost && currentHost && profileHost !== currentHost) {
      showConfirm("Website Mismatch", `Warning: This snapshot was saved on "${profileHost}" but you are currently on "${currentHost}".\n\nRestoring Cookies may fail.\n\nContinue anyway?`, doRestore);
      return;
    }
  }

  showConfirm("Restore Snapshot", `Restore snapshot "${profile.name}"?\n\nThis will OVERWRITE all current LocalStorage, SessionStorage, and Cookies.`, doRestore);
}

// Ensure this variable exists globally
let confirmCallback = null;

function showConfirm(title, message, onConfirm) {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMessage').innerText = message;
  document.getElementById('confirmModal').classList.add('show');
  
  const okBtn = document.getElementById('confirmOkBtn');
  const cancelBtn = document.getElementById('confirmCancelBtn');
  
  // Use onclick to replace any previous handler cleanly
  okBtn.onclick = () => {
    document.getElementById('confirmModal').classList.remove('show');
    if (onConfirm) onConfirm();
  };
  
  cancelBtn.onclick = () => {
    document.getElementById('confirmModal').classList.remove('show');
  };
}

function deleteProfile(id) {
  showConfirm("Delete Snapshot", "Are you sure you want to permanently delete this snapshot?", () => {
    chrome.storage.local.get("storageProfiles", (result) => {
      const profiles = result.storageProfiles || [];
      // Ensure we compare strings to strings
      const updated = profiles.filter(p => String(p.id) !== String(id));
      
      chrome.storage.local.set({ storageProfiles: updated }, () => {
        if (chrome.runtime.lastError) {
          console.error("Delete failed:", chrome.runtime.lastError);
          showAlert("Failed to delete profile.");
          return;
        }
        currentState.profiles = updated;
        renderProfiles();
      });
    });
  });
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
  
  const expiryInfo = document.getElementById('jwtExpiryInfo');
  if (decoded.payload.exp) {
    const expDate = new Date(decoded.payload.exp * 1000);
    const now = new Date();
    const isExpired = expDate < now;
    expiryInfo.style.color = isExpired ? '#ef4444' : '#10b981';
    expiryInfo.textContent = `Token Expiration: ${expDate.toLocaleString()} (${isExpired ? 'EXPIRED' : 'ACTIVE'})`;
  } else {
    expiryInfo.textContent = 'Token has no expiration (exp) claim.';
  }

  document.getElementById('jwtModal').classList.add('show');
}

function closeJwtModal() {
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
              ${item.action.toUpperCase()}
            </span>
            <span style="font-size: 11px; font-weight: 700; color: var(--accent); text-transform: capitalize;">${item.source}</span>
            <span style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">${time}</span>
          </div>
          <button class="action-btn rollback-btn" data-id="${item.id}" title="Rollback" style="padding: 4px 8px; color: var(--accent); border: 1px solid var(--accent)20; border-radius: 4px; display: flex; align-items: center; gap: 4px;">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v6h6"></path><path d="M3 13a9 9 0 1 0 3-7.7L3 8"></path></svg>
            <span style="font-size: 10px; font-weight: 700;">Rollback</span>
          </button>
        </div>
        <div class="item-key" style="font-size: 12px; font-weight: 600; color: var(--text-main); margin-bottom: 2px; word-break: break-all; font-family: var(--font-mono);">${item.key || '(Multiple Keys)'}</div>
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
