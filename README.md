# 📦 Storage & Cookie Master (LocalStorage Viewer)

A premium, developer-centric Chrome Extension for managing Local Storage, Session Storage, and Cookies with ease. Built for speed, aesthetics, and advanced debugging.

---

## ✨ Key Features

### 🛡️ **Advanced Storage Management**
- **Three-Tier View:** Seamlessly toggle between **Local Storage**, **Session Storage**, and **Browser Cookies**.
- **Real-time Search:** Instantly filter keys or values across all storage types.
- **Direct Editing:** Edit values directly in a focused modal with built-in JSON formatting support.

### 🕒 **History & Rollback**
- **Change Tracking:** Automatically logs every storage or cookie change (Add, Update, Delete) made by the site or the user.
- **Smart Filtering:** History is context-aware—you only see changes relevant to the tab you are currently viewing.
- **Time Travel:** "Rollback" any change with a single click to restore previous values or undelete keys.
- **Export Logs:** Export your entire change history to JSON for audit or debugging purposes.

### 🔑 **JWT Auto-Decoder**
- **Instant Detection:** Automatically identifies JWT strings in your storage values.
- **One-Click Inspection:** Decodes JWT headers and payloads without leaving the extension.
- **Live Expiry Tracking:** Visual indicators showing if a token is active or expired.

### 📦 **Bulk Operations**
- **Bulk Import/Paste:** Populate storage instantly by pasting JSON. Includes real-time JSON validation and schema checks.
- **Bulk Export:** Copy your entire storage or cookie set to the clipboard as a perfectly formatted JSON string.
- **Smart "Delete All":** Wipe storage while preserving specific keys. Includes a searchable checklist to exclude important tokens or session data.

### 🍪 **Precision Cookie Control**
- **Full Metadata:** View and edit Domain, Path, Secure, HttpOnly, and SameSite (Strict/Lax/None) attributes.
- **Expiration Management:** Set precise expiration dates using a visual picker or easily convert to "Session" cookies.
- **SameSite Compliance:** Built-in safeguards to ensure `Secure` is enabled for `SameSite=None` attributes.
- **Partitioned (CHIPS) cookies:** Shown with a `PARTITIONED` tag and edited/deleted in their own partition.

### 🗄️ **IndexedDB Viewer**
- Browse the page's databases and object stores, page through records 50 at a time, and search them.
- Inspect records as a JSON tree, edit them as JSON, delete records, or clear a store.
- Records holding Dates, binary data, Maps or Sets are shown read-only so they aren't corrupted.

### 🔎 **Organize**
- Pin important keys to the top.
- Per-item and total sizes, with a quota meter for Local and Session storage.
- **Copy as code:** `localStorage.setItem(...)` or a `document.cookie = ...` line, ready for DevTools.
- **Editable JSON tree:** click any value in the tree to change it and save it back.

### ⚡ **Live & Watched**
- **Live updates:** the list refreshes by itself (and highlights the changed key) when the page writes storage.
- **Watch a key:** get a desktop notification and a badge when a chosen key or cookie changes.
- **JWT expiry:** tokens show "expires in 12m" / "expired 2h ago", with a live countdown in the decoder.

### 📸 **Snapshots**
- Save the page's storage and cookies as a snapshot and apply it later, after previewing exactly what will change.
- Compare a snapshot with the current page or another snapshot.
- Export snapshots to JSON and import them again (single or "Export All" files).

### 🔒 **Privacy Settings**
- Turn History off, stop it saving values (only keys and actions are kept), skip cookie changes, limit it to chosen sites, or change how many entries are kept.
- Blur values on screen until hovered, for screen sharing.

### 🧭 **Side Panel & Shortcuts**
- Open the extension in Chrome's side panel so it stays open and follows the active tab.
- Keyboard shortcuts: `/` search, `1`–`6` tabs, `R` refresh, `N` add, `Ctrl+Enter` save, `Esc` close, `?` help.

### 🎨 **Premium UI/UX**
- **Dual Themes:** Stunning Light and Dark modes that adapt to your system or preference.
- **Bronze/Amber Aesthetic:** A tailored color palette that feels professional and refined.
- **Floating Action Buttons (FAB):** Quick access to most-used features (Add, Refresh) at the bottom-right corner.
- **Micro-Animations:** Smooth transitions and feedback loops for a playful yet functional experience.

---

## 🚀 Installation

1.  **Clone or Download** this repository to your local machine.
2.  Open Chrome and navigate to `chrome://extensions/`.
3.  Enable **Developer mode** (toggle in the top right).
4.  Click **Load unpacked** and select the folder containing the extension files.
5.  Pin the extension to your toolbar for quick access!

---

## 🛠️ Tech Stack

- **HTML5 & Semantic UI:** Clean structure for accessibility.
- **Vanilla CSS3:** Custom design system with CSS Variables, Flexbox, and Grid. No heavy frameworks!
- **Pure JavaScript:** Optimized performance without external dependencies.
- **Chrome APIs:** Deep integration with `chrome.cookies`, `chrome.storage`, `chrome.tabs`, and `chrome.runtime`.

---

## 📂 Project Structure

- `manifest.json`: Extension configuration and permissions (Manifest V3).
- `popup.html`: The core UI and layout definition.
- `popup.js`: Main logic handler for storage operations, history management, and UI interactions.
- `features.js`: Search/sort/size toolbar, pins and watches, live updates, shortcuts, settings, snapshot import/compare, side panel.
- `indexeddb.js`: The IndexedDB tab.
- `content.js`: Runs in the page: reads and writes Local/Session storage and IndexedDB for the popup.
- `inject.js`: Runs in the page's own JavaScript context to detect storage changes made by the site.
- `background.js`: Service worker for history tracking (with privacy settings) and watched-key notifications.

Requires Chrome 116 or later (side panel API).

---

## 📄 License

This project is open-source and intended to be released under the MIT License (a LICENSE file has not been added yet).

---

*Built with ❤️ for developers who take storage seriously.*
