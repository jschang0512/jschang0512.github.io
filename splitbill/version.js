const APP_VERSION = "1016";

// 按需載入的檔案各自的內容指紋，由 scripts/stamp-assets.js 自動填，不要手改。
// 網址帶自己的指紋：檔案沒改，網址就不變，手機上的快取可以一直用，更新時不用重抓。
const SB_ASSET_V = {"ai-receipt.js": "eb8916201c", "einvoice.js": "7bf60ca976", "expense-form-shared.js": "638c17a572", "holiday-scene.js": "016805d8c9", "pai-photos.js": "af1de761d9", "release-notes.js": "08bee30e43"};
function sbAsset(name){ return name + "?v=" + (SB_ASSET_V[name] || APP_VERSION); }
