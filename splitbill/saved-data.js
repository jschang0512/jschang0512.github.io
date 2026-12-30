// ============================================================
// 上次讀到的內容（v1060）：沒網路、網路很慢、伺服器出錯時，每一頁都還看得到東西
//
// 緊接在 supabase-js 後面載入，把 supabase.createClient 包一層，各頁的程式不用改：
//   · 讀帳目、成員、投票…（只有下面 TABLES / CALLS 列的）成功時，順手把答案存在這台裝置
//     （Cache Storage，跟著帳號分開放）。
//   · 同一個問題讀不到（斷線、伺服器 5xx、等超過 8 秒）就先再試一次，還是不行就給上次存的那份，
//     並在頁首下面寫「目前連不上，這是今天 14:05 的內容」。
//   · 寫入（記帳、還款、投票…）完全不碰：失敗就是失敗，由各頁自己說。
//   · 登入通行證一小時就過期。過期時剛好沒網路，以前會等 26 秒然後被當成登出；現在登入資料還在就當作登入中。
//   · 登出時全部刪掉。
//
// 各頁用得到的：
//   sbNet.peek(查詢)      這個查詢上次存的答案 { data, at }，沒有就是 null（開頁先畫上次的數字用）
//   sbNet.unreachable(e)  這個錯誤是不是「連不上」（不是真的沒資料）
//   sbNet.screen()        整頁都沒東西可以看：顯示「目前連不上」和重試
//   window.sbRefresh      各頁設成「重讀這一頁」的函式；網路回來時自動呼叫，沒設就重新載入
// ============================================================
(function(){
  "use strict";
  const TOKEN_KEY = "sb-ofevarwtqzvzrvhbanmf-auth-token";
  const BOX = "sb-saved-v1", HOST = "https://saved.invalid/";
  const SLOW_MS = 8000, KEEP = 120;
  const TABLES = /^\/rest\/v1\/(members|groups|expenses|repayments|feedback|recurring_expenses|events|event_registrations|expense_comments|category_learning|trips|group_admins|member_claims|polls|poll_votes)$/;
  const CALLS = /^\/rest\/v1\/rpc\/(my_group_id|member_balances|group_polls|group_activity|wish_list|poll_detail|trip_memory|list_items)$/;

  // ---------- 這個要求能不能存、存在哪個名字底下 ----------
  // 條件裡有時間先後（> < ）的不存：每次問的時間都不一樣，存了也用不到，只會越積越多
  function savedKey(method, href, body, accept){
    let u;
    try { u = new URL(href); } catch(e){ return null; }
    const m = String(method || "GET").toUpperCase(), one = /pgrst\.object/.test(accept || "") ? " one" : "";
    if(m === "GET" && TABLES.test(u.pathname) && !/=(not\.)?(gt|gte|lt|lte|like|ilike)\./.test(decodeURIComponent(u.search))) return "GET " + u.pathname + u.search + one;
    if(m === "POST" && CALLS.test(u.pathname)) return "POST " + u.pathname + " " + (typeof body === "string" ? body : JSON.stringify(body || {})) + one;
    return null;
  }
  function keptSession(){
    try {
      const s = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
      return s && s.access_token && s.refresh_token && s.user && s.user.id ? s : null;
    } catch(e){ return null; }
  }
  const runOut = s => !s.expires_at || s.expires_at * 1000 - Date.now() < 90000;
  const uid = () => { const s = keptSession(); return s ? s.user.id : null; };
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---------- 存、拿、刪 ----------
  const box = () => ("caches" in window ? caches.open(BOX) : Promise.reject(new Error("no caches")));
  const nameOf = (u, key) => HOST + encodeURIComponent(u) + "?" + encodeURIComponent(key);
  // 餘額是照資料庫裡「目前的群組」算的，問的時候沒有寫是哪一組：群組換了，存著的就是別組的數字，要丟掉
  const GROUP_KEY = "POST /rest/v1/rpc/my_group_id", BAL_KEY = "POST /rest/v1/rpc/member_balances";
  const MOVES = /^\/rest\/v1\/rpc\/(switch_active_group|set_active_group|join_group|create_group|leave_group|delete_group)$/;
  async function forget(u, ...heads){
    const c = await box(), from = nameOf(u, "");
    for(const req of await c.keys()) if(heads.some(h => req.url.startsWith(from + encodeURIComponent(h)))) await c.delete(req);
  }
  let tidied = false;
  async function keep(u, key, res){
    if(!u) return;
    try {
      const text = await res.text();
      if(key.startsWith(GROUP_KEY)){ const was = await take(u, key); if(was && was.text !== text) await forget(u, BAL_KEY); }
      await (await box()).put(nameOf(u, key), new Response(text, { headers: { "content-type": "application/json", "x-at": String(Date.now()) } }));
      if(!tidied){ tidied = true; setTimeout(() => tidy(u).catch(() => {}), 6000); }
    } catch(e){}
  }
  async function take(u, key){
    if(!u) return null;
    try {
      const hit = await (await box()).match(nameOf(u, key));
      return hit ? { text: await hit.text(), at: Number(hit.headers.get("x-at")) || 0 } : null;
    } catch(e){ return null; }
  }
  // 別的帳號留下的、太多太舊的清掉
  async function tidy(u){
    const c = await box(), mine = [];
    for(const req of await c.keys()){
      if(!req.url.startsWith(HOST + encodeURIComponent(u) + "?")){ await c.delete(req); continue; }
      const r = await c.match(req);
      mine.push({ req, at: Number(r && r.headers.get("x-at")) || 0 });
    }
    mine.sort((a, b) => b.at - a.at);
    for(const x of mine.slice(KEEP)) await c.delete(x.req);
  }
  const clear = () => {
    try { Object.keys(localStorage).filter(k => k.startsWith("sb-form-draft:")).forEach(k => localStorage.removeItem(k)); } catch(e){}   // 記一筆填到一半的（add-form.js）
    return "caches" in window ? caches.delete(BOX).catch(() => {}) : Promise.resolve();
  };

  // ---------- 連得上嗎 ----------
  let failAt = 0;            // 最近一次連不上的時間；連上了就歸零
  let waiting = [];          // 等著知道「連不上」的（登入通行證過期時用）
  let oldest = 0;            // 畫面上用到的「上次的內容」裡最舊的那份
  let blank = false;         // 整頁沒東西可以看（screen）
  function lost(){ failAt = Date.now(); waiting.splice(0).forEach(f => f()); }
  function served(at){ oldest = oldest ? Math.min(oldest, at) : at; bar(); watch(); }

  const aborted = (e, init) => (e && e.name === "AbortError") || !!(init && init.signal && init.signal.aborted);
  const good = r => r.res && r.res.status < 500 && r.res.status !== 429;
  let healed = false;
  async function sbFetch(input, init){
    const href = typeof input === "string" ? input : (input && input.url) || String(input);
    const head = new Headers((init && init.headers) || undefined);
    const key = savedKey(init && init.method, href, init && init.body, head.get("accept"));
    const go = () => fetch(input, init).then(res => ({ res }), err => ({ err }));
    if(!key){
      const r = await go();
      if(r.err){
        if(/\/auth\/v1\/token/.test(href) && !aborted(r.err, init)) lost();
        throw r.err;
      }
      if(/\/auth\/v1\/token/.test(href) && r.res.status >= 500) lost();
      if(r.res.ok && MOVES.test(href.replace(/^https?:\/\/[^/]+/, ""))) await forget(uid(), GROUP_KEY, BAL_KEY).catch(() => {});
      return r.res;
    }
    const u = uid();
    const answer = saved => { served(saved.at); return new Response(saved.text, { status: 200, headers: { "content-type": "application/json", "x-sb-saved": String(saved.at) } }); };
    // 通行證過期、又剛好連不上：伺服器會說 401，不是「你沒有權限」
    const stale = r => r.res && r.res.status === 401 && failAt && keptSession() && runOut(keptSession());
    let first = go();
    let r = await Promise.race([first, wait(SLOW_MS)]);
    if(!r){
      const saved = await take(u, key);
      if(saved){
        // 慢慢等到的還是存起來，並重讀一次這一頁（只做一次，網路一直很慢才不會一直重讀）
        first.then(x => { if(good(x) && x.res.ok){ keep(u, key, x.res); if(!healed){ healed = true; recover(); } } });
        return answer(saved);
      }
      r = await first;
    }
    if(r.err && aborted(r.err, init)) throw r.err;
    if(!good(r) || stale(r)){
      // 剛剛才確定連不上的話不用每個要求都再試一次，不然一個接一個問的頁面要等很久
      if(navigator.onLine !== false && !stale(r) && Date.now() - failAt > 4000){ await wait(500); r = await go(); if(r.err && aborted(r.err, init)) throw r.err; }
      if(!good(r) || stale(r)){
        lost();
        const saved = await take(u, key);
        if(saved) return answer(saved);
        bar(); watch();
        // 已經試過兩次了：直接說失敗。用丟例外的話 supabase-js 還會自己再試 7 秒，畫面就一直空著
        if(r.err) return new Response(JSON.stringify({ message: String(r.err.message || "Failed to fetch"), code: "", details: "", hint: "" }), { status: 500, headers: { "content-type": "application/json" } });
        return r.res;
      }
    }
    failAt = 0;
    if(r.res.ok) keep(u, key, r.res.clone());
    return r.res;
  }

  // ---------- 登入狀態：通行證過期 + 連不上 ≠ 登出 ----------
  let health = null;
  function guard(sb, url, apikey){
    health = () => fetch(url + "/auth/v1/health", { headers: { apikey }, cache: "no-store" }).then(r => r.status < 500, () => false);
    const auth = sb.auth, realGet = auth.getSession.bind(auth), realOut = auth.signOut.bind(auth);
    auth.getSession = async () => {
      const kept = keptSession();
      if(!kept || !runOut(kept)) return realGet();
      const still = () => ({ data: { session: kept }, error: null });
      if(failAt && Date.now() - failAt < 30000) return still();
      const got = await Promise.race([realGet(), new Promise(r => waiting.push(() => r(still())))]);
      return got && got.data && got.data.session ? got : failAt && keptSession() ? still() : got;
    };
    auth.signOut = async (...a) => { await clear(); return realOut(...a); };
    return sb;
  }
  const lib = window.supabase;
  if(lib && lib.createClient){
    window.supabase = Object.assign({}, lib, { createClient: (url, key, opts) =>
      guard(lib.createClient(url, key, Object.assign({}, opts, { global: Object.assign({}, opts && opts.global, { fetch: sbFetch }) })), url, key) });
  }

  // ---------- 畫面：頁首下面的一行字 ----------
  const T = (k, v) => (typeof t === "function" ? t(k, v) : k);
  function whenText(at){
    const d = new Date(at), now = new Date(), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const hm = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"), ago = Math.round((day(now) - day(d)) / 86400000);
    return ago === 0 ? T("net.today", { time: hm }) : ago === 1 ? T("net.yesterday", { time: hm }) : T("net.onDay", { date: (d.getMonth() + 1) + "/" + d.getDate(), time: hm });
  }
  let el = null;
  function bar(){
    if(blank || document.documentElement.classList.contains("sb-embed")) return;
    if(!document.body) { document.addEventListener("DOMContentLoaded", bar, { once: true }); return; }
    if(!el){
      el = document.createElement("div");
      el.className = "sb-netbar";
      el.setAttribute("role", "status");
      el.innerHTML = '<span class="sb-netbar-t"></span><button type="button" class="sb-netbar-go"></button>';
      el.querySelector("button").addEventListener("click", () => recover(true));
    }
    if(!el.isConnected){
      const home = document.getElementById("home"), header = home ? home.querySelector(".g-top, header") : document.querySelector(".app-header");
      if(header) header.after(el); else document.body.prepend(el);
    }
    el.querySelector(".sb-netbar-t").textContent = oldest ? T("net.saved", { when: whenText(oldest) }) : T("net.down");
    const b = el.querySelector("button");
    b.textContent = T("net.retry"); b.disabled = false;
  }
  document.addEventListener("splitbill-lang-changed", () => { if(el && el.isConnected) bar(); });

  // 整頁都沒有東西可以看（這台裝置第一次開這頁就沒網路）
  function screen(){
    if(blank) return;
    blank = true;
    if(el) el.remove();
    if(typeof hidePwaSplash === "function") hidePwaSplash();
    const guardEl = document.getElementById("flashGuard"); if(guardEl) guardEl.remove();
    const s = document.createElement("div");
    s.className = "sb-netpage"; s.setAttribute("role", "alert");
    s.innerHTML = '<div class="sb-netpage-in"><span class="sb-netpage-pai" aria-hidden="true"></span><h2></h2><p></p><button type="button" class="btn"></button><a href="/group/index.html"></a></div>';
    if(typeof sbPieMascotSVG === "function" && !(window.sbPai && window.sbPai.mode && window.sbPai.mode() === "off")) s.querySelector(".sb-netpage-pai").innerHTML = sbPieMascotSVG(0, "cry", false);
    s.querySelector("h2").textContent = T("net.down");
    s.querySelector("p").textContent = T("net.blank");
    s.querySelector("button").textContent = T("net.retry");
    s.querySelector("button").addEventListener("click", () => location.reload());
    // 群組首頁自己有存一份，從那裡還看得到東西
    const back = s.querySelector("a");
    if(document.getElementById("home")) back.remove(); else back.textContent = T("net.home");
    document.body.appendChild(s);
    watch();
  }

  // ---------- 網路回來了：重讀 ----------
  let timer = 0, gap = 20000, busy = false;
  const typing = () => !!document.querySelector(".af-backdrop, dialog[open], .calc-modal.show, .calc-modal.open") || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
  function watch(){
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if(document.visibilityState === "visible" && health && await health()) return recover();
      gap = Math.min(gap * 2, 160000); watch();
    }, gap);
  }
  const showing = () => blank || !!(el && el.isConnected);
  async function recover(byHand){
    if(busy || (!showing() && !healed)) return;
    if(typing() && !byHand){ watch(); return; }
    busy = true; clearTimeout(timer); failAt = 0;
    const b = el && el.querySelector("button");
    if(b){ b.disabled = true; b.textContent = T("net.trying"); }
    try {
      if(!blank && typeof window.sbRefresh === "function"){
        oldest = 0;
        await window.sbRefresh();
        if(!oldest && !failAt){ if(el) el.remove(); gap = 20000; } else { bar(); watch(); }
        return;
      }
      // 沒有「重讀這一頁」的就重新載入；自動的最多五分鐘一次，免得伺服器一直出錯時一直重新載入
      const mark = "sb-net-reload:" + location.pathname, last = Number(sessionStorage.getItem(mark)) || 0;
      if(byHand || Date.now() - last > 300000){ sessionStorage.setItem(mark, String(Date.now())); location.reload(); }
      else watch();
    } catch(e){ bar(); watch(); }
    finally { busy = false; }
  }
  window.addEventListener("online", () => { if(showing()) setTimeout(recover, 800); });
  document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible" && showing() && health) health().then(ok => { if(ok) recover(); }); });

  // ---------- 給各頁用的 ----------
  // 開頁先畫上次的：不經過網路，直接看這台裝置存的
  async function peek(query){
    if(query && typeof query.saved === "function") return query.saved(peek);   // 分好幾頁問的（sbAll）
    const key = savedKey(query.method, String(query.url), query.body, new Headers(query.headers || undefined).get("accept"));
    const saved = key ? await take(uid(), key) : null;
    if(!saved) return null;
    try { return { data: JSON.parse(saved.text), at: saved.at }; } catch(e){ return null; }
  }
  const unreachable = e => !!e && (e.sbUnreachable === true || /Failed to fetch|Load failed|NetworkError|network ?error|fetch failed|timed? ?out|ERR_(INTERNET|NETWORK|CONNECTION)|^(502|503|504|520|521|522|523|524)\b/i.test(String(e.message || e)) || Number(e.status || e.statusCode) >= 500);
  // 登入資料還在的那個人（不管通行證過期了沒）：開頁先畫上次的內容時用，不用等換新通行證那一趟
  const keptUser = () => { const s = keptSession(); return s ? s.user : null; };
  window.sbNet = { peek, keptUser, unreachable, screen, clear, recover: () => recover(true), isSaved: () => oldest > 0, lost: () => failAt > 0, _key: savedKey };
})();
