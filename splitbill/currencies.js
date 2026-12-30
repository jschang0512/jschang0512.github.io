// ============================================================
// Split Bill — 支援的幣別清單。
// 以後要加新幣別（例如去下一個國家旅行），只要在這裡加一筆，
// 不用再建立新的 HTML 檔案、也不用改 currency.html 或 app.js。
// convert:true 表示要在金額旁邊顯示「≈NT$xxx」的臺幣換算提示。
// 排列順序依照台灣人常用/常去的程度，越常用排越前面——設定頁的
// 「顯示幣別」是勾選式的 toggle 按鈕（可以複選），清單順序就是
// 照這裡的陣列順序排。
// ============================================================
// label 用 getter 讀 t("currencyName.XXX")，理由跟 CATEGORY_MAP.name 一樣：
// 每次讀取都即時反映當下語言，不用整頁重畫就能拿到正確翻譯。
function currencyDisplayName(code, fallback){
  return (typeof t === "function") ? t("currencyName." + code) : fallback;
}
const CURRENCIES = [
  { code: "TWD", symbol: "NT$",  get label(){ return currencyDisplayName("TWD", "臺幣"); },       flag: "🇹🇼", country: "tw", convert: false, decimals: 0 },
  { code: "JPY", symbol: "¥",    get label(){ return currencyDisplayName("JPY", "日幣"); },       flag: "🇯🇵", country: "jp", convert: true,  decimals: 0 },
  { code: "KRW", symbol: "₩",    get label(){ return currencyDisplayName("KRW", "韓幣"); },       flag: "🇰🇷", country: "kr", convert: true,  decimals: 0 },
  { code: "CNY", symbol: "CN¥",  get label(){ return currencyDisplayName("CNY", "人民幣"); },     flag: "🇨🇳", country: "cn", convert: true,  decimals: 2 },
  { code: "HKD", symbol: "HK$",  get label(){ return currencyDisplayName("HKD", "港幣"); },       flag: "🇭🇰", country: "hk", convert: true,  decimals: 2 },
  { code: "MOP", symbol: "MOP$", get label(){ return currencyDisplayName("MOP", "澳門幣"); },     flag: "🇲🇴", country: "mo", convert: true,  decimals: 2 },
  { code: "USD", symbol: "$",    get label(){ return currencyDisplayName("USD", "美金"); },       flag: "🇺🇸", country: "us", convert: true,  decimals: 2 },
  { code: "VND", symbol: "₫",    get label(){ return currencyDisplayName("VND", "越南盾"); },     flag: "🇻🇳", country: "vn", convert: true,  decimals: 0 },
  { code: "THB", symbol: "฿",    get label(){ return currencyDisplayName("THB", "泰銖"); },       flag: "🇹🇭", country: "th", convert: true,  decimals: 2 },
  { code: "PHP", symbol: "₱",    get label(){ return currencyDisplayName("PHP", "菲律賓披索"); }, flag: "🇵🇭", country: "ph", convert: true,  decimals: 2 },
  { code: "SGD", symbol: "S$",   get label(){ return currencyDisplayName("SGD", "新加坡幣"); },   flag: "🇸🇬", country: "sg", convert: true,  decimals: 2 },
  { code: "MYR", symbol: "RM",   get label(){ return currencyDisplayName("MYR", "馬來幣"); },     flag: "🇲🇾", country: "my", convert: true,  decimals: 2 },
  { code: "IDR", symbol: "Rp",   get label(){ return currencyDisplayName("IDR", "印尼盾"); },     flag: "🇮🇩", country: "id", convert: true,  decimals: 0 },
  { code: "KHR", symbol: "៛",    get label(){ return currencyDisplayName("KHR", "柬埔寨瑞爾"); }, flag: "🇰🇭", country: "kh", convert: true,  decimals: 0 },
  { code: "EUR", symbol: "€",    get label(){ return currencyDisplayName("EUR", "歐元"); },       flag: "🇪🇺", country: "eu", convert: true,  decimals: 2 },
  { code: "GBP", symbol: "£",    get label(){ return currencyDisplayName("GBP", "英鎊"); },       flag: "🇬🇧", country: "gb", convert: true,  decimals: 2 },
  { code: "CHF", symbol: "Fr",   get label(){ return currencyDisplayName("CHF", "瑞士法郎"); },   flag: "🇨🇭", country: "ch", convert: true,  decimals: 2 },
  { code: "AUD", symbol: "A$",   get label(){ return currencyDisplayName("AUD", "澳幣"); },       flag: "🇦🇺", country: "au", convert: true,  decimals: 2 },
  { code: "NZD", symbol: "NZ$",  get label(){ return currencyDisplayName("NZD", "紐幣"); },       flag: "🇳🇿", country: "nz", convert: true,  decimals: 2 },
  { code: "TRY", symbol: "₺",    get label(){ return currencyDisplayName("TRY", "土耳其里拉"); }, flag: "🇹🇷", country: "tr", convert: true,  decimals: 2 },
  { code: "CZK", symbol: "Kč",   get label(){ return currencyDisplayName("CZK", "捷克克朗"); },   flag: "🇨🇿", country: "cz", convert: true,  decimals: 2 },
  { code: "HUF", symbol: "Ft",   get label(){ return currencyDisplayName("HUF", "匈牙利福林"); }, flag: "🇭🇺", country: "hu", convert: true,  decimals: 0 },
  { code: "SEK", symbol: "kr",   get label(){ return currencyDisplayName("SEK", "瑞典克朗"); },   flag: "🇸🇪", country: "se", convert: true,  decimals: 2 },
  { code: "NOK", symbol: "kr",   get label(){ return currencyDisplayName("NOK", "挪威克朗"); },   flag: "🇳🇴", country: "no", convert: true,  decimals: 2 },
  { code: "DKK", symbol: "kr",   get label(){ return currencyDisplayName("DKK", "丹麥克朗"); },   flag: "🇩🇰", country: "dk", convert: true,  decimals: 2 },
  { code: "ISK", symbol: "kr",   get label(){ return currencyDisplayName("ISK", "冰島克朗"); },   flag: "🇮🇸", country: "is", convert: true,  decimals: 0 }
];

// 📷 真國旗圖片（flagcdn.com，免費、不用金鑰）取代 emoji 國旗——emoji 國旗在
// Windows 部分瀏覽器/字型組合下顯示不出來，會直接秀成兩個字母代碼（例如
// 「TW」），這裡改成真的圖片，跨平台外觀一致。萬一圖沒載到（離線、CDN
// 抽風），onerror 退回原本的 emoji，不會整塊空白。只能用在「一般 HTML」
// 的地方——瀏覽器原生 <option> 不支援嵌圖，那些地方還是只能用文字。
// 🌍 目的地小知識卡：行車方向／國際電話區碼／官方語言／首都／小費文化／
// 現金卡片普及度／插座電壓／緊急電話，這些幾乎不會變動的地理/文化事實
// 直接寫死在這裡，不打外部 API——原本評估用 REST Countries API，實測
// 瀏覽器直接 fetch 會被 CORS 擋掉（跟之前 freeipapi.com 同一種問題，只有
// 真的在瀏覽器裡測才測得出來），而且這種資料本來就幾乎不會變，沒必要為了
// 它冒一次外部服務不穩定的風險。language/capital 直接存三語字串（不透過
// i18n.js 的全站字典 key），因為這是「資料」不是「介面文字」，跟
// TAIWAN_BANKS 銀行清單是同樣的處理方式；plugVoltage/emergency 是數字/
// 型號組成的資料，三語都長一樣，也不用另外存三份。小費文化(tipping)跟
// 現金卡片普及度(payment)改用「等級代碼＋i18n.js 共用短句」而不是每個
// 國家各寫一句三語長文——25 個國家 × 3 語言 × 完整句子的維護成本太高，
// 用等級（none/optional/expected/included、cash/mixed/card/cashless）
// 對應到少數幾句共用翻譯，各國只要選等級就好；US/GB 這種有具體慣例百分比
// 的另外加 tippingNote 小字補充，其他國家不用。欄位標籤（「官方語言」等）
// 才走 i18n.js。key 對應 CURRENCIES 裡的 country 欄位；country:"eu" 是
// 多國共用的歐元，另外用 country.euNote 顯示提示文字，不放進這張表。
const COUNTRY_INFO = {
  tw: { dialCode: "+886", drivingSide: "right", language: { "zh-Hant": "中文（國語）", ja: "中国語（北京語）", en: "Mandarin Chinese" }, capital: { "zh-Hant": "臺北", ja: "台北", en: "Taipei" }, tipping: "none", payment: "mixed", plugVoltage: "Type A/B, 110V", emergency: "110 (Police) / 119 (Fire, Ambulance)" },
  jp: { dialCode: "+81", drivingSide: "left", language: { "zh-Hant": "日文", ja: "日本語", en: "Japanese" }, capital: { "zh-Hant": "東京", ja: "東京", en: "Tokyo" }, tipping: "none", payment: "cash", plugVoltage: "Type A, 100V", emergency: "110 (Police) / 119 (Fire, Ambulance)" },
  kr: { dialCode: "+82", drivingSide: "right", language: { "zh-Hant": "韓文", ja: "韓国語", en: "Korean" }, capital: { "zh-Hant": "首爾", ja: "ソウル", en: "Seoul" }, tipping: "none", payment: "card", plugVoltage: "Type C/F, 220V", emergency: "112 (Police) / 119 (Fire, Ambulance)" },
  cn: { dialCode: "+86", drivingSide: "right", language: { "zh-Hant": "中文（普通話）", ja: "中国語（普通話）", en: "Mandarin Chinese" }, capital: { "zh-Hant": "北京", ja: "北京", en: "Beijing" }, tipping: "none", payment: "cashless", plugVoltage: "Type A/C/I, 220V", emergency: "110 (Police) / 120 (Ambulance) / 119 (Fire)" },
  hk: { dialCode: "+852", drivingSide: "left", language: { "zh-Hant": "廣東話、英文", ja: "広東語・英語", en: "Cantonese, English" }, capital: { "zh-Hant": "—（特別行政區）", ja: "―（特別行政区）", en: "— (Special Administrative Region)" }, tipping: "optional", payment: "card", plugVoltage: "Type G, 220V", emergency: "999 (All)" },
  mo: { dialCode: "+853", drivingSide: "left", language: { "zh-Hant": "廣東話、葡萄牙文", ja: "広東語・ポルトガル語", en: "Cantonese, Portuguese" }, capital: { "zh-Hant": "—（特別行政區）", ja: "―（特別行政区）", en: "— (Special Administrative Region)" }, tipping: "optional", payment: "card", plugVoltage: "Type G, 220V", emergency: "999 (All)" },
  us: { dialCode: "+1", drivingSide: "right", language: { "zh-Hant": "英文", ja: "英語", en: "English" }, capital: { "zh-Hant": "華盛頓特區", ja: "ワシントンD.C.", en: "Washington, D.C." }, tipping: "expected", tippingNote: "15–20%", payment: "card", plugVoltage: "Type A/B, 120V", emergency: "911 (All)" },
  vn: { dialCode: "+84", drivingSide: "right", language: { "zh-Hant": "越南文", ja: "ベトナム語", en: "Vietnamese" }, capital: { "zh-Hant": "河內", ja: "ハノイ", en: "Hanoi" }, tipping: "optional", payment: "cash", plugVoltage: "Type A/C, 220V", emergency: "113 (Police) / 115 (Ambulance)" },
  th: { dialCode: "+66", drivingSide: "left", language: { "zh-Hant": "泰文", ja: "タイ語", en: "Thai" }, capital: { "zh-Hant": "曼谷", ja: "バンコク", en: "Bangkok" }, tipping: "optional", payment: "mixed", plugVoltage: "Type A/C, 220V", emergency: "191 (Police) / 1669 (Ambulance)" },
  ph: { dialCode: "+63", drivingSide: "right", language: { "zh-Hant": "菲律賓文、英文", ja: "フィリピノ語・英語", en: "Filipino, English" }, capital: { "zh-Hant": "馬尼拉", ja: "マニラ", en: "Manila" }, tipping: "optional", payment: "cash", plugVoltage: "Type A/B/C, 220V", emergency: "911 (All)" },
  sg: { dialCode: "+65", drivingSide: "left", language: { "zh-Hant": "英文、馬來文、華語、坦米爾文", ja: "英語・マレー語・中国語・タミル語", en: "English, Malay, Mandarin, Tamil" }, capital: { "zh-Hant": "—（城市國家）", ja: "―（都市国家）", en: "— (City-state)" }, tipping: "included", payment: "card", plugVoltage: "Type G, 230V", emergency: "999 (Police) / 995 (Fire, Ambulance)" },
  my: { dialCode: "+60", drivingSide: "left", language: { "zh-Hant": "馬來文", ja: "マレー語", en: "Malay" }, capital: { "zh-Hant": "吉隆坡", ja: "クアラルンプール", en: "Kuala Lumpur" }, tipping: "optional", payment: "mixed", plugVoltage: "Type G, 230V", emergency: "999 (All)" },
  id: { dialCode: "+62", drivingSide: "left", language: { "zh-Hant": "印尼文", ja: "インドネシア語", en: "Indonesian" }, capital: { "zh-Hant": "雅加達", ja: "ジャカルタ", en: "Jakarta" }, tipping: "optional", payment: "cash", plugVoltage: "Type C/F, 230V", emergency: "110 (Police) / 118 (Ambulance)" },
  kh: { dialCode: "+855", drivingSide: "right", language: { "zh-Hant": "高棉文", ja: "クメール語", en: "Khmer" }, capital: { "zh-Hant": "金邊", ja: "プノンペン", en: "Phnom Penh" }, tipping: "optional", payment: "cash", plugVoltage: "Type A/C/G, 230V", emergency: "117 (Police) / 119 (Ambulance)" },
  gb: { dialCode: "+44", drivingSide: "left", language: { "zh-Hant": "英文", ja: "英語", en: "English" }, capital: { "zh-Hant": "倫敦", ja: "ロンドン", en: "London" }, tipping: "expected", tippingNote: "10–12.5%", payment: "card", plugVoltage: "Type G, 230V", emergency: "999 / 112 (All)" },
  ch: { dialCode: "+41", drivingSide: "right", language: { "zh-Hant": "德文、法文、義大利文、羅曼什文", ja: "ドイツ語・フランス語・イタリア語・ロマンシュ語", en: "German, French, Italian, Romansh" }, capital: { "zh-Hant": "伯恩", ja: "ベルン", en: "Bern" }, tipping: "included", payment: "mixed", plugVoltage: "Type C/J, 230V", emergency: "112 (All) / 117 (Police) / 144 (Ambulance)" },
  au: { dialCode: "+61", drivingSide: "left", language: { "zh-Hant": "英文", ja: "英語", en: "English" }, capital: { "zh-Hant": "坎培拉", ja: "キャンベラ", en: "Canberra" }, tipping: "none", payment: "card", plugVoltage: "Type I, 230V", emergency: "000 (All)" },
  nz: { dialCode: "+64", drivingSide: "left", language: { "zh-Hant": "英文、毛利文", ja: "英語・マオリ語", en: "English, Māori" }, capital: { "zh-Hant": "威靈頓", ja: "ウェリントン", en: "Wellington" }, tipping: "none", payment: "card", plugVoltage: "Type I, 230V", emergency: "111 (All)" },
  tr: { dialCode: "+90", drivingSide: "right", language: { "zh-Hant": "土耳其文", ja: "トルコ語", en: "Turkish" }, capital: { "zh-Hant": "安卡拉", ja: "アンカラ", en: "Ankara" }, tipping: "optional", tippingNote: "5–10%", payment: "mixed", plugVoltage: "Type C/F, 230V", emergency: "112 (All)" },
  cz: { dialCode: "+420", drivingSide: "right", language: { "zh-Hant": "捷克文", ja: "チェコ語", en: "Czech" }, capital: { "zh-Hant": "布拉格", ja: "プラハ", en: "Prague" }, tipping: "optional", tippingNote: "~10%", payment: "mixed", plugVoltage: "Type C/E, 230V", emergency: "112 (All)" },
  hu: { dialCode: "+36", drivingSide: "right", language: { "zh-Hant": "匈牙利文", ja: "ハンガリー語", en: "Hungarian" }, capital: { "zh-Hant": "布達佩斯", ja: "ブダペスト", en: "Budapest" }, tipping: "optional", tippingNote: "~10%", payment: "mixed", plugVoltage: "Type C/F, 230V", emergency: "112 (All)" },
  se: { dialCode: "+46", drivingSide: "right", language: { "zh-Hant": "瑞典文", ja: "スウェーデン語", en: "Swedish" }, capital: { "zh-Hant": "斯德哥爾摩", ja: "ストックホルム", en: "Stockholm" }, tipping: "included", payment: "cashless", plugVoltage: "Type C/F, 230V", emergency: "112 (All)" },
  no: { dialCode: "+47", drivingSide: "right", language: { "zh-Hant": "挪威文", ja: "ノルウェー語", en: "Norwegian" }, capital: { "zh-Hant": "奧斯陸", ja: "オスロ", en: "Oslo" }, tipping: "included", payment: "cashless", plugVoltage: "Type C/F, 230V", emergency: "112 (Police) / 113 (Ambulance)" },
  dk: { dialCode: "+45", drivingSide: "right", language: { "zh-Hant": "丹麥文", ja: "デンマーク語", en: "Danish" }, capital: { "zh-Hant": "哥本哈根", ja: "コペンハーゲン", en: "Copenhagen" }, tipping: "included", payment: "cashless", plugVoltage: "Type C/K, 230V", emergency: "112 (All)" },
  is: { dialCode: "+354", drivingSide: "right", language: { "zh-Hant": "冰島文", ja: "アイスランド語", en: "Icelandic" }, capital: { "zh-Hant": "雷克雅維克", ja: "レイキャビク", en: "Reykjavík" }, tipping: "included", payment: "cashless", plugVoltage: "Type C/F, 230V", emergency: "112 (All)" }
};

// 點幣別頁標題（例如「日幣區」）彈出的小知識卡：語言／首都／國際電話區碼／
// 行車方向／小費文化／現金卡片普及度／插座電壓／緊急電話。EUR 沒有單一
// 國家，另外顯示提示文字；查不到資料的幣別（理論上不會發生，上面
// COUNTRY_INFO 涵蓋了 CURRENCIES 全部 26 種幣別，這裡防禦一下避免漏填時
// 整頁報錯）就靜默不彈窗。
// 線條圖示（2026-11 取代 emoji）。name 對應 shared.css 的 --ico-<name>。
function sbIcon(name){
  return '<span class="sb-ico" style="--ico:var(--ico-' + name + ')" aria-hidden="true"></span>';
}
window.sbIcon = sbIcon;

function countryInfoCellHTML(icon, label, value){
  const esc = (typeof escapeHtml === "function") ? escapeHtml : (s => s);
  return `
    <div class="country-info-cell">
      <div class="country-info-cell-head">
        <span class="country-info-icon">${icon}</span>
        <span class="country-info-label">${esc(label)}</span>
      </div>
      <div class="country-info-value">${esc(value)}</div>
    </div>
  `;
}

function showCountryInfoDialog(currencyCode){
  const c = CURRENCIES.find(item => item.code === currencyCode);
  if(!c || !c.country || typeof showSbDialog !== "function" || typeof t !== "function") return;
  const lang = (typeof getLang === "function") ? getLang() : "zh-Hant";
  if(c.country === "eu"){
    const esc = (typeof escapeHtml === "function") ? escapeHtml : (s => s);
    showSbDialog({ title: c.label, html: `<p class="country-info-eu-note">${esc(t("country.euNote"))}</p>`, confirmText: null });
    return;
  }
  const info = COUNTRY_INFO[c.country];
  if(!info) return;
  const sideLabel = info.drivingSide === "left" ? t("country.drivingLeft") : t("country.drivingRight");
  const tippingLabel = t("country.tipping." + info.tipping) + (info.tippingNote ? `（${info.tippingNote}）` : "");
  const paymentLabel = t("country.payment." + info.payment);
  const cellsHtml = [
    countryInfoCellHTML(sbIcon("message"), t("country.language"), info.language[lang] || info.language["zh-Hant"]),
    countryInfoCellHTML(sbIcon("landmark"), t("country.capital"), info.capital[lang] || info.capital["zh-Hant"]),
    countryInfoCellHTML(sbIcon("phone"), t("country.dialCode"), info.dialCode),
    countryInfoCellHTML(sbIcon("car"), t("country.drivingSide"), sideLabel),
    countryInfoCellHTML(sbIcon("wallet"), t("country.tippingLabel"), tippingLabel),
    countryInfoCellHTML(sbIcon("card"), t("country.paymentLabel"), paymentLabel),
    countryInfoCellHTML(sbIcon("plug"), t("country.plugVoltage"), info.plugVoltage),
    countryInfoCellHTML(sbIcon("lifebuoy"), t("country.emergency"), info.emergency)
  ].join("");
  showSbDialog({ title: c.label, html: `<div class="country-info-grid">${cellsHtml}</div>`, confirmText: null });
}
window.showCountryInfoDialog = showCountryInfoDialog;

function currencyFlagImgHTML(code, sizeClass){
  const c = CURRENCIES.find(item => item.code === code);
  if(!c || !c.country) return (c && c.flag) || "";
  const cls = "currency-flag-img" + (sizeClass ? " " + sizeClass : "");
  const emoji = c.flag || "";
  return `<img src="https://flagcdn.com/24x18/${c.country}.png" srcset="https://flagcdn.com/48x36/${c.country}.png 2x" width="18" height="14" alt="" class="${cls}" onerror="this.replaceWith(document.createTextNode('${emoji}'))">`;
}
window.currencyFlagImgHTML = currencyFlagImgHTML;

// 依照幣別的「最小法定面額」四捨五入（例如美金到分＝2位小數，臺幣/日幣沒有角分＝整數），
// 不能一律無條件四捨五入到整數，否則像 1.99 美元這種金額拆分下去會失真。
function getCurrencyDecimals(code){
  const c = CURRENCIES.find(item => item.code === code);
  return c ? c.decimals : 0;
}
function roundToCurrency(v, code){
  const decimals = getCurrencyDecimals(code);
  const factor = Math.pow(10, decimals);
  return Math.round((Number(v) || 0) * factor) / factor;
}
window.getCurrencyDecimals = getCurrencyDecimals;
window.roundToCurrency = roundToCurrency;

/**
 * 產生全站統一的頂部導覽列（最多 4 顆，超過 4 顆時第 4 顆為「更多 ▾」下拉選單）
 * @param {string|HTMLElement} container - 導覽列容器 ID 或 DOM 元素（通常為 "navLinks"）
 * @param {string} currentCode - 當前頁面代碼："SUMMARY", 幣別代碼如 "TWD", "JPY", 或 "SETTINGS"
 * @param {Array<string>} [shownCodes] - 使用者設定顯示的幣別代碼清單
 */
function renderSplitbillNav(container, currentCode, shownCodes){
  // 電腦版左側選單也列幣別：清單變了（例如登入後才讀到帳號的設定）就跟著重畫
  if(typeof window.sbSideNavRefresh === "function") window.sbSideNavRefresh();
  const el = typeof container === "string" ? document.getElementById(container) : container;
  if(!el) return;

  shownCodes = shownCodes || JSON.parse(localStorage.getItem("splitbill-shown-currencies") || "null") || ["TWD"];

  // 篩選出勾選顯示的幣別；如果當前在特定幣別頁，確保該幣別出現在清單中
  const activeCurrencies = CURRENCIES.filter(c => shownCodes.includes(c.code) || c.code === currentCode);
  const isSummary = !currentCode || currentCode === "SUMMARY";
  // 回群組首頁（手機上首頁和設定頁的底部導覽已經有「群組」，那裡由 CSS 收起來）
  const groupLinkHtml = `<a href="../group/index.html" class="nav-group-link">‹ ${t("nav.group")}</a>`;
  const overviewTabHtml = `<a href="summary.html"${isSummary ? ' class="current"' : ''}>${isSummary ? t("common.overview") : t("common.backToOverview")}</a>`;

  function currencyTabHtml(c){
    const isCur = c.code === currentCode;
    return `<a href="currency.html?c=${c.code}"${isCur ? ' class="current"' : ''}>${c.label}</a>`;
  }

  function dropdownHtml(overflowList){
    const currentInOverflow = overflowList.find(c => c.code === currentCode);
    const dropdownLabel = currentInOverflow ? `${currentInOverflow.label} ▾` : t("common.more");
    const isDropdownCurrent = !!currentInOverflow;
    return `
      <div class="nav-dropdown" id="navDropdownWrap">
        <button type="button" class="nav-dropdown-btn${isDropdownCurrent ? ' current' : ''}" id="navDropdownBtn">
          <span>${dropdownLabel}</span>
        </button>
        <div class="nav-dropdown-menu hidden" id="navDropdownMenu">
          ${overflowList.map(c => `
            <a href="currency.html?c=${c.code}" class="nav-dropdown-item${c.code === currentCode ? ' active' : ''}">
              <span>${currencyFlagImgHTML(c.code)} ${c.label}</span>
              <span class="nav-dropdown-code">${c.code}</span>
            </a>
          `).join("")}
        </div>
      </div>
    `;
  }

  // 組出「前 n 個幣別直接排開＋剩下的收進更多」這個版本的 HTML。
  // n === activeCurrencies.length 時沒有 overflow，不會出現「更多」。
  function buildHtml(n){
    const direct = activeCurrencies.slice(0, n);
    const overflowList = activeCurrencies.slice(n);
    let html = groupLinkHtml + overviewTabHtml + direct.map(currencyTabHtml).join("");
    if(overflowList.length) html += dropdownHtml(overflowList);
    return html;
  }

  // 以前是寫死「幣別 > 3 個才收進更多」，但日文這種幣別名稱組出來的
  // 分頁字數常常比中文長很多，就算只有 3 個幣別、一樣可能整排放不下。
  // 改成先假設全部都放得下畫出來，量一次實際寬度有沒有超過容器，超過
  // 就少放一個直接顯示的幣別、改收進「更多」，重畫再量一次，重複到
  // 放得下為止（最壞情況：只剩「← 總覽」+「更多」兩顆）。
  // v1055：量寬度改到下一個畫面（requestAnimationFrame）才做，而且這排被藏起來時（手機的底部列、
  // 電腦的側邊選單都會把它收起來）根本不量——以前開頁時在這裡逼瀏覽器把整頁先排一次版，慢手機上要半秒。
  let n = activeCurrencies.length;
  // 綁定下拉選單開關與點擊外部關閉（每次重畫完都要重綁）
  const wire = () => {
    const dropdownBtn = el.querySelector("#navDropdownBtn");
    const dropdownMenu = el.querySelector("#navDropdownMenu");
    if(dropdownBtn && dropdownMenu){
      dropdownBtn.addEventListener("click", (e)=>{
        e.stopPropagation();
        const isHidden = dropdownMenu.classList.contains("hidden");
        dropdownMenu.classList.toggle("hidden", !isHidden);
        dropdownBtn.classList.toggle("open", isHidden);
      });
    }
  };
  el.innerHTML = buildHtml(n);
  wire();
  const fit = () => {
    if(!el.isConnected || getComputedStyle(el).display === "none") return;
    let changed = false;
    while(n > 0 && el.scrollWidth > el.clientWidth + 1){
      n--;
      el.innerHTML = buildHtml(n);
      changed = true;
    }
    if(changed) wire();
  };
  cancelAnimationFrame(el._sbNavFit || 0);
  el._sbNavFit = requestAnimationFrame(fit);

  // 切換語言、或視窗寬度改變（例如手機轉橫向、電腦視窗縮放）都要重新
  // 量一次寬度、重新決定收幾個進更多——每個呼叫端只會呼叫一次
  // renderSplitbillNav，用 dataset 記一下避免同一個 container 重複掛
  // 好幾個監聽器。
  if(!el.dataset.navLangBound){
    el.dataset.navLangBound = "1";
    document.addEventListener("splitbill-lang-changed", ()=>{
      renderSplitbillNav(container, currentCode, shownCodes);
    });
    window.addEventListener("resize", ()=>{
      renderSplitbillNav(container, currentCode, shownCodes);
    });
  }
}

// 監聽全域點擊以關閉導覽列下拉選單
document.addEventListener("click", (e)=>{
  const wrap = document.getElementById("navDropdownWrap");
  if(wrap && !wrap.contains(e.target)){
    const menu = document.getElementById("navDropdownMenu");
    const btn = document.getElementById("navDropdownBtn");
    if(menu) menu.classList.add("hidden");
    if(btn) btn.classList.remove("open");
  }
});

// ============================================================
// 全站統一優雅自訂彈窗 (取代瀏覽器原生 alert / confirm)
// ============================================================
// html：信任呼叫端已經自己組好安全的 HTML（例如目的地小知識卡那種帶
// icon 的列表），跳過 message 預設的跳脫＋純文字換行處理直接塞進去；
// 一般呼叫端（sbAlert/sbConfirm 或直接傳 message 字串）不受影響，還是
// 走原本的跳脫邏輯，避免意外把使用者輸入內容當 HTML 解析。
function showSbDialog({ title = t("common.notifyDialogTitle"), message = "", html = null, confirmText = t("common.confirm"), cancelText = null }){
  return new Promise(resolve => {
    let modal = document.getElementById("sbDialogModal");
    if(!modal){
      modal = document.createElement("div");
      modal.id = "sbDialogModal";
      modal.className = "calc-modal sb-dialog-modal";
      modal.innerHTML = `
        <div class="calc-card card sb-dialog-card">
          <div class="sb-dialog-header">
            <div class="sb-dialog-title" id="sbDialogTitle">${t("common.notifyDialogTitle")}</div>
            <button type="button" class="calc-close" id="sbDialogCloseBtn">✕</button>
          </div>
          <div class="sb-dialog-body" id="sbDialogBody"></div>
          <div class="sb-dialog-actions" id="sbDialogActions"></div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    const titleEl = document.getElementById("sbDialogTitle");
    const bodyEl = document.getElementById("sbDialogBody");
    const actionsEl = document.getElementById("sbDialogActions");
    const closeBtn = document.getElementById("sbDialogCloseBtn");

    if(titleEl) titleEl.textContent = title;
    if(bodyEl){
      if(html !== null){
        bodyEl.innerHTML = html;
      } else {
        const safeText = String(message ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
        bodyEl.innerHTML = safeText.replace(/\n/g, "<br>");
      }
    }

    actionsEl.innerHTML = "";
    if(cancelText){
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn secondary small sb-dialog-cancel";
      cancelBtn.textContent = cancelText;
      cancelBtn.onclick = () => {
        modal.classList.remove("show");
        resolve(false);
      };
      actionsEl.appendChild(cancelBtn);
    }

    if(confirmText){
      const confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.className = "btn small sb-dialog-confirm";
      confirmBtn.textContent = confirmText;
      confirmBtn.onclick = () => {
        modal.classList.remove("show");
        resolve(true);
      };
      actionsEl.appendChild(confirmBtn);
    }

    closeBtn.onclick = () => {
      modal.classList.remove("show");
      resolve(false);
    };

    modal.classList.add("show");
  });
}

function sbAlert(message, title = t("common.notifyDialogTitle")){
  return showSbDialog({ title, message, confirmText: t("common.confirm") });
}

function sbConfirm(message, title = t("common.confirmDialogTitle")){
  return showSbDialog({ title, message, confirmText: t("common.confirm"), cancelText: t("common.cancel") });
}

window.showSbDialog = showSbDialog;
window.sbAlert = sbAlert;
window.sbConfirm = sbConfirm;

// ============================================================
// 支出類別自動分析與元資料引擎 (International Category Classification Engine)
// 支援中、英、日、韓、東南亞常用日常、餐飲、交通、景點、購物等關鍵字
// ============================================================
// name 用 getter 而不是固定字串，這樣每次讀取 CATEGORY_MAP[x].name 都會
// 即時呼叫 t() 拿當下語言的翻譯，不用等頁面重新整理，也不用到處另外呼叫
// t("cat.xxx")——所有既有直接讀 .name 的地方（篩選器、圖表圖例、CSV 匯出
// 等）都自動吃到正確語言。
function categoryDisplayName(key, fallback){
  return (typeof t === "function") ? t("catName." + key) : fallback;
}
const CATEGORY_MAP = {
  general: { icon: sbIcon("receipt"), get name(){ return categoryDisplayName("general", "一般支出"); }, type: "general", color: "#868E96" },
  food: { icon: sbIcon("utensils"), get name(){ return categoryDisplayName("food", "美食餐飲"); }, type: "food", color: "#F76707" },
  drink: { icon: sbIcon("coffee"), get name(){ return categoryDisplayName("drink", "飲料甜點"); }, type: "drink", color: "#F59F00" },
  transit: { icon: sbIcon("train"), get name(){ return categoryDisplayName("transit", "大眾交通"); }, type: "transit", color: "#1C7ED6" },
  car: { icon: sbIcon("car"), get name(){ return categoryDisplayName("car", "租車用油"); }, type: "car", color: "#0CA678" },
  flight: { icon: sbIcon("plane"), get name(){ return categoryDisplayName("flight", "機票航班"); }, type: "flight", color: "#1098AD" },
  hotel: { icon: sbIcon("bed"), get name(){ return categoryDisplayName("hotel", "住宿溫泉"); }, type: "hotel", color: "#7048E8" },
  ticket: { icon: sbIcon("ticket"), get name(){ return categoryDisplayName("ticket", "門票娛樂"); }, type: "ticket", color: "#F59F00" },
  shopping: { icon: sbIcon("bag"), get name(){ return categoryDisplayName("shopping", "購物藥妝"); }, type: "shopping", color: "#E64980" },
  medical: { icon: sbIcon("pill"), get name(){ return categoryDisplayName("medical", "醫療藥品"); }, type: "medical", color: "#FA5252" },
  network: { icon: sbIcon("wifi"), get name(){ return categoryDisplayName("network", "網卡通訊"); }, type: "network", color: "#40C057" },
  bills: { icon: sbIcon("home"), get name(){ return categoryDisplayName("bills", "居家帳單"); }, type: "bills", color: "#A0693A" },
  xcur: { icon: sbIcon("swap"), get name(){ return categoryDisplayName("xcur", "跨幣轉移"); }, type: "xcur", color: "#5C7CFA" }
};
window.CATEGORY_MAP = CATEGORY_MAP;

// ============================================================
// 收款帳戶選單——分兩組：常見不需要銀行帳號的行動支付（LINE Pay 等，
// code 用內部代號、不是真的銀行代碼，畫面上不會顯示成「(代號)」），
// 跟完整的台灣金融機構代號清單。使用者的銀行還是不在清單裡的話，
// 銀行組最後留一個「其他銀行」選項，代碼留空、名稱自己再對照存摺
// 確認即可，不會卡住無法儲存。
// ============================================================
const TAIWAN_BANKS = [
  { code: "linepay", name: "LINE Pay", category: "wallet" },
  { code: "jkopay", name: "街口支付", category: "wallet" },
  { code: "taiwanpay", name: "台灣Pay", category: "wallet" },
  { code: "easywallet", name: "悠遊付", category: "wallet" },
  { code: "pxpay", name: "全支付", category: "wallet" },

  { code: "004", name: "臺灣銀行" },
  { code: "005", name: "土地銀行" },
  { code: "006", name: "合作金庫" },
  { code: "007", name: "第一銀行" },
  { code: "008", name: "華南銀行" },
  { code: "009", name: "彰化銀行" },
  { code: "011", name: "上海商銀" },
  { code: "012", name: "富邦銀行" },
  { code: "013", name: "國泰世華" },
  { code: "015", name: "輸出入銀行" },
  { code: "016", name: "高雄銀行" },
  { code: "017", name: "兆豐銀行" },
  { code: "018", name: "農業金庫" },
  { code: "021", name: "花旗台灣" },
  { code: "039", name: "澳盛台灣" },
  { code: "048", name: "王道銀行" },
  { code: "050", name: "臺企銀行" },
  { code: "052", name: "渣打銀行" },
  { code: "053", name: "台中商銀" },
  { code: "054", name: "京城銀行" },
  { code: "081", name: "滙豐台灣" },
  { code: "101", name: "瑞興銀行" },
  { code: "102", name: "華泰銀行" },
  { code: "103", name: "新光銀行" },
  { code: "108", name: "陽信銀行" },
  { code: "118", name: "板信銀行" },
  { code: "147", name: "三信銀行" },
  { code: "700", name: "中華郵政" },
  { code: "803", name: "聯邦銀行" },
  { code: "805", name: "遠東銀行" },
  { code: "806", name: "元大銀行" },
  { code: "807", name: "永豐銀行" },
  { code: "808", name: "玉山銀行" },
  { code: "809", name: "凱基銀行" },
  { code: "810", name: "星展台灣" },
  { code: "812", name: "台新銀行" },
  { code: "814", name: "大眾銀行" },
  { code: "815", name: "日盛銀行" },
  { code: "816", name: "安泰銀行" },
  { code: "822", name: "中國信託" },
  { code: "823", name: "將來銀行" },
  { code: "824", name: "連線銀行" },
  { code: "826", name: "樂天銀行" },
  { code: "", name: "其他銀行" }
];
window.TAIWAN_BANKS = TAIWAN_BANKS;

// 銀行顯示格式統一成「國泰世華 (013)」；行動支付跟「其他銀行」沒有
// 真正的三碼代號，就不畫蛇添足加一個假代號在後面，只顯示名稱。
function formatBankLabel(code, name){
  if(!name) return "";
  return (code && /^\d{3}$/.test(code)) ? `${name} (${code})` : name;
}
window.formatBankLabel = formatBankLabel;

// 收款帳戶「藥丸按鈕」收合狀態用的精簡標籤：銀行就顯示三碼代號本身
// （例如「013」），行動支付/其他銀行沒有真正代號，就取名稱前兩個字
// （例如「LINE Pay」取「LI」、「街口支付」取「街口」）。
function formatBankShortLabel(code, name){
  if(code && /^\d{3}$/.test(code)) return code;
  return (name || "選擇").slice(0, 2);
}
window.formatBankShortLabel = formatBankShortLabel;

// 自動猜類別的關鍵字辭庫在 category-words.js（window.SB_CATEGORY_KEYWORDS），需要的頁面才載

// ============================================================
// 智慧模糊正規化與多層權重分析引擎 (Smart Fuzzy & Score Engine)
// ============================================================
function normalizeFuzzyText(text){
  if(!text) return "";
  return String(text)
    .normalize("NFKC") // 全形轉半形、字元正規化
    .toLowerCase()
    .replace(/[\s\-_,.:;!?'"()（）「」『』【】\[\]\/\\#+*~`@$%^&=<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function editDistance(s1, s2) {
  if (Math.abs(s1.length - s2.length) > 2) return 99;
  const m = s1.length, n = s2.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

// ============================================================
// 💱 跨幣別統一折算臺幣 (TWD) 匯率表與轉換工具
// ============================================================
const DEFAULT_RATES_TO_TWD = {
  TWD: 1,
  JPY: 0.21,
  KRW: 0.024,
  CNY: 4.45,
  HKD: 4.12,
  MOP: 3.98,
  USD: 32.2,
  VND: 0.0013,
  THB: 0.94,
  PHP: 0.57,
  SGD: 24.6,
  MYR: 7.3,
  IDR: 0.0020,
  KHR: 0.0078,
  EUR: 35.1,
  GBP: 41.5,
  CHF: 36.8,
  AUD: 21.2,
  NZD: 19.5,
  TRY: 0.94,
  CZK: 1.40,
  HUF: 0.088,
  SEK: 3.12,
  NOK: 3.02,
  DKK: 4.70,
  ISK: 0.24
};

function convertToTWD(amount, currencyCode){
  const amt = Number(amount) || 0;
  if(!currencyCode || currencyCode === "TWD") return amt;
  const rate = (window.cachedExchangeRates && window.cachedExchangeRates[currencyCode]) || 
               DEFAULT_RATES_TO_TWD[currencyCode] || 1;
  return amt * rate;
}

window.DEFAULT_RATES_TO_TWD = DEFAULT_RATES_TO_TWD;
window.convertToTWD = convertToTWD;

// ============================================================
// 即時匯率背景更新：原本 convertToTWD() 讀的 window.cachedExchangeRates
// 從來沒有人賦值過，永遠都是走上面那張寫死的 DEFAULT_RATES_TO_TWD，
// 跟 currency.html 結清換算彈窗裡「⚡ 即時匯率」按鈕抓到的即時牌價是
// 兩套互不相通的資料。這裡補上背景刷新，讓兩邊用同一份即時匯率——
// 用 localStorage 快取 1 小時（跟按鈕文案講的「每小時同步最新牌價」
// 一致，也避免每次開頁都打 API），開頁先套用快取（就算過期也比完全
// 沒有好），過期才觸發背景重抓；全部來源都失敗就自然 fallback 回
// 上面的固定表，不影響既有行為。
// ============================================================
(function initLiveExchangeRates(){
  const CACHE_KEY = "splitbill_live_rates_to_twd";
  const CACHE_TTL_MS = 60 * 60 * 1000; // 1 小時，跟結清彈窗文案講的頻率一致

  let cached = null;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if(raw) cached = JSON.parse(raw);
  } catch(e){}

  if(cached && cached.rates) window.cachedExchangeRates = cached.rates;
  if(cached && cached.fetchedAt && (Date.now() - cached.fetchedAt) < CACHE_TTL_MS) return;

  async function fetchLiveRatesToTwd(){
    // 跟 app.js 裡「⚡ 即時匯率」按鈕同一組來源，只是這裡改成一次抓
    // base=TWD 的完整清單（1 TWD = 多少外幣），一次 API 呼叫換算出
    // 所有幣別，不用像按鈕那樣一個一個幣別分開打。
    const sources = [
      { url: "https://open.er-api.com/v6/latest/TWD", parse: d => d && d.rates },
      { url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/twd.json",
        parse: d => d && d.twd && Object.fromEntries(Object.entries(d.twd).map(([k, v]) => [k.toUpperCase(), v])) },
      { url: "https://latest.currency-api.pages.dev/v1/currencies/twd.json",
        parse: d => d && d.twd && Object.fromEntries(Object.entries(d.twd).map(([k, v]) => [k.toUpperCase(), v])) }
    ];
    for(const src of sources){
      try {
        const res = await fetch(src.url);
        if(!res.ok) continue;
        const twdToForeign = src.parse(await res.json()); // 1 TWD = X 外幣
        if(!twdToForeign) continue;
        const ratesToTwd = {};
        CURRENCIES.forEach(c => {
          if(c.code === "TWD") return;
          const perTwd = Number(twdToForeign[c.code]);
          if(perTwd > 0) ratesToTwd[c.code] = 1 / perTwd; // 換成「1 外幣 = X 台幣」，跟 DEFAULT_RATES_TO_TWD 同單位
        });
        if(Object.keys(ratesToTwd).length) return ratesToTwd;
      } catch(e){}
    }
    return null;
  }

  fetchLiveRatesToTwd().then(rates => {
    if(!rates) return;
    window.cachedExchangeRates = rates;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ rates, fetchedAt: Date.now() })); } catch(e){}
  });
})();

// ---------- 從名稱猜類別 ----------
// 1. 找出名稱裡所有認得的詞；短的詞如果整個包在長的詞裡就不算（水費的「水」、蝦皮的「蝦」、Uber Eats 的 Uber）。
// 2. 英文要整個字才算（steam 裡的 tea、barber 裡的 bar 不算）；中文單一個字只有在詞尾才算（牛肉麵的「麵」）。
// 3. 分數高的類別贏；一樣高就看誰在後面，因為中文的主角在最後（機場午餐是午餐）。
// 太籠統的詞（吃、機場、shop…）只有在沒有別的線索時才算數。
// 兩套詞庫：看舊紀錄（沒存類別的）只用基本的 category-words.js，每一頁結果都一樣；
// 選類別時（more）再加上 category-more.js 的菜名、連鎖店、景點，繁簡和日文漢字也先換成同一種寫法。
const CAT_WEAK = new Set(["吃", "聚", "買い物", "機場", "空港", "airport", "車站", "駅", "station", "體驗", "預約", "酒精", "meal", "food", "drink", "drinks",
  "shop", "shopping", "store", "market", "mall", "gift", "gifts", "stay", "room", "suite", "booking", "reservation", "entry", "pass", "tour", "show", "live",
  "ticket", "tickets", "fare", "air", "fly", "data", "true", "mint", "target", "boots", "gap", "gb", "ee", "er", "ice", "clinic", "服務費", "用品", "押金", "儲值", "加值", "軒", "亭", "庵", "苑"]);
const isWordChar = c => !!c && /[a-z0-9\u00c0-\u024f]/.test(c);
const isHan = c => !!c && /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(c);
// 中英文、數字之間補一個空格，比對時英文字就有清楚的頭尾
const catText = s => normalizeFuzzyText(String(s).replace(/([a-z])\+/gi, "$1 plus ")).replace(/([a-z0-9\u00c0-\u024f]+)/g, " $1 ").replace(/\s+/g, " ").trim();
const CAT_SETS = { base: { of: null, index: null, done: new Map() }, more: { of: null, index: null, done: new Map() } };
const CAT_SHOP_W = 2.5;   // 店名、地名的分數：比一個兩個字的東西低，「大阪城 停車費」看停車費
let catSame = null, catSameOf = null;
function catFold(s){
  const m = typeof window !== "undefined" && window.SB_CATEGORY_MORE;
  if(!m) return s;
  if(catSameOf !== m){ catSameOf = m; const a = [...(m.same || "").replace(/\s/g, "")]; catSame = new Map(); for(let i = 0; i + 1 < a.length; i += 2) catSame.set(a[i], a[i + 1]); }
  let out = "";
  for(const c of s) out += catSame.get(c) || c;
  return out;
}
function buildCatIndex(words, more){
  const byFirst = new Map(), latin = [], have = new Set(), tidy = more ? s => catFold(catText(s)) : catText;
  const add = (cat, raw, shop) => {
    const kw = tidy(raw);
    if(!kw || (more && have.has(kw) && have.has(cat + " " + kw)) || (shop && have.has(kw))) return;
    have.add(kw); have.add(cat + " " + kw);
    const word = isWordChar(kw[0]), n = [...kw.replace(/ /g, "")].length;
    // 中文字一個抵英文好幾個字母
    const base = isHan(kw[0]) ? (n >= 4 ? 5 : n === 3 ? 4 : n === 2 ? 3 : 1.5) : (n >= 8 || kw.includes(" ") ? 4 : n >= 4 ? 3 : 2.5);
    const it = { kw, cat, single: n === 1 && !word, w: CAT_WEAK.has(catText(raw)) ? 1 : shop ? CAT_SHOP_W : base };
    if(!byFirst.has(kw[0])) byFirst.set(kw[0], []);
    byFirst.get(kw[0]).push(it);
    if(word && !kw.includes(" ") && kw.length >= 5) latin.push(it);
  };
  Object.keys(words).forEach(cat => words[cat].forEach(raw => add(cat, raw)));
  if(more) [["things", false], ["shops", true]].forEach(([part, shop]) => Object.keys(more[part] || {}).forEach(cat => more[part][cat].forEach(line => line.split("|").forEach(raw => add(cat, raw, shop)))));
  return { byFirst, latin };
}
const guessCategoryKey = raw => guessByWords(raw).cat;
function guessByWords(raw, full){
  const words = (typeof window !== "undefined" && window.SB_CATEGORY_KEYWORDS) || null;
  if(!words) return { cat: "general", score: 0 };
  const more = (full && window.SB_CATEGORY_MORE) || null, set = more ? CAT_SETS.more : CAT_SETS.base, catGuessed = set.done;
  if(set.of !== words){ set.index = buildCatIndex(words, more); set.of = words; catGuessed.clear(); }
  if(catGuessed.has(raw)) return catGuessed.get(raw);
  const catIndex = set.index, T = more ? catFold(catText(raw)) : catText(raw), found = [];
  for(let i = 0; i < T.length; i++){
    const list = catIndex.byFirst.get(T[i]);
    if(!list || (isWordChar(T[i]) && isWordChar(T[i - 1]))) continue;
    for(const it of list){
      if(!T.startsWith(it.kw, i)) continue;
      let end = i + it.kw.length;
      if(isWordChar(it.kw[it.kw.length - 1]) && isWordChar(T[end])){
        const plural = /^(?:es|s)(?![a-z0-9\u00c0-\u024f])/.exec(T.slice(end, end + 3));
        if(!plural) continue;
        end += plural[0].length;
      }
      if(it.single && isHan(T[end]) && !/[店攤館錢類品跟和與加]/.test(T[end])) continue;
      found.push({ s: i, e: end, cat: it.cat, w: it.w });
    }
  }
  let hits = found.filter(a => !found.some(b => b.e - b.s > a.e - a.s && b.s <= a.s && b.e >= a.e));
  // 完全沒有認得的詞：英文字打到一半或打錯一個字母（starbuck、restarant）也猜猜看
  if(!hits.length){
    let from = 0;
    T.split(" ").forEach(tok => {
      const s = T.indexOf(tok, from); from = s + tok.length;
      if(tok.length < 5 || !isWordChar(tok[0]) || /\d/.test(tok)) return;
      catIndex.latin.forEach(it => {
        const pre = it.kw.startsWith(tok) || (tok.startsWith(it.kw) && it.kw.length >= 6);
        if(pre || (tok.length >= 6 && it.kw.length >= 6 && editDistance(tok, it.kw) <= 1)) hits.push({ s, e: from, cat: it.cat, w: pre ? 2 : 1.5 });
      });
    });
  }
  const score = {}, lastAt = {}, seen = new Set();
  hits.forEach(h => {
    const k = h.cat + ":" + T.slice(h.s, h.e);
    if(seen.has(k)) return;
    seen.add(k);
    score[h.cat] = (score[h.cat] || 0) + h.w;
    lastAt[h.cat] = Math.max(lastAt[h.cat] || 0, h.e);
  });
  let best = "";
  Object.keys(score).forEach(c => {
    if(!best || score[c] > score[best] || (score[c] === score[best] && lastAt[c] > lastAt[best])) best = c;
  });
  // 演唱會手續費、機票代墊：有別的線索就不算一般
  if(full && best === "general"){ const o = Object.keys(score).filter(c => c !== "general" && score[c] >= 3).sort((x, y) => score[y] - score[x])[0]; if(o) best = o; }
  const out = { cat: best || "general", score: best ? score[best] : 0 };
  if(catGuessed.size > 4000) catGuessed.clear();
  catGuessed.set(raw, out);
  return out;
}

// ---------- 照這個群組以前怎麼分來選 ----------
// taught：有人手動改過的名稱（category_learning）；past：以前記過、存的不是「一般」的。
// 順序：教過的同名 → 教過的店名加上後面的品項 → 辭庫 → 以前的同名 → 以前的同一家店（差一個字也算）
//       → 籠統的詞 → 收據品項、個人品項、備註 → 這個群組的習慣 → 一般
// 習慣：詞庫不認得的店名，這個群組大多分在同一類（通常是餐飲），新的店名就先放那一類。
const catRaw = s => String(s || "").replace(/<!--[\s\S]*?-->|\[[a-z]+:[^\]]*\]/gi, " ").split("\n")[0].trim();
const catName = s => catFold(catText(catRaw(s)));
// 店名是第一段（空白、括號、橫線之前），最後的「某某店」是分店名，不算
const catShop = s => catFold(catText(catRaw(s).split(/[\s(（\[【\-－–—・×*＊,，、/／:：]/)[0].replace(/(.{2,})(?:分|本|總|本町|門市)店$/, "$1")));
const catLen = s => [...s.replace(/ /g, "")].reduce((n, c) => n + (isHan(c) ? 2 : 1), 0);
// 地名、時間開頭的不是店名（日本 借款 不該跟著 日本 租車）
const CAT_NOT_SHOP = /^(日本|韓國|泰國|台灣|臺灣|東京|大阪|京都|奈良|名古屋|福岡|北海道|札幌|沖繩|首爾|釜山|曼谷|香港|澳門|台北|臺北|新北|桃園|新竹|苗栗|台中|臺中|彰化|南投|雲林|嘉義|台南|臺南|高雄|屏東|宜蘭|花蓮|台東|臺東|澎湖|金門|馬祖|機場|車站|昨天|今天|明天|早上|中午|下午|晚上|第.{1,2}天|day ?\d*|\d+)$/;
function buildCatMemory(taughtRows, pastRows){
  const taught = new Map(), past = new Map(), shops = new Map(), strange = {}, met = new Set();
  const add = (m, k, cat, n) => { if(!k) return; if(!m.has(k)) m.set(k, {}); const o = m.get(k); o[cat] = (o[cat] || 0) + n; };
  const known = c => c && c !== "general" && c !== "xcur" && CATEGORY_MAP[c];
  // 詞庫不認得的名稱都分去哪裡：同一個名稱算一次，手動選的算三次，手動選「一般」的也算
  const count = (k, cat, n) => { if(!catIsName(k) || met.has(k) || guessByWords(k, true).score > 0) return; met.add(k); strange[cat] = (strange[cat] || 0) + n; };
  (taughtRows || []).forEach(r => {
    const k = catName(r.keyword);
    if(!k || !CATEGORY_MAP[r.category]) return;
    taught.set(k, r.category); count(k, r.category, 3);
    if(known(r.category)) add(shops, catShop(r.keyword), r.category, 3);
  });
  (pastRows || []).forEach(r => { if(known(r.category)){ const k = catName(r.description); add(past, k, r.category, 1); count(k, r.category, 1); add(shops, catShop(r.description), r.category, 1); } });
  const all = Object.values(strange).reduce((a, b) => a + b, 0), top = Object.keys(strange).sort((a, b) => strange[b] - strange[a])[0];
  return { taught, past, shops, habit: window.SB_CATEGORY_KEYWORDS && met.size >= 5 && top !== "general" && strange[top] / all >= .7 ? top : "" };
}
// 像個名稱：至少兩個中文字或四個字母（注音打到一半、只有數字的不算），也不是單純的地名、時間
const catIsName = k => catLen((k.match(/[a-z\u00c0-\u024f\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).join("")) >= 4 && !CAT_NOT_SHOP.test(k);
// 大多數（六成以上）都分在同一類才算數
const catMost = o => { if(!o) return ""; const e = Object.entries(o).sort((a, b) => b[1] - a[1]), all = e.reduce((n, x) => n + x[1], 0); return e[0][1] / all >= .6 ? e[0][0] : ""; };
// quick：還在打字，先不用習慣猜（不然打到一半類別會一直跳）
function pickCategory(raw, mem, items, quick){
  const name = catName(raw);
  if(name && mem){
    if(mem.taught.has(name)) return mem.taught.get(name);
    let kw = "";
    mem.taught.forEach((c, k) => {
      if(c === "general" || catLen(k) < 4 || k.length <= kw.length) return;
      const i = name.indexOf(k);
      if(i >= 0 && !(isWordChar(k[0]) && isWordChar(name[i - 1])) && !(isWordChar(k[k.length - 1]) && isWordChar(name[i + k.length]))) kw = k;
    });
    if(kw){
      const rest = guessByWords(name.replace(kw, " ").replace(/\S*店(?=\s|$)/g, " ").trim(), true);   // 教過的店 + 停車費 → 看停車費
      return rest.score >= 2.5 ? rest.cat : mem.taught.get(kw);
    }
  }
  const w = name ? guessByWords(name, true) : { cat: "general", score: 0 };
  if(w.score > 1) return w.cat;
  if(name && mem){
    const same = catMost(mem.past.get(name));
    if(same) return same;
    const shop = catShop(raw);
    if(catLen(shop) >= 4 && !CAT_NOT_SHOP.test(shop)){
      const at = catMost(mem.shops.get(shop));
      if(at) return at;
      // 沒有空格的分店名：以前記過「店名」，這次是「店名＋別的字」（或反過來）
      let best = "", by = "";
      if(catLen(shop) >= 6) mem.shops.forEach((o, k) => { if(catLen(k) >= 6 && k.length > best.length && !CAT_NOT_SHOP.test(k) && (shop.startsWith(k) || k.startsWith(shop))){ const c = catMost(o); if(c){ best = k; by = c; } } });
      if(by) return by;
      // 打錯或寫法不同，只差一個字（四個中文字或六個字母以上才比）
      if(catLen(shop) >= 8 || (/^[a-z ]+$/.test(shop) && shop.length >= 6)) mem.shops.forEach((o, k) => { if(!by && k.length >= 4 && editDistance(k, shop) === 1) by = catMost(o); });
      if(by) return by;
    }
  }
  if(w.score > 0) return w.cat;
  // 收據：店名看不出來，就看品項裡錢花最多的是哪一類
  const sum = {};
  (items || []).forEach(it => { const g = guessByWords(String((it && it.name) || ""), true); if(g.score > 1 && g.cat !== "general" && g.cat !== "xcur") sum[g.cat] = (sum[g.cat] || 0) + Math.max(1, Math.abs((Number(it.price) || 0) * (Number(it.qty) || 1))); });
  const byItem = Object.keys(sum).sort((a, b) => sum[b] - sum[a])[0];
  if(byItem) return byItem;
  return (!quick && mem && mem.habit && catIsName(name) && w.score === 0 && mem.habit) || "general";
}

function getCategoryMeta(desc, note, categoryCol){
  // 0. 有真正的 category 欄位資料就直接採用，不用再靠文字猜測
  if(categoryCol && CATEGORY_MAP[categoryCol]) return CATEGORY_MAP[categoryCol];

  const fullRaw = String(desc || "") + " " + String(note || "");

  // 1. 優先檢查顯式自訂類別標籤（舊資料相容用，例如 <!--CAT:food--> 或 [cat:food]）
  const explicitMatch = fullRaw.match(/<!--?\s*CAT:([a-z0-9_-]+)\s*-->?/i) || fullRaw.match(/\[cat:([a-z0-9_-]+)\]/i);
  if(explicitMatch && explicitMatch[1]){
    const catKey = explicitMatch[1].toLowerCase();
    if(CATEGORY_MAP[catKey]) return CATEGORY_MAP[catKey];
  }

  const rawClean = fullRaw.toLowerCase().trim();
  if(!rawClean) return CATEGORY_MAP.general;

  // 跨幣轉移
  if(rawClean.includes("xcur") || rawClean.includes("跨幣")) {
    return CATEGORY_MAP.xcur;
  }

  const key = guessCategoryKey(fullRaw);
  return CATEGORY_MAP[key] || CATEGORY_MAP.general;
}

function getCategoryIcon(desc, categoryCol){
  return getCategoryMeta(desc, undefined, categoryCol).icon;
}

// ============================================================
// 頭像色彩與渲染系統 (Avatar System)
// ============================================================
const AVATAR_GRADIENTS = [
  "linear-gradient(135deg, #7A6B9E, #A093C2)",
  "linear-gradient(135deg, #5C7CFA, #748FFC)",
  "linear-gradient(135deg, #20C997, #38D9A9)",
  "linear-gradient(135deg, #F76707, #FFA94D)",
  "linear-gradient(135deg, #E64980, #F06595)",
  "linear-gradient(135deg, #BE4BDB, #DA77F2)",
  "linear-gradient(135deg, #1098AD, #22B8CF)",
  "linear-gradient(135deg, #40C057, #69DB7C)"
];

function getAvatarColor(name){
  if(!name) return AVATAR_GRADIENTS[0];
  let hash = 0;
  for(let i = 0; i < name.length; i++){
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const idx = Math.abs(hash) % AVATAR_GRADIENTS.length;
  return AVATAR_GRADIENTS[idx];
}

function renderAvatarHTML(memberOrName, sizeClass = "avatar-sm"){
  let name = "";
  let avatarUrl = "";
  let id = "";
  let userId = "";

  if(typeof memberOrName === "object" && memberOrName !== null){
    name = memberOrName.name || memberOrName.nickname || memberOrName.accountName || "?";
    avatarUrl = memberOrName.avatar_url || "";
    id = memberOrName.id || "";
    userId = memberOrName.user_id || "";
  } else {
    name = String(memberOrName || "?");
  }

  // 1. 精準從全域 MEMBERS 尋找對應成員的 avatar_url（以 ID 或 user_id 優先）
  if(typeof MEMBERS !== "undefined" && Array.isArray(MEMBERS)){
    let matched = null;
    if(id) matched = MEMBERS.find(m => m.id === id);
    if(!matched && userId) matched = MEMBERS.find(m => m.user_id === userId);
    if(!matched && name && name !== "?") matched = MEMBERS.find(m => m.name === name || m.accountName === name);

    if(matched){
      if(!id && matched.id) id = matched.id;
      if(!userId && matched.user_id) userId = matched.user_id;
      if(!name && (matched.name || matched.accountName)) name = matched.name || matched.accountName;
      if(matched.avatar_url) avatarUrl = matched.avatar_url;
    }
  }

  // 2. 判斷是否為目前登入者（以 Supabase 資料庫中的 myMember.avatar_url 為第一優先）
  const isMe = (window.currentUser && userId && userId === window.currentUser.id) ||
               (window.myMember && id && id === window.myMember.id) ||
               (window.currentUser && id && id === window.currentUser.id);

  if(isMe){
    const myDbAvatar = (window.myMember && window.myMember.avatar_url) ||
                       (window.currentUser && window.currentUser.user_metadata && window.currentUser.user_metadata.avatar_url) || "";
    if(myDbAvatar) avatarUrl = myDbAvatar;
  }

  // 3. 從本地快取抓取（嚴格限制只用 userId 或 id，絕不用 name 避免同名誤抓）
  if(!avatarUrl){
    try{
      if(userId) avatarUrl = localStorage.getItem("sb_avatar_" + userId) || "";
      if(!avatarUrl && id) avatarUrl = localStorage.getItem("sb_avatar_" + id) || "";
    }catch(e){}
  }

  const initial = (name || "?").trim().charAt(0).toUpperCase();
  const safeName = String(name).replace(/"/g, "&quot;");

  const idAttr = id ? ` data-member-id="${id}"` : "";

  if(avatarUrl){
    return `<span class="sb-avatar ${sizeClass}" title="${safeName}" data-name="${safeName}"${idAttr}><img src="${avatarUrl}" class="sb-avatar-img" alt="${safeName}" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><span class="sb-avatar-initial" style="display:none;background:${getAvatarColor(name)};">${initial}</span></span>`;
  }
  return `<span class="sb-avatar ${sizeClass}" title="${safeName}" data-name="${safeName}"${idAttr}><span class="sb-avatar-initial" style="background:${getAvatarColor(name)};">${initial}</span></span>`;
}

// 記帳／還款成功的彈出視窗：列出這筆的內容，要按「確認」或「編輯」才關閉。
// rows 是 [{ label, value }]，要列人的話給 people（成員物件陣列）；onEdit 不給就不顯示編輯按鈕。關閉時發出
// splitbill-record-closed，節日彩蛋會等這個視窗關了才播。
function showRecordSuccess({ title, headline, amount, rows = [], onEdit = null, targetListEl = null, nag = false, pai = null }){
  const overlay = document.createElement("div");
  overlay.className = "sb-record-overlay";
  const pop = document.createElement("div");
  pop.className = "sb-record-pop";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-modal", "true");
  pop.setAttribute("aria-label", title);
  pop.innerHTML = `
    <div class="sb-record-mark">${sbIcon("check")}</div>
    <div class="sb-record-title">${escapeHtml(title)}</div>
    <div class="sb-record-headline">${escapeHtml(headline)}</div>
    <div class="sb-record-amount">${escapeHtml(amount)}</div>
    <dl class="sb-record-rows">${rows.map(r => r.people ? `<div class="is-people"><dt>${escapeHtml(r.label)}</dt><dd>${escapeHtml(r.value)}</dd><div class="sb-record-people">${r.people.map(m => `<button type="button" data-member="${escapeHtml(m.id)}" title="${escapeHtml(m.name)}" aria-label="${escapeHtml(m.name)}">${renderAvatarHTML(m, "avatar-md")}</button>`).join("")}</div></div>` : `<div><dt>${escapeHtml(r.label)}</dt><dd>${escapeHtml(r.value)}</dd></div>`).join("")}</dl>
    <div class="sb-record-actions">
      ${onEdit ? `<button type="button" class="sb-record-edit">${escapeHtml(t("common.edit"))}</button>` : ""}
      <button type="button" class="sb-record-ok">${escapeHtml(t("record.confirm"))}</button>
    </div>`;
  // 你還欠人錢卻又記了一筆帳：派派在成功畫面吐槽一句（一天最多一次，見 shared-ui.js 的 sbNagRoast）
  // 沒被吐槽的話，派派看情況講一句：大筆支出嚇一跳、這個月第幾筆（paipai.js 的 recordLine）
  if(nag && typeof window.sbNagRoast === "function"){
    const roast = window.sbNagRoast() || (pai && window.sbPai ? window.sbPai.recordLine(pai) : null);
    if(roast && roast.mood === "shock" && window.sbPai) window.sbPai.buzz(25);
    if(roast){
      pop.querySelector(".sb-record-actions").insertAdjacentHTML("beforebegin",
        '<div class="sb-record-nag">' + window.sbPieMascotSVG(roast.level, roast.mood) + '<p>' + escapeHtml(roast.line) + '</p></div>');
    }
  }
  if(window.splitbillHolidayDressReceipt) window.splitbillHolidayDressReceipt(pop);
  overlay.appendChild(pop);
  document.body.appendChild(overlay);

  let closed = false;
  function close(afterClose){
    if(closed) return;
    closed = true;
    document.removeEventListener("keydown", onKey);
    overlay.classList.add("is-leaving");
    setTimeout(() => {
      overlay.remove();
      if(afterClose) afterClose();
      document.dispatchEvent(new Event("splitbill-record-closed"));
    }, 180);
  }
  function confirm(){
    close(() => {
      if(targetListEl){
        targetListEl.classList.remove("sb-ledger-ripple");
        void targetListEl.offsetWidth;
        targetListEl.classList.add("sb-ledger-ripple");
      }
    });
  }
  function onKey(e){
    if(e.key === "Escape") confirm();
  }
  document.addEventListener("keydown", onKey);
  // 點頭像由全站共用的頭像點擊處理開個人資料，這裡補上按鈕邊緣和鍵盤操作
  pop.querySelectorAll("[data-member]").forEach(b => b.addEventListener("click", e => {
    if(!e.target.closest(".sb-avatar") && window.showMemberProfileModal) window.showMemberProfileModal(b.dataset.member);
  }));
  pop.querySelector(".sb-record-ok").addEventListener("click", confirm);
  const editBtn = pop.querySelector(".sb-record-edit");
  if(editBtn) editBtn.addEventListener("click", () => close(onEdit));
  pop.querySelector(".sb-record-ok").focus({ preventScroll:true });
}

function openFinancialKeypad(targetInput, onConfirm){
  if(!targetInput) return;
  const old = document.getElementById("sbFinancialKeypadDrawer");
  if(old) old.remove();

  const drawer = document.createElement("div");
  drawer.id = "sbFinancialKeypadDrawer";
  drawer.className = "sb-numpad-drawer";

  let curVal = String(targetInput.value || "");
  let expression = curVal === "0" ? "" : curVal;

  const updateDisplay = () => {
    const disp = document.getElementById("sbNumpadDisplayAmt");
    if(disp){
      disp.textContent = expression || "0";
    }
  };

  drawer.innerHTML = `
    <div class="sb-numpad-header">
      <div class="sb-numpad-display-amt" id="sbNumpadDisplayAmt">${expression || "0"}</div>
      <button type="button" class="sb-numpad-close-btn" id="sbNumpadCloseBtn">✕ 關閉</button>
    </div>
    <div class="sb-numpad-grid">
      <button type="button" class="sb-numpad-key" data-key="7">7</button>
      <button type="button" class="sb-numpad-key" data-key="8">8</button>
      <button type="button" class="sb-numpad-key" data-key="9">9</button>
      <button type="button" class="sb-numpad-key key-op" data-key="/">÷</button>

      <button type="button" class="sb-numpad-key" data-key="4">4</button>
      <button type="button" class="sb-numpad-key" data-key="5">5</button>
      <button type="button" class="sb-numpad-key" data-key="6">6</button>
      <button type="button" class="sb-numpad-key key-op" data-key="*">×</button>

      <button type="button" class="sb-numpad-key" data-key="1">1</button>
      <button type="button" class="sb-numpad-key" data-key="2">2</button>
      <button type="button" class="sb-numpad-key" data-key="3">3</button>
      <button type="button" class="sb-numpad-key key-op" data-key="-">-</button>

      <button type="button" class="sb-numpad-key" data-key=".">.</button>
      <button type="button" class="sb-numpad-key" data-key="0">0</button>
      <button type="button" class="sb-numpad-key key-op" data-key="backspace">⌫</button>
      <button type="button" class="sb-numpad-key key-op" data-key="+">+</button>

      <button type="button" class="sb-numpad-key key-op" data-key="clear" style="grid-column: span 2; font-size:15px;">清空 C</button>
      <button type="button" class="sb-numpad-key key-confirm" data-key="confirm" style="grid-column: span 2;">✓ 完成</button>
    </div>
  `;

  document.body.appendChild(drawer);

  const calculate = (str) => {
    try {
      const sanitized = str.replace(/[^0-9+\-*/.]/g, '');
      if(!sanitized) return 0;
      const fn = new Function(`return (${sanitized})`);
      const res = fn();
      return isFinite(res) ? Math.round(res * 100) / 100 : 0;
    } catch(e) {
      return null;
    }
  };

  drawer.querySelectorAll(".sb-numpad-key").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.key;
      if(key === "confirm"){
        const finalVal = calculate(expression);
        if(finalVal !== null){
          targetInput.value = finalVal;
          targetInput.dispatchEvent(new Event("input", { bubbles: true }));
          targetInput.dispatchEvent(new Event("change", { bubbles: true }));
          if(onConfirm) onConfirm(finalVal);
        }
        drawer.remove();
        return;
      }
      if(key === "clear"){
        expression = "";
        updateDisplay();
        return;
      }
      if(key === "backspace"){
        expression = expression.slice(0, -1);
        updateDisplay();
        return;
      }
      if(["+", "-", "*", "/"].includes(key)){
        if(expression && !["+", "-", "*", "/"].includes(expression.slice(-1))){
          expression += key;
        }
        updateDisplay();
        return;
      }
      if(key === "."){
        if(!expression.endsWith(".")){
          expression += ".";
        }
        updateDisplay();
        return;
      }
      expression += key;
      updateDisplay();
    });
  });

  const closeBtn = document.getElementById("sbNumpadCloseBtn");
  if(closeBtn){
    closeBtn.addEventListener("click", () => drawer.remove());
  }
}

window.getCategoryIcon = getCategoryIcon;
window.getCategoryMeta = getCategoryMeta;
window.getAvatarColor = getAvatarColor;
window.renderAvatarHTML = renderAvatarHTML;
window.showRecordSuccess = showRecordSuccess;
window.openFinancialKeypad = openFinancialKeypad;

// 單一成員的跨幣別淨結餘（換算成 TWD）。正數代表該收（債權人），負數代表
// 該付（債務人）。原本是寫死在「欠款大魔王」徽章裡面找全團最大值用的內層
// 迴圈，成員頭像個人資料卡也需要同一個算法，抽出來共用、不要維持兩份。
function computeMemberNetBalanceTWD(memberId, expenses, repayments){
  let paidTWD = 0, shareTWD = 0, repaidTWD = 0, receivedTWD = 0;

  (expenses || []).forEach(e => {
    const cur = e.currency || "TWD";
    const p = (e.payers || []).find(x => x.member_id === memberId);
    if(p) paidTWD += convertToTWD(p.amount, cur);
    const s = (e.shares || []).find(x => x.member_id === memberId);
    if(s) shareTWD += convertToTWD(s.amount, cur);
  });

  (repayments || []).forEach(r => {
    const cur = r.currency || "TWD";
    if(r.from_member === memberId) repaidTWD += convertToTWD(r.amount, cur);
    if(r.to_member === memberId) receivedTWD += convertToTWD(r.amount, cur);
  });

  return (paidTWD + repaidTWD) - (shareTWD + receivedTWD);
}
window.computeMemberNetBalanceTWD = computeMemberNetBalanceTWD;

// ============================================================
// 單筆支出的淨額拆算 + 事件時間軸債務矩陣
// ============================================================
// 這三個函式原本只存在 app.js（currency.html 專用），summary.html 沒載入
// app.js 用不到，導致個人資料卡「跟你的關係」當初只能自己另外寫一套簡化
// 版演算法，結果跟「逐筆債務表」的權威數字對不起來（同一對成員，資料卡
// 顯示還有欠款、債務表卻顯示已結清）。搬來這裡（currencies.js 兩邊都會
// 載入）之後，app.js 跟個人資料卡就能呼叫同一套算法，數字保證一致。
//
// 先把每個人「付的錢」跟「該負擔的錢」相抵，抵完還有剩的：
// 剩多的人 = 這筆支出的債權人，剩少（欠）的人 = 債務人。
// 再依債權人各自佔全部債權的比例，把每個債務人的欠款按比例分攤過去。
function computeExpenseNets(e){
  const paid = {};
  const share = {};

  (e.payers || []).forEach(p=>{
    const amount = Number(p.amount) || 0;
    if(amount <= 0) return;
    paid[p.member_id] = (paid[p.member_id] || 0) + amount;
  });

  (e.shares || []).forEach(s=>{
    const amount = Number(s.amount) || 0;
    if(amount <= 0) return;
    share[s.member_id] = (share[s.member_id] || 0) + amount;
  });

  const ids = new Set([...Object.keys(paid), ...Object.keys(share)]);
  const creditors = [];
  const debtors = [];

  ids.forEach(id=>{
    const net = (paid[id] || 0) - (share[id] || 0);
    if(net > 0.01) creditors.push({ id, amt: net });
    else if(net < -0.01) debtors.push({ id, amt: -net });
  });

  const totalCredit = creditors.reduce((sum, c) => sum + c.amt, 0);

  return { creditors, debtors, totalCredit };
}
window.computeExpenseNets = computeExpenseNets;

// 同一筆支出內，債務人盡量只還給少數幾個債權人 —
// 依「金額由大到小」配對（欠最多的人優先還給收最多的人），
// 而不是每個債權人都分一點小額。
// 債務關係表（buildDebtMatrix）跟債務明細（showPairDetail）
// 都只呼叫這個函式，兩邊數字保證一致。
function computeExpenseDebts(e){
  const { creditors, debtors } = computeExpenseNets(e);

  const cs = creditors.map(c => ({ ...c }))
    .sort((a,b) => b.amt - a.amt || (a.id > b.id ? 1 : -1));
  const ds = debtors.map(d => ({ ...d }))
    .sort((a,b) => b.amt - a.amt || (a.id > b.id ? 1 : -1));

  const result = {};
  let i = 0, j = 0;
  while(i < cs.length && j < ds.length){
    const creditor = cs[i];
    const debtor = ds[j];
    const amount = Math.min(creditor.amt, debtor.amt);
    if(amount > 0.01){
      if(!result[creditor.id]) result[creditor.id] = {};
      result[creditor.id][debtor.id] = (result[creditor.id][debtor.id] || 0) + amount;
      creditor.amt -= amount;
      debtor.amt -= amount;
    }
    if(creditor.amt <= 0.01) i++;
    if(debtor.amt <= 0.01) j++;
  }
  return result;
}
window.computeExpenseDebts = computeExpenseDebts;

// 支出跟還款依實際發生時間排成同一條時間軸，一筆一筆重演：一筆支出發生的
// 當下才會被之後的還款拿去沖銷，不能反過來讓「之後才發生」的支出去彌補
// 「之前就已經多還」的錢。這樣算出來的結果才會跟「債務明細」的往來紀錄
// 時間軸完全一致——同一對人之間如果同時出現雙方互欠（例如提早多還、後來
// 又欠了新的），不會自動幫你合併成一個淨數字，而是誠實地各自列出來，交給
// 「一鍵抵銷」處理。傳入的 expenses/repayments 必須已經是同一個幣別的。
function buildDebtMatrix(expenses, repayments){
  const owed = {};
  // 每一筆欠款「從哪天開始一直沒還清」：從 0 變成有欠的那個事件的日期；還清就清掉。
  // 掛在回傳物件上但不列舉（Object.keys 看不到），原本用 owed 的地方完全不受影響。
  const since = {};
  let curDate = "";

  function addDebt(creditorId, debtorId, amount){
    if(!creditorId) return;
    if(!debtorId) return;
    // 不允許自己欠自己
    if(creditorId === debtorId) return;
    if(!Number.isFinite(amount)) return;
    if(amount <= 0.01) return;

    if(!owed[creditorId]){
      owed[creditorId] = {};
    }
    if(!(owed[creditorId][debtorId] > 0.01)) (since[creditorId] || (since[creditorId] = {}))[debtorId] = curDate;
    owed[creditorId][debtorId] = (owed[creditorId][debtorId] || 0) + amount;
  }

  const events = [];

  expenses.forEach(e=>{
    const debts = computeExpenseDebts(e);
    Object.keys(debts).forEach(creditorId=>{
      Object.keys(debts[creditorId]).forEach(debtorId=>{
        events.push({
          type: "expense",
          creditorId,
          debtorId,
          amount: debts[creditorId][debtorId],
          date: e.expense_date || "",
          createdAt: e.created_at || ""
        });
      });
    });
  });

  (repayments || []).forEach(r=>{
    const payerId = r.from_member;
    const receiverId = r.to_member;
    const amount = Number(r.amount) || 0;
    if(!payerId || !receiverId || payerId === receiverId || amount <= 0.01) return;
    events.push({
      type: "repayment",
      payerId,
      receiverId,
      amount,
      date: r.payment_date || "",
      createdAt: r.created_at || ""
    });
  });

  // 依實際發生時間正序排列（舊到新；同一天同時刻時，支出先於還款發生）
  events.sort((a, b) => {
    const timeA = a.createdAt || (a.date ? a.date + "T00:00:00.000Z" : "");
    const timeB = b.createdAt || (b.date ? b.date + "T00:00:00.000Z" : "");
    if(timeA && timeB && timeA !== timeB) return timeA.localeCompare(timeB);
    const dA = a.date || "", dB = b.date || "";
    if(dA !== dB) return dA.localeCompare(dB);
    const aIsExp = a.type === "expense" ? 0 : 1;
    const bIsExp = b.type === "expense" ? 0 : 1;
    return aIsExp - bIsExp;
  });

  events.forEach(ev=>{
    curDate = ev.date || (ev.createdAt || "").slice(0, 10);
    if(ev.type === "expense"){
      addDebt(ev.creditorId, ev.debtorId, ev.amount);
      return;
    }

    const payerId = ev.payerId;
    const receiverId = ev.receiverId;
    let remaining = ev.amount;

    const receiverDebts = owed[receiverId] || (owed[receiverId] = {});
    const current = receiverDebts[payerId] || 0;
    const paid = Math.min(current, remaining);
    if(paid > 0){
      receiverDebts[payerId] = current - paid;
      if(receiverDebts[payerId] <= 0.01){ delete receiverDebts[payerId]; if(since[receiverId]) delete since[receiverId][payerId]; }
      remaining -= paid;
    }
    // 這筆還款發生的當下，能沖銷的欠款就這麼多，沖不完、多還的部分反過來
    // 記一筆「receiver 欠 payer」——這代表事後編輯把支出改小、或本來就
    // 多還了，都是真實的溢繳，不是錯誤，維持這個行為。
    if(remaining > 0.01){
      addDebt(payerId, receiverId, remaining);
    }
  });

  Object.defineProperty(owed, "__since", { value: since, enumerable: false });
  return owed;
}
window.buildDebtMatrix = buildDebtMatrix;

// 「你」跟某個特定對象之間的淨結餘，逐幣別分開列出（不像整體
// 淨結餘那樣換算成 TWD 合併成一個數字）——使用者反映這裡如果直接跨幣別
// 合併，看不出來是哪個幣別區欠的。回傳 { 幣別代碼: { owesYou, youOwe } }。
// 內部呼叫的是跟「逐筆債務表」完全同一套 buildDebtMatrix() 演算法（按幣別
// 分組後各自跑一次事件時間軸），數字保證跟債務表一致，不會再出現「資料卡
// 顯示還欠錢、債務表卻顯示已結清」的矛盾。
function computePairNetBalanceByCurrency(viewerId, otherId, expenses, repayments){
  const expByCur = {};
  (expenses || []).forEach(e => {
    const cur = e.currency || "TWD";
    (expByCur[cur] || (expByCur[cur] = [])).push(e);
  });
  const repByCur = {};
  (repayments || []).forEach(r => {
    const cur = r.currency || "TWD";
    (repByCur[cur] || (repByCur[cur] = [])).push(r);
  });

  const allCurrencies = new Set([...Object.keys(expByCur), ...Object.keys(repByCur)]);
  const byCurrency = {};
  allCurrencies.forEach(cur => {
    const owed = buildDebtMatrix(expByCur[cur] || [], repByCur[cur] || []);
    const owesYou = (owed[viewerId] && owed[viewerId][otherId]) || 0;
    const youOwe = (owed[otherId] && owed[otherId][viewerId]) || 0;
    if(owesYou > 0.01 || youOwe > 0.01){
      byCurrency[cur] = { owesYou, youOwe };
    }
  });

  return byCurrency;
}
window.computePairNetBalanceByCurrency = computePairNetBalanceByCurrency;

// app.js 裡也有一份一樣的 formatAmt()，但那份是包在它自己的 IIFE 裡、
// 外部檔案看不到——這裡單獨留一份給這個檔案自己的函式用，邏輯要跟
// app.js 那份保持一致（不四捨五入成整數，最多顯示到小數點後兩位）。
function formatAmt(v){
  if(v === undefined || v === null || isNaN(v) || Math.abs(v) < 0.001) return "0";
  const num = Number(v);
  return num.toLocaleString("zh-TW", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}
// 臺幣只寫到元（v1052）：群組首頁、搜尋、成員頁跟 Splitbill 用同一個寫法，同一筆錢才不會有兩個樣子
function sbAmt(v, code){ return formatAmt(code === "TWD" ? Math.round(Number(v) || 0) : v); }
window.sbAmt = sbAmt;

// ============================================================
// ⌨️ 電腦版專屬：鍵盤快捷鍵體系 (Desktop Keyboard Shortcuts)
// ============================================================
function initDesktopShortcuts(){
  if(window.sbShortcutsBound) return;
  window.sbShortcutsBound = true;

  window.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
    const isInput = tag === "input" || tag === "textarea" || tag === "select" || (e.target && e.target.isContentEditable);

    // 彈窗的 Esc 由 shared-ui.js 的全站彈窗管理處理（會走各彈窗自己的關閉鈕、打過字會先問），這裡只收數字鍵盤
    if(e.key === "Escape"){
      const numpad = document.getElementById("sbFinancialKeypadDrawer");
      if(numpad) numpad.remove();
      return;
    }

    if(isInput) return;

    // N、H、1–4、/、? 這些快捷鍵統一在 shared-ui.js 的 initShortcuts（每頁都有）
  });
}
window.initDesktopShortcuts = initDesktopShortcuts;

// ============================================================
// 📏 自適應字級：長標題自動縮小到剛好塞進一行 (Shrink-to-Fit Heading)
// ============================================================
// 有些語言的幣別名稱組出來的標題會比中文長很多（例如日文「マレーシア
// リンギットエリア」），與其死板寫死一個小字級犧牲短標題的視覺效果，
// 或是放任它換行撞到旁邊角落的語言切換/深淺色按鈕，這裡改成量測「這
// 段文字如果不換行、目前字級真正需要多寬」跟「容器實際能給多寬」兩個
// 數字，超過的話按比例縮小字級，直到剛好塞進一行；就算縮到最小字級
// 還是塞不下（理論上不會發生，防呆用），才退回允許正常換行，不會被
// 硬裁掉看不到字。
function fitTextToOneLine(el, minFontSize, overrideAvailable){
  if(!el) return;
  minFontSize = minFontSize || 15;
  const parent = el.parentElement;
  if(!parent) return;

  el.style.whiteSpace = "nowrap";
  el.style.fontSize = "";
  const baseFontSize = parseFloat(getComputedStyle(el).fontSize) || 16;

  // overrideAvailable 給那種「可用寬度不是單純扣掉同排手足元素就好」的
  // 情況用——例如頁面標題左右兩側卡著的是 position:absolute、脫離文件
  // 流的語言切換/深淺色按鈕，不是 parent 裡真正的手足節點，這裡沒辦法
  // 從 parent.children 量出來，呼叫端量好實際淨空寬度直接傳進來即可。
  let available;
  if(typeof overrideAvailable === "number"){
    available = overrideAvailable;
  } else {
    // 用 el 本身之外、扣掉同一行其他手足元素（例如標題旁邊的 logo）的
    // 寬度，才是這段文字真正能用的空間；抓 parent 的寬度、扣掉手足元素
    // 寬度＋間距，比只看 el 目前的寬度準（el 這時候可能已經被壓縮過）。
    const siblingsWidth = Array.from(parent.children).reduce((sum, child) => {
      return child === el ? sum : sum + child.getBoundingClientRect().width;
    }, 0);
    const gap = parseFloat(getComputedStyle(parent).gap) || 0;
    const gapCount = parent.children.length > 1 ? parent.children.length - 1 : 0;
    // clientWidth 含 parent 自己的 padding，但子元素只能用扣掉 padding
    // 之後的內容區——沒扣掉的話算出來的「可用空間」會比實際能用的還寬，
    // 導致明明會超出寬度卻誤判成「還放得下」。
    const parentStyle = getComputedStyle(parent);
    const parentPaddingX = (parseFloat(parentStyle.paddingLeft) || 0) + (parseFloat(parentStyle.paddingRight) || 0);
    available = parent.clientWidth - parentPaddingX - siblingsWidth - (gap * gapCount) - 4;
  }

  const natural = el.scrollWidth;
  if(available > 0 && natural > available){
    let scaled = Math.max(minFontSize, Math.floor(baseFontSize * available / natural));
    // 用 setProperty(..., "important") 而不是直接指定 el.style.fontSize——
    // 手機版斷點對 .app-header h1 這類標題本來就下了 !important 縮小字級
    // （見 shared.css 的 @media max-width:600px），一般行內樣式蓋不過
    // 樣式表裡的 !important，只有行內也標成 !important 才蓋得過去。
    el.style.setProperty("font-size", scaled + "px", "important");
    // 字級跟文字寬度不是完美線性關係（尤其中日文字型的字距/子像素捨入），
    // 照比例算出來的字級縮完一次不一定剛好卡在可用寬度內，這裡再逐 1px
    // 微調幾次收斂，比只縮一次準，也比每次都整段跑二分搜尋便宜。
    let guard = 0;
    while(el.scrollWidth > available && scaled > minFontSize && guard < 8){
      scaled -= 1;
      el.style.setProperty("font-size", scaled + "px", "important");
      guard++;
    }
    if(el.scrollWidth > available){
      el.style.whiteSpace = "normal";
    }
  } else {
    el.style.whiteSpace = "normal";
  }
}
window.fitTextToOneLine = fitTextToOneLine;

