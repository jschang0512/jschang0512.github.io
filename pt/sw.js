/* sw.js — /pt/ 沒網路也能開，訊號差的時候也不用等。範圍只有 /pt/。
   頁面：先問網站，1.2 秒沒回或沒網路就用存好的，所以更新過馬上看得到。
   樣式和程式（網址有 ?v=）：存過就直接用，不再問。所以改了這些檔案，每一頁的 ?v= 一定要加 1（pt/tests/version-test.mjs 會檢查）。
   vault.json（加密的時刻表和薪資單）：先用存好的，同時在背後更新；頁面說 no-cache 的（登入、首頁檢查金鑰）就先問網站。
   App 的安裝檔不存。存的都是公開的檔案，密碼、金鑰、使用者填的東西都不在這裡。 */
"use strict";
const BOX = "pt-1", DIR = new URL("./", self.location).pathname, PAGES = ["index.html", "home.html", "salary.html", "schedule.html", "positions.html"].map((f)=> DIR + f), VAULT = DIR + "vault.json", WAIT = 1200;
const pageOf = (path)=>{ const p = path === DIR ? DIR + "index.html" : path; return PAGES.includes(p) ? p : ""; };
// 頁面裡用到的檔案。教學按了才載入，不在頁面裡，所以另外加
const filesIn = (html)=>{ const list = [...html.matchAll(/(?:src|href|srcset)="([\w.-]+\?v=\d+)"/g)].map((m)=> m[1]), v = (/\?v=\d+/.exec(html) || [""])[0]; return [...new Set([...list, "guide.css" + v, "guide.js" + v])].map((f)=> new URL(DIR + f, self.location).href); };
async function getAll(box, html){ await Promise.all(filesIn(html).map(async (u)=>{ if(await box.match(u)) return; const r = await fetch(u); if(!r.ok) throw new Error(u); await box.put(u, r); })); }
// 先把新頁面要用的檔案都存好，才換掉舊的頁面：斷在一半也不會打不開
async function keepPage(path, res){ const box = await caches.open(BOX), html = await res.clone().text(), old = await box.match(path); if(old && await old.text() === html) return false; await getAll(box, html); await box.put(path, res); return true; }
async function sweep(){   // 沒有頁面在用的舊檔案刪掉
  const box = await caches.open(BOX), pages = await Promise.all(PAGES.map((p)=> box.match(p))); if(pages.some((p)=> !p)) return;
  const used = new Set((await Promise.all(pages.map((p)=> p.text()))).flatMap(filesIn));
  for(const q of await box.keys()){ const u = new URL(q.url); if(u.search && !used.has(u.href)) await box.delete(q); }
}
const refresh = async (cache)=>{ await Promise.all(PAGES.map(async (p)=>{ const r = await fetch(p, { cache }); if(!r.ok) throw new Error(p); await keepPage(p, r); })); await sweep(); };
async function newVault(){ const r = await fetch(VAULT, { cache: "no-cache" }); if(r.ok) await (await caches.open(BOX)).put(VAULT, r.clone()); return r; }

addEventListener("install", (e)=>{ self.skipWaiting(); e.waitUntil(Promise.all([refresh("default"), newVault()])); });
addEventListener("activate", (e)=> e.waitUntil((async ()=>{ for(const k of await caches.keys()) if(k.startsWith("pt-") && k !== BOX) await caches.delete(k); await self.clients.claim(); })()));
addEventListener("fetch", (e)=>{
  const q = e.request, u = new URL(q.url); if(q.method !== "GET" || u.origin !== self.location.origin) return;
  const page = q.mode === "navigate" ? pageOf(u.pathname) : "";
  if(page){
    const net = fetch(q).then((r)=>{ if(!r.ok) throw new Error("page " + r.status); if(!r.redirected) e.waitUntil(keepPage(page, r.clone()).then((changed)=> changed ? refresh("no-cache") : null).catch(()=>{})); return r; });
    e.waitUntil(net.catch(()=>{}));
    e.respondWith((async ()=>{ const old = await (await caches.open(BOX)).match(page); if(!old) return net; return Promise.race([net.catch(()=> old), new Promise((ok)=> setTimeout(()=> ok(old), WAIT))]); })());
  }else if(u.pathname === VAULT){
    const net = newVault(); e.waitUntil(net.catch(()=>{}));
    e.respondWith((async ()=>{ const old = await (await caches.open(BOX)).match(VAULT); if(!old) return net; return /no-cache|reload|no-store/.test(q.cache) ? net.then((r)=> r.ok ? r : old, ()=> old) : old; })());
  }else if(/^\?v=\d+$/.test(u.search) && u.pathname.startsWith(DIR)) e.respondWith((async ()=>{ const box = await caches.open(BOX), old = await box.match(q.url); if(old) return old; const r = await fetch(q); if(r.ok) e.waitUntil(box.put(q.url, r.clone())); return r; })());
});
