// ============================================================
// Groups — service worker（範圍：/group/）。跟 Splitbill 的 sw.js 同一套做法：
//   · 群組的頁面（v1042）：先用存著的那份馬上打開，背景再抓新的，下次打開就是新的
//   · 字型清單、supabase-js（別的網域、網址固定）：一樣先用存著的
//   · 帶 ?v=指紋 的 js / css（包括 ../splitbill/ 共用的那些）：內容不會變，存一次一直用
//   · 圖示：先用存著的，背景再更新
// Supabase 的資料（別的網域）不經過這裡，永遠直接上網拿最新的。
// ============================================================
importScripts("../splitbill/version.js");
const CACHE_NAME = "groups-v" + APP_VERSION;
const ASSET_CACHE = "groups-assets";
const EXT_CACHE = "groups-ext";
const EXT = /^https:\/\/(fonts\.googleapis\.com\/css2\?|cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[\d.]+$)/;
const PAGES = ["index.html", "settings.html", "poll.html", "events.html", "members.html", "recap.html", "wish.html", "notice.html", "memory.html", "search.html"];
const APP_SHELL = PAGES.concat(["manifest.json", "icon.svg", "icon-mono.svg", "icon-192.png", "icon-512.png", "apple-touch-icon.png"]);

// 指紋 = 內容 SHA-256 的前 10 碼（跟 splitbill/scripts/stamp-assets.js 一樣）
async function verifyHash(url, response){
  const v = new URL(url).searchParams.get("v") || "";
  if(!/^[0-9a-f]{10}$/.test(v)) return true;
  const buf = await response.clone().arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  const hex = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
  return hex.slice(0, 10) === v;
}
async function fetchAndStoreAsset(request){
  const response = await fetch(request, { cache: "no-cache" });
  if(response && response.ok && await verifyHash(request.url, response)){
    const cache = await caches.open(ASSET_CACHE);
    const url = new URL(request.url);
    const keys = await cache.keys();
    await Promise.all(keys.filter(k => { const u = new URL(k.url); return u.pathname === url.pathname && u.search !== url.search; }).map(k => cache.delete(k)));
    await cache.put(request, response.clone());
  }
  return response;
}
// 新版安裝時：讀兩頁用到的 js / css，只下載還沒有的
async function storePageAssets(html){
  const assets = await caches.open(ASSET_CACHE);
  const urls = [...new Set([...html.matchAll(/(?:src|href)="([^":?#]+\.(?:js|css)\?v=[^"]+)"/g)].map((m) => new URL(m[1], self.registration.scope).href))];
  await Promise.allSettled(urls.map(async (u) => { if(!(await assets.match(u))) await fetchAndStoreAsset(new Request(u)); }));
  return (await Promise.all(urls.map((u) => assets.match(u)))).every(Boolean);
}
async function precacheAssets(){
  const shell = await caches.open(CACHE_NAME);
  for(const page of PAGES){
    const res = await shell.match(page);
    if(!res) continue;
    await storePageAssets(await res.text());
  }
}
// 背景抓這一頁的新版：它用到的 js / css 都存好了才換上，下次打開才不會缺檔案
async function refreshPage(page){
  const res = await fetch(page, { cache: "no-cache" });
  if(!res.ok || res.redirected) return res;
  const copy = res.clone(), html = await res.clone().text();
  if(await storePageAssets(html)) await (await caches.open(CACHE_NAME)).put(page, copy);
  return res;
}
async function openPage(event, page){
  const hit = await (await caches.open(CACHE_NAME)).match(page);
  if(!hit) return fetch(event.request).catch(async () => (await caches.match(page)) || Response.error());
  event.waitUntil(refreshPage(page).catch(() => {}));
  return hit;
}
async function openExternal(event, url){
  const cache = await caches.open(EXT_CACHE), hit = await cache.match(url);
  const get = () => fetch(url, { mode: "cors", credentials: "omit" }).then(async (res) => { if(res.ok) await cache.put(url, res.clone()); return res; });
  if(!hit) return get().catch(() => fetch(event.request));
  if(url.includes("fonts.googleapis")) event.waitUntil(get().catch(() => {}));   // supabase-js 的網址帶版本，內容不會變
  return hit;
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(APP_SHELL.map((u) => new Request(u, { cache: "no-cache" })))).then(() => precacheAssets().catch(() => {})));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("groups-") && k !== CACHE_NAME && k !== ASSET_CACHE && k !== EXT_CACHE).map((k) => caches.delete(k))))
    .then(() => caches.open(ASSET_CACHE)).then(async (c) => { // v1041 起改用 .min 檔，舊的原始檔不用留
      for(const k of await c.keys()) if(!/\.min\.(js|css)$/.test(new URL(k.url).pathname)) await c.delete(k);
    }));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if(req.method === "GET" && EXT.test(req.url)){ event.respondWith(openExternal(event, req.url)); return; }
  if(req.method !== "GET" || url.origin !== self.location.origin) return;
  if(url.pathname.toLowerCase().endsWith(".apk")) return;

  const v = url.searchParams.get("v");
  if(v && /^[0-9a-f]{10}$/.test(v)){
    event.respondWith(caches.match(req, { cacheName: ASSET_CACHE }).then((hit) => hit || fetchAndStoreAsset(req).catch(() => caches.match(req))));
    return;
  }
  if(/\.(png|svg|ico|webp|jpg|jpeg)$/i.test(url.pathname)){
    event.respondWith(caches.match(req).then((hit) => {
      const network = fetch(req, { cache: "no-cache" }).then((res) => {
        if(res && res.ok){ const copy = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      if(hit){ event.waitUntil(network); return hit; }
      return network;
    }));
    return;
  }
  if(!url.pathname.startsWith("/group/")) return;
  // 群組自己的頁面：存著的先打開
  const page = url.pathname.slice(7) || "index.html";
  if(req.mode === "navigate" && PAGES.includes(page)){ event.respondWith(openPage(event, page)); return; }
  // 其他：先問網路，慢或離線就用存著的
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  event.respondWith(
    fetch(req, { cache: "no-cache", signal: controller.signal })
      .then((res) => {
        if(res && res.ok){ const copy = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(async () => (await caches.match(req, { ignoreSearch: true })) || fetch(req))
      .finally(() => clearTimeout(timer))
  );
});
