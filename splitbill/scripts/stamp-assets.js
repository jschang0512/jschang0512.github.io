// ============================================================
// Split Bill — 幫每個檔案蓋上「內容指紋」當版本號（2026-11）
//
// 用法（每次發版前，改完 version.js 的 APP_VERSION 之後）：
//   node splitbill/scripts/stamp-assets.js
//
// 為什麼：以前每次發版，所有檔案的 ?v= 一起換，手機上的快取全部作廢，大家每次
// 更新都要把整個 App 重抓一遍。現在每個檔案的 ?v= 是它自己內容的指紋——沒改到的
// 檔案網址不變，快取繼續用；只有真的改了的檔案會重抓。sw.js 也會比對指紋，
// 確定抓到的內容跟網址對得上才存進快取（部署到一半時 CDN 可能還給舊內容）。
//
// 精簡版（v1041 起）：網頁載入的是 xxx.min.js / xxx.min.css，由這支腳本從 xxx.js / xxx.css 產生
// （只拿掉註解和空白，變數名稱不變），下載量少約三分之一。改程式一律改原始檔，不要改 .min 檔；
// 忘了跑這支，網頁就還是舊的（tests/min-fresh-test.mjs 會抓到）。
// 需要 esbuild，裝在專案外面一次就好：npm install --prefix ~/.cache/splitbill-build esbuild@0.25.12
//
// 會更新的地方：
//   0. 每個 .js / .css 旁邊的 .min 檔（第一行是原始檔的指紋）
//   1. i18n.js 裡的 SB_LANG_V（日文、英文翻譯檔的指紋，i18n.js 自己動態載入用）
//   1b. 中文翻譯按頁面拆開：i18n.min.js 只放核心，i18n-zh/<頁名>.js 每頁一個（scripts/i18n-split.js）
//   2. version.js 裡的 SB_ASSET_V（按需載入的檔案：AI 拆單、表單、節日場景、更新公告…）
//   3. 每個 .html 裡本地 .js / .css 的 ?v=
// 順序有關係：被別人引用的檔案先算，引用它的檔案（i18n.js、version.js）改完才算自己的指紋。
// 指紋演算法要跟 sw.js 的 verifyHash() 一樣：SHA-256 十六進位的前 10 碼。
// ============================================================
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const os = require("os");
const { createRequire } = require("module");

let esbuild;
try{ esbuild = createRequire(path.join(os.homedir(), ".cache", "splitbill-build", "x.js"))("esbuild"); }
catch(e){ console.error("找不到 esbuild，先執行一次：npm install --prefix ~/.cache/splitbill-build esbuild@0.25.12"); process.exit(1); }

const dir = path.resolve(__dirname, "..");
// 指紋用 Git 存的換行（LF）算：GitHub Pages 送出去的是 LF，Windows 上的工作副本可能被轉成 CRLF
const objLiteral = obj => "{" + Object.keys(obj).sort().map(k => JSON.stringify(k) + ": " + JSON.stringify(obj[k])).join(", ") + "}";

// 產生（或沿用）精簡版，回傳它的絕對路徑
const minName = f => f.replace(/(\.min)?\.(js|css)$/, ".min.$2");
const digest = s => crypto.createHash("sha256").update(s, "utf8").digest("hex").slice(0, 10);
let built = 0;
const done = new Map();
function minify(abs){
  if(done.has(abs)) return done.get(abs);
  const src = fs.readFileSync(abs, "utf8").replace(/\r\n/g, "\n"), out = minName(abs), css = abs.endsWith(".css");
  const code = "/*src:" + digest(src) + "*/\n" + esbuild.transformSync(src, { loader: css ? "css" : "js", minifyWhitespace: true, charset: "utf8", legalComments: "none", lineLimit: 500 }).code;
  if(!fs.existsSync(out) || fs.readFileSync(out, "utf8").replace(/\r\n/g, "\n") !== code){ fs.writeFileSync(out, code); built++; }
  const v = digest(code);
  done.set(abs, v);
  return v;
}
const minHash = f => minify(path.join(dir, f));

function setConst(file, name, value){
  const p = path.join(dir, file);
  const src = fs.readFileSync(p, "utf8");
  const re = new RegExp("const " + name + " = \\{[^}]*\\};");
  if(!re.test(src)) throw new Error(file + " 裡找不到 const " + name + " = {...};");
  fs.writeFileSync(p, src.replace(re, "const " + name + " = " + objLiteral(value) + ";"));
}

// 1. 翻譯檔 → i18n.js
setConst("i18n.js", "SB_LANG_V", { ja: minHash("i18n-ja.js"), en: minHash("i18n-en.js") });

// 1b. 中文翻譯按頁面拆開（見 scripts/i18n-split.js）：i18n.min.js 只放每頁都用到的，其他的每頁一個小檔
//     i18n-zh/<頁名>.js，頁面在 i18n.min.js 後面緊接著載入。i18n.min.js 第一行的指紋還是整份 i18n.js 的。
const split = require("./i18n-split.js");
const pl = split.plan(path.resolve(dir, ".."));
{
  const abs = path.join(dir, "i18n.js"), out = minName(abs);
  const code = "/*src:" + digest(fs.readFileSync(abs, "utf8").replace(/\r\n/g, "\n")) + "*/\n" + esbuild.transformSync(split.coreSource(pl), { loader: "js", minifyWhitespace: true, charset: "utf8", legalComments: "none", lineLimit: 500 }).code;
  if(!fs.existsSync(out) || fs.readFileSync(out, "utf8").replace(/\r\n/g, "\n") !== code){ fs.writeFileSync(out, code); built++; }
  done.set(abs, digest(code));
}
fs.mkdirSync(path.join(dir, "i18n-zh"), { recursive: true });
for(const page of pl.pages){
  const packFile = path.join(dir, "i18n-zh", page.name + ".js"), text = split.packSource(pl, page);
  if(!fs.existsSync(packFile) || fs.readFileSync(packFile, "utf8").replace(/\r\n/g, "\n") !== text) fs.writeFileSync(packFile, text);
  const html = fs.readFileSync(page.html, "utf8");
  if(html.includes("i18n-zh/" + page.name + ".min.js")) continue;
  const eol = html.includes("\r\n") ? "\r\n" : "\n";
  const next = html.replace(/(<script src="(?:\.\.\/splitbill\/)?i18n\.min\.js\?v=[^"]*"><\/script>)/, (m) => m + eol + split.packTag(page));
  if(next === html) throw new Error(page.html + " 裡找不到 i18n.min.js 的 <script>");
  fs.writeFileSync(page.html, next);
}

// 2. 按需載入的檔案 → version.js
const onDemand = ["ai-receipt.js", "ai-receipt.css", "category-more.js", "category-words.js", "einvoice.js", "expense-form-shared.js", "holiday-scene.js", "ledger-history.js", "pai-photos.js", "release-notes.js"];
const assetV = {};
onDemand.forEach(f => { if(fs.existsSync(path.join(dir, f))) assetV[f] = minHash(f); });
setConst("version.js", "SB_ASSET_V", assetV);

// 3. 各頁面引用的本地 js / css
// Splitbill 的頁面，加上群組首頁（/group/，用 ../splitbill/ 載入同一批檔案，也用自己的 group.js、group.css）
const groupDir = path.resolve(dir, "../group");
const htmlFiles = fs.readdirSync(dir).filter(f => f.endsWith(".html")).map(f => path.join(dir, f))
  .concat(fs.existsSync(groupDir) ? fs.readdirSync(groupDir).filter(f => f.endsWith(".html")).map(f => path.join(groupDir, f)) : []);
const seen = new Map();
let changed = 0;
for(const p of htmlFiles){
  const src = fs.readFileSync(p, "utf8");
  const out = src.replace(/((?:src|href)=")([^":?#]+\.(?:js|css))\?v=[^"]*(")/g, (m, a, file, b) => {
    const srcFile = file.replace(/\.min\.(js|css)$/, ".$1"), abs = path.resolve(path.dirname(p), srcFile);
    if(!fs.existsSync(abs)) return m;
    if(!seen.has(abs)) seen.set(abs, minify(abs));
    return a + minName(srcFile) + "?v=" + seen.get(abs) + b;
  });
  if(out !== src){ fs.writeFileSync(p, out); changed++; }
}
console.log("stamped " + seen.size + " files in " + htmlFiles.length + " pages (" + changed + " pages changed, " + built + " minified files written); zh core " + pl.core.length + " keys + " + pl.pages.length + " page packs; on-demand: " + Object.keys(assetV).length + "; languages: 2");
