// ============================================================
// 中文翻譯按頁面拆開（v1055）
//
// 中文字串還是只寫在 i18n.js 一個地方（新增、修改都照舊）。發版跑 stamp-assets.js 時，這支會：
//   1. 找出每一頁會用到哪些 key：頁面本身、它載入的 js（還有那些 js 再載入的）、所有按需載入的檔案，
//      加上 i18n.js 自己的程式碼。
//   2. 每一頁都用到的、或哪一頁都找不到的 key → 留在 i18n.min.js（核心）。
//   3. 其他的 → 每頁一個小檔 i18n-zh/<頁名>.js（群組的頁面叫 group-<頁名>.js），只放那一頁要的，
//      頁面在 i18n.min.js 後面緊接著載入它。
// 這兩種檔都是產生出來的，不要手改；改了字串或程式用到新的 key，重跑 stamp-assets.js 就好
// （tests/i18n-split-test.mjs 會抓到忘了跑的情況）。
//
// 寧可多放不要漏：程式裡任何長得像 key 的字（不管有沒有引號、是不是在註解裡）都算用到；
// 字串拼出來的 key（"pai.outfit." + id、sbNagPickKey(["nag.yay"]) 這種只寫前半段的）
// 會把所有以那段開頭的 key 都算進去；`${x}.title`、x + ".title" 這種只寫後半段的，以它結尾的都算。
// 日文、英文翻譯檔（i18n-ja.js / i18n-en.js）不拆，選了那個語言才整份載入。
// ============================================================
const fs = require("fs");
const path = require("path");

// 幾乎不用翻譯的頁面：不參加「每一頁都用到」的判斷，不然核心會變小，其他頁都要多下載
const LIGHT = ["group-money"];
const ON_DEMAND = ["ai-receipt.js", "category-words.js", "einvoice.js", "expense-form-shared.js", "holiday-scene.js", "pai-photos.js", "release-notes.js"];
// 只有某一頁會載入的：version.js 的檔案清單每頁都有，提到它不算那一頁用到，要那一頁自己的程式提到才算
const PAGE_ONLY = ["ledger-history.js"];
const DICT_START = '  "zh-Hant": {\n';
const DICT_END = "\n  }\n};";
const lf = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const slash = (p) => p.replace(/\\/g, "/");

// i18n.js 的中文字典：回傳 { src, start, end, dict }（start/end 是字典內容在 src 裡的位置）
function readDict(sbDir){
  const src = lf(path.join(sbDir, "i18n.js"));
  const a = src.indexOf(DICT_START), b = src.indexOf(DICT_END, a);
  if(a < 0 || b < 0) throw new Error("i18n.js 裡找不到 \"zh-Hant\" 字典");
  const start = a + DICT_START.length;
  const dict = Function("return {" + src.slice(start, b) + "\n}")();
  return { src, start, end: b, dict };
}

// 一頁實際會跑到的檔案：頁面、<script src>、程式裡寫到的 xxx.js（一路往下找）、所有按需載入的檔案
function filesFor(html, sbDir){
  const files = new Set([html]), queue = [html];
  const add = (abs) => {
    abs = slash(abs).replace(/\.min\.js$/, ".js");
    if(!abs.endsWith(".js") || /\/i18n(-ja|-en|-legal)?\.js$/.test(abs) || /\/i18n-zh\//.test(abs)) return;
    if(fs.existsSync(abs) && !files.has(abs)){ files.add(abs); queue.push(abs); }
  };
  ON_DEMAND.forEach((f) => add(path.join(sbDir, f)));
  while(queue.length){
    const f = queue.shift(), text = lf(f), dir = path.dirname(f);
    for(const m of text.matchAll(/src="([^":?#]+\.js)(?:\?[^"]*)?"/g)) add(path.resolve(dir, m[1]));
    for(const m of text.matchAll(/["'`]((?:\.\.\/)*[\w./-]*?[\w-]+(?:\.min)?\.js)["'`?]/g)){ if(path.basename(f) === "version.js" && PAGE_ONLY.includes(m[1])) continue; add(path.resolve(dir, m[1])); add(path.join(sbDir, path.basename(m[1]))); }
  }
  return [...files];
}

// 這段文字用到的 key
function keysIn(text, keys, keySet, need){
  const startsWith = (p) => keys.filter((k) => k.startsWith(p));
  for(const m of text.matchAll(/(?<![\w.$-])([A-Za-z][\w-]*(?:\.[\w-]*)+)/g)){
    const w = m[1];
    if(keySet.has(w)) need.add(w);
    startsWith(w).forEach((k) => need.add(k));
  }
  for(const m of text.matchAll(/`([A-Za-z][\w-]*(?:\.[\w-]*)*)\$\{/g)) if(m[1].length > 2) startsWith(m[1]).forEach((k) => need.add(k));
  for(const m of text.matchAll(/["'`]([A-Za-z][\w-]*)["'`]\s*\+/g)) if(keys.some((k) => k.startsWith(m[1] + "."))) startsWith(m[1] + ".").forEach((k) => need.add(k));
  for(const m of text.matchAll(/(?:\+\s*["'`]|\})(\.[\w.-]+)[`$"']/g)) keys.filter((k) => k.endsWith(m[1])).forEach((k) => need.add(k));
}

// 頁面清單＋每頁的小檔名稱
function pagesOf(root){
  const out = [];
  for(const [d, prefix] of [["splitbill", ""], ["group", "group-"]]){
    const dir = path.join(root, d);
    if(!fs.existsSync(dir)) continue;
    for(const f of fs.readdirSync(dir).filter((x) => x.endsWith(".html")).sort()){
      const abs = slash(path.join(dir, f));
      if(/i18n(\.min)?\.js/.test(lf(abs))) out.push({ html: abs, name: prefix + f.replace(/\.html$/, "") });
    }
  }
  return out;
}

// 整體規劃：{ dict, keys, core, pages:[{ html, name, need:Set, pack:[keys] }] }
function plan(root){
  root = slash(path.resolve(root));
  const sbDir = root + "/splitbill";
  const { src, start, end, dict } = readDict(sbDir);
  const keys = Object.keys(dict), keySet = new Set(keys);
  const code = src.slice(0, start) + src.slice(end);
  const pages = pagesOf(root).map((p) => {
    const need = new Set();
    keysIn(code, keys, keySet, need);
    filesFor(p.html, sbDir).forEach((f) => keysIn(lf(f), keys, keySet, need));
    return Object.assign(p, { need });
  });
  const full = pages.filter((p) => !LIGHT.includes(p.name));
  const core = keys.filter((k) => full.every((p) => p.need.has(k)) || !pages.some((p) => p.need.has(k)));
  const coreSet = new Set(core);
  pages.forEach((p) => { p.pack = keys.filter((k) => p.need.has(k) && !coreSet.has(k)); });
  return { src, start, end, dict, keys, core, pages };
}

const entry = (dict, k) => "  " + JSON.stringify(k) + ": " + JSON.stringify(dict[k]);

// 核心版 i18n.js 的原始碼（還沒精簡）：字典只留核心的 key
function coreSource(pl){
  return pl.src.slice(0, pl.start) + pl.core.map((k) => "  " + entry(pl.dict, k)).join(",\n") + pl.src.slice(pl.end);
}

// 某一頁的小檔內容
function packSource(pl, page){
  const rel = page.name.startsWith("group-") ? "group/" + page.name.slice(6) : "splitbill/" + page.name;
  return "// 自動產生（splitbill/scripts/stamp-assets.js），不要手改：" + rel + ".html 用到、i18n.min.js 裡沒有的中文字串。\n" +
    "// 要改字串請改 splitbill/i18n.js，再重跑 stamp-assets.js。\n" +
    "Object.assign(I18N[\"zh-Hant\"], {\n" + page.pack.map((k) => entry(pl.dict, k)).join(",\n") + "\n});\n";
}

// 頁面裡小檔的 <script> 標籤（接在 i18n.min.js 後面）
function packTag(page){
  const base = page.name.startsWith("group-") ? "../splitbill/" : "";
  return '<script src="' + base + "i18n-zh/" + page.name + '.min.js?v=0"></script>';
}

module.exports = { plan, coreSource, packSource, packTag, ON_DEMAND };
