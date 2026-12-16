// ============================================================
// Groups — service worker（範圍：/group/）。跟 Splitbill 的 sw.js 同一套做法：
//   · 群組首頁和設定頁：先問網路（2.5 秒沒回應或離線就用存著的那份）
//   · 帶 ?v=指紋 的 js / css（包括 ../splitbill/ 共用的那些）：內容不會變，存一次一直用
//   · 圖示：先用存著的，背景再更新
// Supabase 的資料（別的網域）不經過這裡，永遠直接上網拿最新的。
// ============================================================
importScripts("../splitbill/version.js");
const CACHE_NAME = "groups-v" + APP_VERSION;
const ASSET_CACHE = "groups-assets";
const PAGES = ["index.html", "settings.html", "poll.html", "events.html", "members.html", "recap.html"];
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
async function precacheAssets(){
  const shell = await caches.open(CACHE_NAME);
  const assets = await caches.open(ASSET_CACHE);
  const urls = new Set();
  for(const page of PAGES){
    const res = await shell.match(page);
    if(!res) continue;
    const html = await res.text();
    for(const m of html.matchAll(/(?:src|href)="([^":?#]+\.(?:js|css)\?v=[^"]+)"/g)) urls.add(new URL(m[1], self.registration.scope).href);
  }
  await Promise.allSettled([...urls].map(async u => { if(!(await assets.match(u))) await fetchAndStoreAsset(new Request(u)); }));
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(APP_SHELL)).then(() => precacheAssets().catch(() => {})));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("groups-") && k !== CACHE_NAME && k !== ASSET_CACHE).map((k) => caches.delete(k))))
    .then(() => caches.open(ASSET_CACHE)).then(async (c) => { // v1041 起改用 .min 檔，舊的原始檔不用留
      for(const k of await c.keys()) if(!/\.min\.(js|css)$/.test(new URL(k.url).pathname)) await c.delete(k);
    }));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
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
  // 群組自己的頁面：先問網路，慢或離線就用存著的
  if(!url.pathname.startsWith("/group/")) return;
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
