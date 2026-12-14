const APP_VERSION = "1037";

// 按需載入的檔案各自的內容指紋，由 scripts/stamp-assets.js 自動填，不要手改。
// 網址帶自己的指紋：檔案沒改，網址就不變，手機上的快取可以一直用，更新時不用重抓。
const SB_ASSET_V = {"ai-receipt.js": "eb8916201c", "einvoice.js": "7bf60ca976", "expense-form-shared.js": "638c17a572", "holiday-scene.js": "8f23ac60ca", "pai-photos.js": "bf9346bd7c", "release-notes.js": "0e7a09a7f0"};
function sbAsset(name){ return name + "?v=" + (SB_ASSET_V[name] || APP_VERSION); }
// 用 <script src> 載入時要完整路徑：群組頁（/group/）也會載這些 splitbill 的檔案，相對路徑會找錯資料夾
const SB_ASSET_BASE = (typeof document !== "undefined" && document.currentScript && document.currentScript.src) ? new URL(".", document.currentScript.src).pathname : "";
function sbAssetUrl(name){ return SB_ASSET_BASE + sbAsset(name); }
