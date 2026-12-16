// 派派照片跨裝置同步的自動測試：把 pai-photos.js 載進假的瀏覽器，雲端（Supabase Storage）
// 用記憶體假的，跑真的同步程式。測上傳、新裝置下載、刪除、只改配件位置、換照片、
// 從舊的公開資料夾（avatars）搬到私人資料夾（pai），以及搬家失敗時不能刪到這台的照片。
//   node splitbill/tests/pai-sync-test.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = readFileSync(join(dir, "pai-photos.js"), "utf8");
const MOODS = ["smile", "sweet", "sideeye", "stare", "smirk", "angry", "furious", "shock", "cry", "sob", "sinister", "dead", "joy", "sleep"];
const UID = "u1";
const PNG = "data:image/png;base64,iVBORw0KGgo=";
const JPG = "data:image/jpeg;base64,/9j/4AAQ";

// ---- 假的雲端：{ bucket: Map(path → { data: Blob }) } ----
function makeCloud(){
  const files = { avatars: new Map(), pai: new Map() };
  const fail = new Set(); // 讓某個 bucket 的下載失敗，例如 "avatars"
  const cdn = { stale: "" }; // "plain"：沒帶 cacheNonce 就讀到上一版；"always"：怎麼讀都是上一版
  const before = new Map();
  const hooks = { upload: null }; // 上傳到一半時插一腳（模擬使用者這時候又按了切換）
  const bucket = name => ({
    async upload(p, blob, opt){
      if(files[name].has(p) && !(opt && opt.upsert)) return { data: null, error: { message: "The resource already exists" } };
      if(files[name].has(p)) before.set(name + "/" + p, files[name].get(p));
      files[name].set(p, blob);
      if(hooks.upload){ const h = hooks.upload; await h(name, p); }
      return { data: { path: p }, error: null };
    },
    async download(p, opt){
      if(fail.has(name)) return { data: null, error: { message: "network", statusCode: "500" } };
      const old = before.get(name + "/" + p);
      if(old && (cdn.stale === "always" || (cdn.stale === "plain" && !(opt && opt.cacheNonce)))) return { data: old, error: null };
      return files[name].has(p) ? { data: files[name].get(p), error: null } : { data: null, error: { message: "Object not found", statusCode: "404" } };
    },
    async remove(ps){ ps.forEach(p => files[name].delete(p)); return { data: [], error: null }; },
    async list(folder, opt){
      const pre = folder + "/", q = (opt && opt.search) || "";
      return { data: [...files[name].keys()].filter(k => k.startsWith(pre) && k.slice(pre.length).includes(q)).map(k => ({ name: k.slice(pre.length) })), error: null };
    }
  });
  const sb = {
    auth: { async getSession(){ return { data: { session: { user: { id: UID } } } }; } },
    storage: { from: bucket }
  };
  return { files, fail, hooks, cdn, sb };
}
const json = async blob => JSON.parse(await blob.text());
const names = (cloud, b) => [...cloud.files[b].keys()].map(k => k.slice(UID.length + 1)).sort();

// ---- 一台假的裝置：自己的 localStorage、照片、載入 pai-photos.js ----
function makeDevice(cloud){
  const ls = new Map();
  let photos = {};
  const noop = () => {};
  const listeners = {};
  class FileReader {
    readAsDataURL(blob){
      blob.arrayBuffer().then(buf => {
        this.result = "data:" + (blob.type || "application/octet-stream") + ";base64," + Buffer.from(buf).toString("base64");
        this.onload && this.onload();
      }, e => this.onerror && this.onerror(e));
    }
  }
  const ctx = {
    console: { log: noop, warn: noop, error: console.error }, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise, RegExp, Error,
    Blob, FileReader, fetch, setTimeout, clearTimeout, Event: class { constructor(type){ this.type = type; } },
    localStorage: { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) },
    navigator: { onLine: true },
    document: {
      addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
      removeEventListener: noop, dispatchEvent: e => (listeners[e.type] || []).forEach(fn => fn(e)),
      getElementById: () => null, querySelector: () => null, createElement: () => ({}), readyState: "complete"
    },
    matchMedia: () => ({ matches: false }),
    t: k => k, escapeHtml: s => String(s),
    SB_PIE_MOODS: MOODS,
    sbPaiPhotos: () => photos,
    sbPaiSetPhoto: (m, p) => { photos = Object.assign({}, photos); if(p) photos[m] = p; else delete photos[m]; return true; },
    sbPaiPhotosReady: () => Promise.resolve(),
    sbPaiUsePhotos: () => ls.get("sb-pai-use-photos") === "1",
    sbPaiAccFit: () => { try { const f = JSON.parse(ls.get("sb-pai-acc-fit") || "null"); if(f) return f; } catch(e){} return { x: 0, y: 0, s: 1, r: 0 }; },
    sbPaiOutfit: () => null
  };
  const store = {
    get(k, d){ try { const v = JSON.parse(ls.get(k) ?? "null"); return v == null ? d : v; } catch(e){ return d; } },
    set(k, v){ ls.set(k, JSON.stringify(v)); }
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  ctx.sb = cloud.sb;
  ctx.__sbPaiCore = { store, reduced: () => true, has: () => false, pick: k => k, say: noop, refreshHeader: noop, wardrobeHTML: () => "", wardrobeClick: noop };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: "pai-photos.js" });
  const mod = ctx.sbPaiPhotosModule;
  return {
    ls, store,
    get photos(){ return JSON.parse(JSON.stringify(photos)); },
    setPhoto: (m, p) => ctx.sbPaiSetPhoto(m, p),
    push: moods => mod.syncPush(moods),
    pull: () => mod.syncPull(true),
    deleted: moods => store.set("sb-pai-del", moods),
    // 設定頁按「派派／我的照片」做的事
    toggle(on){ ls.set("sb-pai-use-photos", on ? "1" : "0"); store.set("sb-pai-on-dirty", true); return mod.syncPush([]); },
    get on(){ return ls.get("sb-pai-use-photos") === "1"; }
  };
}
const moved = d => d.store.set("sb-pai-moved-" + UID, true); // 已經搬過家的裝置

test("新照片會上傳到私人資料夾，清單記下檔名，本機拿掉 dirty", async () => {
  const cloud = makeCloud(), a = makeDevice(cloud); moved(a);
  a.setPhoto("smile", { src: PNG, free: true, dirty: true, fit: { x: 1, y: 2, s: 1.1, r: 5 } });
  await a.push(["smile"]);
  const files = names(cloud, "pai");
  assert.equal(files.length, 2);
  assert.ok(files.includes("pai.json"));
  const f = files.find(n => n.startsWith("pai-smile-"));
  assert.match(f, /\.png$/);
  const man = await json(cloud.files.pai.get(UID + "/pai.json"));
  assert.equal(man.moods.smile.f, f);
  assert.deepEqual(man.moods.smile.fit, { x: 1, y: 2, s: 1.1, r: 5 });
  assert.equal(a.photos.smile.f, f);
  assert.equal(a.photos.smile.dirty, undefined);
  assert.equal(names(cloud, "avatars").length, 0, "不能再寫到公開的 avatars");
});

test("新裝置拉下來：照片、配件位置都跟著來", async () => {
  const cloud = makeCloud(), a = makeDevice(cloud), b = makeDevice(cloud); moved(a); moved(b);
  a.setPhoto("smile", { src: JPG, dirty: true, fit: { x: -3, y: 0, s: 0.9, r: -10 } });
  await a.push(["smile"]);
  await b.pull();
  assert.equal(b.photos.smile.src.slice(0, 15), "data:image/jpeg");
  assert.equal(b.photos.smile.f, a.photos.smile.f);
  assert.deepEqual(b.photos.smile.fit, { x: -3, y: 0, s: 0.9, r: -10 });
});

test("一台刪掉，另一台同步後也刪掉，雲端的檔案也清掉", async () => {
  const cloud = makeCloud(), a = makeDevice(cloud), b = makeDevice(cloud); moved(a); moved(b);
  a.setPhoto("smile", { src: PNG, free: true, dirty: true });
  a.setPhoto("angry", { src: JPG, dirty: true });
  await a.push(["smile", "angry"]);
  await b.pull();
  assert.deepEqual(Object.keys(b.photos).sort(), ["angry", "smile"]);
  a.setPhoto("angry", null); a.deleted(["angry"]);
  await a.push(["angry"]);
  assert.ok(!names(cloud, "pai").some(n => n.startsWith("pai-angry-")));
  await b.pull();
  assert.deepEqual(Object.keys(b.photos), ["smile"]);
});

test("只改配件位置：不重傳照片，只改清單；別台拉到新位置", async () => {
  const cloud = makeCloud(), a = makeDevice(cloud), b = makeDevice(cloud); moved(a); moved(b);
  a.setPhoto("smile", { src: PNG, free: true, dirty: true });
  await a.push(["smile"]);
  await b.pull();
  const before = names(cloud, "pai");
  a.setPhoto("smile", Object.assign(a.photos.smile, { fit: { x: 4, y: 4, s: 1.2, r: 30 }, fitDirty: true }));
  await a.push(["smile"]);
  assert.deepEqual(names(cloud, "pai"), before, "檔案沒有變");
  assert.equal(a.photos.smile.fitDirty, undefined);
  await b.pull();
  assert.deepEqual(b.photos.smile.fit, { x: 4, y: 4, s: 1.2, r: 30 });
});

test("換一張照片：舊檔刪掉，只留新的", async () => {
  const cloud = makeCloud(), a = makeDevice(cloud); moved(a);
  a.setPhoto("smile", { src: PNG, free: true, dirty: true });
  await a.push(["smile"]);
  const first = a.photos.smile.f;
  a.setPhoto("smile", { src: JPG, dirty: true });
  await a.push(["smile"]);
  const photos = names(cloud, "pai").filter(n => n.startsWith("pai-smile-"));
  assert.equal(photos.length, 1);
  assert.notEqual(photos[0], first);
});

test("舊的公開資料夾有照片：複製到私人資料夾、刪掉舊的，新裝置照樣拿到照片", async () => {
  const cloud = makeCloud();
  const man = { v: 1, updated: 1, on: true, moods: { smile: { f: "pai-smile-abc123.png", free: true, fit: { x: 0, y: -2, s: 1, r: 0 } } } };
  cloud.files.avatars.set(UID + "/pai.json", new Blob([JSON.stringify(man)], { type: "application/json" }));
  cloud.files.avatars.set(UID + "/pai-smile-abc123.png", new Blob([Buffer.from("png")], { type: "image/png" }));
  cloud.files.avatars.set(UID + "/avatar.jpg", new Blob([Buffer.from("me")], { type: "image/jpeg" })); // 大頭貼不能動到
  const b = makeDevice(cloud);
  await b.pull();
  assert.deepEqual(names(cloud, "avatars"), ["avatar.jpg"]);
  assert.deepEqual(names(cloud, "pai"), ["pai-smile-abc123.png", "pai.json"]);
  assert.equal(b.photos.smile.f, "pai-smile-abc123.png");
  assert.deepEqual(b.photos.smile.fit, { x: 0, y: -2, s: 1, r: 0 });
  assert.equal(b.store.get("sb-pai-moved-" + UID, false), true);
});

test("搬家失敗：這台的照片不能被當成「別台刪掉了」，舊檔也留著下次再搬", async () => {
  const cloud = makeCloud();
  const man = { v: 1, updated: 1, moods: { smile: { f: "pai-smile-abc123.png", free: true } } };
  cloud.files.avatars.set(UID + "/pai.json", new Blob([JSON.stringify(man)], { type: "application/json" }));
  cloud.files.avatars.set(UID + "/pai-smile-abc123.png", new Blob([Buffer.from("png")], { type: "image/png" }));
  cloud.fail.add("avatars");
  const a = makeDevice(cloud);
  a.setPhoto("smile", { src: PNG, free: true, f: "pai-smile-abc123.png" }); // 這台本來就有，已經同步過
  await a.pull();
  assert.ok(a.photos.smile, "照片還在");
  assert.equal(names(cloud, "avatars").length, 2, "舊檔還在");
  assert.equal(names(cloud, "pai").length, 0, "失敗時不同步");
  assert.equal(a.store.get("sb-pai-moved-" + UID, false), false);
  // 下次網路好了就搬成功
  cloud.fail.delete("avatars");
  await a.pull();
  assert.deepEqual(names(cloud, "avatars"), []);
  assert.ok(a.photos.smile, "照片還在");
  assert.deepEqual(names(cloud, "pai"), ["pai-smile-abc123.png", "pai.json"]);
});

test("沒登入：什麼都不做，本機的照片留著等下次", async () => {
  const cloud = makeCloud();
  cloud.sb.auth.getSession = async () => ({ data: { session: null } });
  const a = makeDevice(cloud);
  a.setPhoto("smile", { src: PNG, free: true, dirty: true });
  await a.push(["smile"]);
  assert.equal(a.photos.smile.dirty, true);
  assert.equal(names(cloud, "pai").length, 0);
});

test("A 切到我的照片後，還沒同步的 B 換照片，不能把 A 的選擇蓋回派派", async () => {
  const cloud = makeCloud(), a = makeDevice(cloud), b = makeDevice(cloud); moved(a); moved(b);
  a.setPhoto("smile", { src: PNG, free: true, dirty: true });
  await a.push(["smile"]);
  await b.pull();
  assert.equal(b.on, false);
  await a.toggle(true);
  // B 的設定頁開著、還沒重新同步，就換了一張生氣的照片
  b.setPhoto("angry", { src: JPG, dirty: true });
  await b.push(["angry"]);
  const man = await json(cloud.files.pai.get(UID + "/pai.json"));
  assert.equal(man.on, true, "雲端還是「我的照片」");
  await a.pull();
  assert.equal(a.on, true, "A 不會被切回派派");
  await b.pull();
  assert.equal(b.on, true, "B 跟著變成我的照片");
});

test("剛寫完就讀到快取裡的舊清單：切到「我的照片」不能跳回派派", async () => {
  const cloud = makeCloud(), a = makeDevice(cloud); moved(a);
  a.setPhoto("smile", { src: PNG, free: true, dirty: true });
  await a.push(["smile"]);
  cloud.cdn.stale = "always";
  for(const on of [true, false, true]){
    await a.toggle(on); await a.pull(); // 設定頁切到「我的照片」就是先寫再讀
    assert.equal(a.on, on);
    assert.equal((await json(cloud.files.pai.get(UID + "/pai.json"))).on, on, "雲端存的也是剛按的");
  }
  // 讀到舊清單時加的新照片也不能不見
  a.setPhoto("angry", { src: JPG, dirty: true });
  await a.push(["angry"]); await a.pull();
  assert.deepEqual(Object.keys(a.photos).sort(), ["angry", "smile"]);
});

test("別台讀清單會繞過快取，馬上拿到新的選擇", async () => {
  const cloud = makeCloud(), a = makeDevice(cloud), b = makeDevice(cloud); moved(a); moved(b);
  a.setPhoto("smile", { src: PNG, free: true, dirty: true });
  await a.push(["smile"]); await b.pull();
  cloud.cdn.stale = "plain";
  await a.toggle(true); await b.pull();
  assert.equal(b.on, true);
});

test("同步到一半又按了切換：最後一次按的才算數", async () => {
  const cloud = makeCloud(), a = makeDevice(cloud), b = makeDevice(cloud); moved(a); moved(b);
  a.setPhoto("smile", { src: PNG, free: true, dirty: true });
  await a.push(["smile"]);
  let again = null;
  cloud.hooks.upload = async (bucket, p) => {
    if(!p.endsWith("pai.json") || again) return;
    again = a.toggle(false); // 清單正在寫的時候，使用者又切回派派
  };
  await a.toggle(true);
  await again;
  cloud.hooks.upload = null;
  assert.equal(a.on, false);
  const man = await json(cloud.files.pai.get(UID + "/pai.json"));
  assert.equal(man.on, false, "雲端是最後按的派派");
  await a.pull();
  assert.equal(a.on, false, "拉下來也不會跳回我的照片");
  await b.pull();
  assert.equal(b.on, false);
});

test("舊版的整體配件位置：沒單獨調過的照片，換裝置後配件位置一樣", async () => {
  const cloud = makeCloud(), a = makeDevice(cloud), b = makeDevice(cloud); moved(a); moved(b);
  a.ls.set("sb-pai-acc-fit", JSON.stringify({ x: 3, y: -5, s: 1.3, r: 0 }));
  a.setPhoto("smile", { src: PNG, free: true, dirty: true }); // 沒有自己的 fit
  await a.push(["smile"]);
  await b.pull();
  assert.deepEqual(b.photos.smile.fit, { x: 3, y: -5, s: 1.3, r: 0 });
});

test("舊版上傳、清單裡沒有配件位置的照片：有舊整體位置的那台補傳上去", async () => {
  const cloud = makeCloud(), a = makeDevice(cloud), b = makeDevice(cloud); moved(a); moved(b);
  a.setPhoto("smile", { src: PNG, free: true, dirty: true });
  await a.push(["smile"]); // 那時還沒有 fit
  await b.pull();
  a.ls.set("sb-pai-acc-fit", JSON.stringify({ x: 2, y: 2, s: 0.8, r: 10 }));
  await a.pull();
  assert.deepEqual(a.photos.smile.fit, { x: 2, y: 2, s: 0.8, r: 10 });
  await b.pull();
  assert.deepEqual(b.photos.smile.fit, { x: 2, y: 2, s: 0.8, r: 10 });
});
