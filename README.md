# 📦 Storage & Cookie Master (LocalStorage Viewer)

A premium, developer-centric Chrome Extension for managing Local Storage, Session Storage, and Cookies with ease. Built for speed, aesthetics, and advanced debugging.

![Storage Master Preview](https://via.placeholder.com/800x450/1c1917/d97706?text=Storage+&+Cookie+Master)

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
- `content.js`: Interaction layer between the extension and the website DOM.
- `inject.js`: Injected script to intercept native storage events.
- `background.js`: Service worker for persistent history tracking and cross-origin messaging.
- `test-page.html`: A local playground to test and debug storage scenarios.

---

## 📄 License

This project is open-source and available under the [MIT License](LICENSE).

---

*Built with ❤️ for developers who take storage seriously.*
