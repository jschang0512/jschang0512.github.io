const APP_VERSION = "1072";

// 按需載入的檔案各自的內容指紋，由 scripts/stamp-assets.js 自動填，不要手改。
// 網址帶自己的指紋：檔案沒改，網址就不變，手機上的快取可以一直用，更新時不用重抓。
const SB_ASSET_V = {"ai-receipt.css": "72cecf3a56", "ai-receipt.js": "fb0c1e9986", "category-words.js": "48553136b1", "einvoice.js": "656d641104", "expense-form-shared.js": "d836363c42", "holiday-scene.js": "d915ef05a0", "ledger-history.js": "22087e3a3d", "pai-photos.js": "61ecf94844", "release-notes.js": "667caf64dc"};
function sbAsset(name){ return name.replace(/\.(js|css)$/, ".min.$1") + "?v=" + (SB_ASSET_V[name] || APP_VERSION); }
// 用 <script src> 載入時要完整路徑：群組頁（/group/）也會載這些 splitbill 的檔案，相對路徑會找錯資料夾
const SB_ASSET_BASE = (typeof document !== "undefined" && document.currentScript && document.currentScript.src) ? new URL(".", document.currentScript.src).pathname : "";
function sbAssetUrl(name){ return SB_ASSET_BASE + sbAsset(name); }
