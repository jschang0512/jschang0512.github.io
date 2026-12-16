/* ============================================================
   cloud.js — the cloud copy of a trip (Supabase), loaded after data.js
   and before the engine. It loads trip.js itself:
     <script src="../engine/cloud.js" data-trip="fukuoka"></script>
   · a saved copy on this device shows at once, a newer one is offered with a bar
   · no saved copy: waits up to 2.5 s for the cloud, otherwise data.js shows
   · an empty cloud copy ({}) means "not edited yet": data.js shows
   · everything from the cloud is cleaned first (only a few harmless tags stay),
     because the engine writes these strings into the page as HTML
   · signed-in visitors (the Splitbill sign-in) get an edit button on each day;
     the editor itself (edit.js) loads only when it is pressed
   No data-trip (a new trip from _template): just loads the engine.
   data-trip-param="t" (trip/shared/): the slug comes from ?t=, and there is no data.js
   content to fall back on, so the page waits for the cloud (or says it can't).
   Besides the days, the cloud copy may carry FLIGHTS, CONTACTS, LODGING, PACKING,
   WEATHER_CITIES and TRIP (title, dests, dateRange, departISO); each replaces data.js's.
   Contacts (phone numbers) are members-only: the database returns them only with a
   member's sign-in, so the request carries the Splitbill session when there is one, and a
   copy saved on this device drops them when nobody is signed in. Open pages ask for the
   version once a minute (and on coming back to the tab) and offer the newer copy.
   ============================================================ */
(function(){
  const me = document.currentScript;
  // trips made on the group home share one page and name themselves in the address: shared/schedule.html?t=<slug>
  const param = me && me.dataset.tripParam;
  const shared = !!param;
  const slug = shared ? ((new URLSearchParams(location.search).get(param) || "").match(/^[a-z0-9][a-z0-9-]{1,39}$/) || [""])[0] : (me && me.dataset.trip);
  if(shared && slug){ TRIP.key = "trip-" + slug; TRIP.eyebrow = "trip"; }
  const base = me ? me.src.replace(/cloud\.js(\?.*)?$/, "") : "../engine/";
  const SB_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
  const SB_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const CACHE = "trip-cloud-" + slug;
  const TOKEN_KEY = "sb-ofevarwtqzvzrvhbanmf-auth-token";
  const cloud = window.TRIP_CLOUD = { slug, shared, url: SB_URL, key: SB_KEY, base, version: null, latest: null, cacheKey: CACHE, source: "file", clean: cleanData, cleanHtml: (v)=> cleanHtml(v), saveCache, contactsLocked: false };

  let started = false;
  function start(){
    if(started) return;
    started = true;
    const s = document.createElement("script");
    s.src = base + "trip.js";
    s.async = false;
    s.onload = afterEngine;
    document.body.appendChild(s);
  }
  function fail(msg){
    const m = document.getElementById("main");
    if(m) m.innerHTML = '<p class="cloud-missing"></p>';
    if(m) m.firstChild.textContent = msg;
  }
  if(shared && !slug){ fail("網址裡沒有行程代號。請從群組首頁打開行程。"); return; }
  if(!slug){ start(); return; }

  /* ---------- cleaning ---------- */
  const KEEP = { B: "b", STRONG: "strong", I: "i", EM: "em", U: "u", S: "s", SMALL: "small", BR: "br", A: "a" };
  const DROP = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, TEMPLATE: 1, NOSCRIPT: 1, SVG: 1, MATH: 1 };
  const esc = (s)=> String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const safeUrl = (u)=> /^(https?:\/\/|mailto:|tel:)/i.test(String(u).trim()) ? String(u).trim() : "";
  function cleanHtml(str){
    const s = String(str);
    if(!/[<>&"]/.test(s)) return s;
    const doc = new DOMParser().parseFromString("<body>" + s, "text/html");
    const walk = (node)=> Array.from(node.childNodes).map((n)=>{
      if(n.nodeType === 3) return esc(n.nodeValue);
      if(n.nodeType !== 1 || DROP[n.tagName]) return "";
      const inner = walk(n), tag = KEEP[n.tagName];
      if(!tag) return inner;
      if(tag === "br") return "<br>";
      if(tag === "a"){
        const href = safeUrl(n.getAttribute("href") || "");
        const cls = /\bpack-link\b/.test(n.getAttribute("class") || "") ? ' class="pack-link"' : "";
        return href ? `<a href="${esc(href)}"${cls} target="_blank" rel="noopener">${inner}</a>` : inner;
      }
      return `<${tag}>${inner}</${tag}>`;
    }).join("");
    return walk(doc.body);
  }
  const str = (v)=> typeof v === "string" ? cleanHtml(v.slice(0, 4000)) : (typeof v === "number" ? String(v) : "");
  // plain text (no tags at all), escaped: for names, numbers, addresses — some go into attributes
  const plainOf = (v)=>{ const t = String(v).slice(0, 600); return /[<&]/.test(t) ? new DOMParser().parseFromString("<body>" + t, "text/html").body.textContent : t; };
  const txt = (v)=> typeof v === "string" || typeof v === "number" ? esc(plainOf(v)) : "";
  const arr = (v, max)=> Array.isArray(v) ? v.slice(0, max) : [];
  const num = (v)=> typeof v === "number" && isFinite(v) ? v : (typeof v === "string" && /^\d+(\.\d+)?$/.test(v) ? Number(v) : 0);
  const geo = (lat, lng)=> typeof lat === "number" && typeof lng === "number" && isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const ITEM = {
    activity: ["tag", "text", "time", "map"],
    transit: ["mode", "from", "ft", "to", "tt", "line", "price", "transfer"],
    section: ["label"],
    note: ["text"]
  };
  function cleanItem(it){
    if(!it || typeof it !== "object" || !ITEM[it.type]) return null;
    const out = { type: it.type };
    ITEM[it.type].forEach((k)=>{ out[k] = str(it[k]); });
    // the map name is a lookup key (and goes into URLs encoded): keep it as typed, minus tags
    if(it.type === "activity") out.map = typeof it.map === "string" ? it.map.replace(/[<>"]/g, "").slice(0, 300) : "";
    if(it.type === "transit"){ out.from = String(it.from || "").replace(/[<>"]/g, "").slice(0, 300); out.to = String(it.to || "").replace(/[<>"]/g, "").slice(0, 300); }
    return out;
  }
  function cleanData(d){
    const out = { days: [], INFO: {}, COORDS: {} };
    (Array.isArray(d.days) ? d.days : []).slice(0, 60).forEach((day)=>{
      if(!day || typeof day !== "object") return;
      out.days.push({
        date: str(day.date), theme: str(day.theme), route: str(day.route), hotel: str(day.hotel),
        items: (Array.isArray(day.items) ? day.items : []).slice(0, 200).map(cleanItem).filter(Boolean)
      });
    });
    const own = (o)=> o && typeof o === "object" && !Array.isArray(o) ? Object.keys(o).filter((k)=> k !== "__proto__" && k !== "constructor" && k !== "prototype") : [];
    own(d.INFO).forEach((k)=>{
      const v = d.INFO[k];
      if(!v || typeof v !== "object") return;
      const o = { intro: str(v.intro), tip: str(v.tip) };
      if(v.souvenir) o.souvenir = str(v.souvenir);
      if(v.coupon) o.coupon = str(v.coupon);
      if(Array.isArray(v.links)) o.links = v.links.map((l)=> l && safeUrl(l.url) ? { label: str(l.label), url: esc(safeUrl(l.url)) } : null).filter(Boolean);
      out.INFO[k] = o;
    });
    own(d.COORDS).forEach((k)=>{
      const c = d.COORDS[k];
      if(Array.isArray(c) && c.length === 2 && c.every((n)=> typeof n === "number" && isFinite(n)) && Math.abs(c[0]) <= 90 && Math.abs(c[1]) <= 180) out.COORDS[k] = [c[0], c[1]];
    });
    // the other pages: only when the cloud copy has them (otherwise data.js stays)
    if(Array.isArray(d.FLIGHTS)) out.FLIGHTS = arr(d.FLIGHTS, 40).filter((x)=> x && typeof x === "object").map((x)=>{
      const o = { date: txt(x.date), note: txt(x.note), entries: arr(x.entries, 30).filter((e)=> e && typeof e === "object").map((e)=>({
        flight: txt(e.flight), airline: txt(e.airline), aircraft: txt(e.aircraft), from: txt(e.from), to: txt(e.to),
        dep: txt(e.dep), depTz: txt(e.depTz), arr: txt(e.arr), arrTz: txt(e.arrTz), pax: num(e.pax), link: esc(safeUrl(e.link || "")) })) };
      if(x.pending) o.pending = txt(x.pending);
      return o;
    });
    if(Array.isArray(d.CONTACTS)) out.CONTACTS = arr(d.CONTACTS, 60).filter((x)=> x && typeof x === "object")
      .map((x)=>({ name: txt(x.name), phone: txt(x.phone), fb: esc(safeUrl(x.fb || "")) }));
    if(Array.isArray(d.LODGING)) out.LODGING = arr(d.LODGING, 40).filter((x)=> x && typeof x === "object").map((x)=>{
      const o = { city: txt(x.city), name: txt(x.name), addr: txt(x.addr) };
      ["addrJa", "checkin", "checkout", "tel"].forEach((k)=>{ if(x[k]) o[k] = txt(x[k]); });
      return o;
    });
    if(Array.isArray(d.PACKING)) out.PACKING = arr(d.PACKING, 40).filter((x)=> x && typeof x === "object")
      .map((x)=>({ cat: str(x.cat), items: arr(x.items, 120).filter((i)=> typeof i === "string" && i.trim()).map(str) }));
    if(Array.isArray(d.WEATHER_CITIES)) out.WEATHER_CITIES = arr(d.WEATHER_CITIES, 12).filter((c)=> c && geo(c.lat, c.lng))
      .map((c, i)=>({ key: /^[a-z0-9-]{1,30}$/.test(c.key || "") ? c.key : "c" + i, name: txt(c.name), lat: c.lat, lng: c.lng }));
    if(d.TRIP && typeof d.TRIP === "object"){
      const t = d.TRIP, o = {};
      if(typeof t.title === "string" && t.title.trim()) o.title = plainOf(t.title).slice(0, 120);   // set with textContent only
      if(Array.isArray(t.dests)) o.dests = arr(t.dests, 20).filter((x)=> typeof x === "string").map(txt);
      if(typeof t.dateRange === "string") o.dateRange = txt(t.dateRange);
      if(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?([+-]\d\d:\d\d|Z)$/.test(t.departISO || "")) o.departISO = t.departISO;
      out.TRIP = o;
    }
    return out;
  }
  const hasDays = (rec)=> rec && rec.data && Array.isArray(rec.data.days) && rec.data.days.length > 0;
  function replaceObj(target, src){
    Object.keys(target).forEach((k)=>{ delete target[k]; });
    Object.assign(target, src);
  }
  // contacts come with the record only for members; they apply even when the days are still data.js's
  function applyPrivate(rec){
    cloud.contactsLocked = !!(rec && rec.contacts_locked);
    const c = rec && rec.data && Array.isArray(rec.data.CONTACTS) ? cleanData({ CONTACTS: rec.data.CONTACTS }).CONTACTS : null;
    if(c && typeof CONTACTS !== "undefined") CONTACTS.splice(0, CONTACTS.length, ...c);
  }
  function apply(rec){
    applyPrivate(rec);
    if(!hasDays(rec)) return false;
    const d = cleanData(rec.data);
    if(!d.days.length) return false;
    days.splice(0, days.length, ...d.days);
    replaceObj(INFO, d.INFO);
    replaceObj(COORDS, d.COORDS);
    const put = (target, v)=>{ if(v && target) target.splice(0, target.length, ...v); };
    put(typeof FLIGHTS !== "undefined" && FLIGHTS, d.FLIGHTS);
    put(typeof CONTACTS !== "undefined" && CONTACTS, d.CONTACTS);
    put(typeof LODGING !== "undefined" && LODGING, d.LODGING);
    put(typeof PACKING !== "undefined" && PACKING, d.PACKING);
    put(typeof WEATHER_CITIES !== "undefined" && WEATHER_CITIES, d.WEATHER_CITIES);
    if(d.TRIP){
      ["dests", "dateRange", "departISO"].forEach((k)=>{ if(d.TRIP[k] !== undefined) TRIP[k] = d.TRIP[k]; });
      if(d.TRIP.title) cloud.title = d.TRIP.title;
    }
    if(!cloud.title && shared && rec.title) cloud.title = String(rec.title);
    if(cloud.title){
      const h = document.querySelector("h1.title");
      if(h) h.textContent = cloud.title;
      document.title = cloud.title + (TRIP.dests && TRIP.dests.length ? "｜" + plainOf(TRIP.dests.join("・")) : "");
    }
    cloud.version = rec.version; cloud.updatedAt = rec.updated_at; cloud.source = "cloud";
    return true;
  }
  function saveCache(rec){
    try{
      // an empty copy is kept too, so the next visit doesn't wait for the network
      const data = hasDays(rec) ? rec.data : (rec.data && Array.isArray(rec.data.CONTACTS) ? { CONTACTS: rec.data.CONTACTS } : {});
      localStorage.setItem(CACHE, JSON.stringify({ version: rec.version, updated_at: rec.updated_at, data, contacts_locked: !!rec.contacts_locked }));
    }catch(e){}
  }

  /* ---------- loading ---------- */
  // the Splitbill session on this device, if it hasn't run out (supabase-js renews it on Splitbill pages and in the editor)
  function token(){
    try{
      const t = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
      if(t && t.access_token && (t.expires_at || 0) * 1000 > Date.now() + 30000) return t.access_token;
    }catch(e){}
    return null;
  }
  /* 登入超過一小時就過期，這一頁平常沒有載 supabase-js，要自己換新的；不換的話「大家一起帶」和聯絡方式會不見。
     最多等 4 秒：換不到（沒網路、真的登出了）就當訪客看 */
  let renewing = null;
  function renew(){
    const tk = token();
    if(tk || !signedIn()) return Promise.resolve(tk);
    if(!renewing){
      const job = (async ()=>{
        if(!window.supabase) await new Promise((ok, no)=>{ const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
        const sbc = cloud.sb || (cloud.sb = window.supabase.createClient(SB_URL, SB_KEY));
        const { data: { session } } = await sbc.auth.getSession();
        return session && session.access_token || null;
      })().catch(()=> null);
      renewing = Promise.race([job, new Promise((r)=> setTimeout(r, 4000, null))]);
      job.finally(()=>{ renewing = null; });
    }
    return renewing;
  }
  window.TRIP_RENEW = renew;
  async function rpc(name, args, tk){
    const headers = { apikey: SB_KEY, "Content-Type": "application/json" };
    if(tk) headers.Authorization = "Bearer " + tk;
    const res = await fetch(SB_URL + "/rest/v1/rpc/" + name, { method: "POST", headers, body: JSON.stringify(args) });
    if(res.status === 401 && tk) return rpc(name, args, null);   // a session the server no longer takes: ask as a visitor
    if(!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }
  async function fetchTrip(tk){
    const rows = await rpc("get_trip", { p_slug: slug }, tk === undefined ? await renew() : tk);
    return rows && rows[0] || null;
  }
  cloud.fetchTrip = fetchTrip;

  let cached = null;
  try{ cached = JSON.parse(localStorage.getItem(CACHE) || "null"); }catch(e){}
  // signed out on this device: a saved copy keeps no phone numbers
  if(cached && cached.data && cached.data.CONTACTS && !signedIn()){
    if(cached.data.CONTACTS.length) cached.contacts_locked = true;
    delete cached.data.CONTACTS;
    try{ localStorage.setItem(CACHE, JSON.stringify(cached)); }catch(e){}
  }
  const contactsOf = (rec)=> JSON.stringify((rec && rec.data && rec.data.CONTACTS) || null) + !!(rec && rec.contacts_locked);
  if(cached && typeof cached.version === "number" && (!shared || hasDays(cached))){
    apply(cached);
    cloud.latest = cached.version;
    start();
    fetchTrip().then((rec)=>{
      if(!rec) return;
      cloud.latest = rec.version;
      const people = contactsOf(rec) !== contactsOf(cached);
      if(rec.version !== cached.version || people){ saveCache(rec); if(hasDays(rec) || hasDays(cached) || people) liveRefresh(rec.updated_by_name); }
    }).catch(()=>{});
  } else if(shared){
    const wait = setTimeout(()=> fail("讀不到這個行程，請檢查網路後重新整理。"), 15000);
    fetchTrip().then((rec)=>{
      clearTimeout(wait);
      if(!rec || !apply(rec)){ fail(rec ? "這個行程還沒有內容。" : "找不到這個行程，可能已經被刪除。"); return; }
      cloud.latest = rec.version;
      saveCache(rec);
      start();
    }).catch(()=>{ clearTimeout(wait); fail("讀不到這個行程，請檢查網路後重新整理。"); });
  } else {
    const wait = setTimeout(start, 2500);
    fetchTrip().then((rec)=>{
      if(!rec) return;
      cloud.latest = rec.version;
      saveCache(rec);
      if(!started) apply(rec); else if(hasDays(rec) || (rec.data && rec.data.CONTACTS)) offerUpdate();
    }).catch(()=>{}).finally(()=>{ clearTimeout(wait); start(); });
  }

  // 有人改了行程：登入的人用 Supabase Realtime 馬上知道；沒登入的每 20 秒問一次版本（分頁切回來時也問）。
  // 知道有新版就自動換成新的內容（留在同一天、同一個捲動位置），不用自己按「更新」。
  let lastAsk = 0, live = false;
  async function askVersion(){
    if(document.visibilityState !== "visible" || Date.now() - lastAsk < (live ? 120000 : 15000) || cloud.latest == null) return;
    lastAsk = Date.now();
    try{
      const v = await rpc("trip_version", { p_slug: slug }, null);
      if(typeof v === "number" && v > cloud.latest){ cloud.latest = v; liveRefresh(); }
    }catch(e){}
  }
  setInterval(askVersion, 20000);
  document.addEventListener("visibilitychange", ()=>{ askVersion(); if(pendingRefresh) liveRefresh(pendingRefresh.who); });

  async function listenLive(){
    if(!slug || !signedIn()) return;
    try{
      if(!window.supabase) await new Promise((ok, no)=>{ const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
      const sbc = cloud.sb || (cloud.sb = window.supabase.createClient(SB_URL, SB_KEY));
      const { data: { session } } = await sbc.auth.getSession();
      if(!session) return;
      sbc.channel("trip-view-" + slug)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trips", filter: "slug=eq." + slug }, (p)=>{
          const n = p.new || {};
          if(typeof n.version === "number" && cloud.latest != null && n.version > cloud.latest){ cloud.latest = n.version; liveRefresh(n.updated_by_name); }
        })
        .subscribe((st)=>{ live = st === "SUBSCRIBED"; });
    }catch(e){}
  }

  // 換成新的內容：先把新版存起來，記住現在在哪裡，重新載入後回到同一個位置並說一聲
  let pendingRefresh = null;
  const LIVE_KEY = "trip-live-updated";
  async function liveRefresh(who){
    if(document.querySelector("dialog.te[open]")) return;   // 編輯中：編輯器自己會換成最新的
    // 正在看的東西（地圖大圖、司機卡、更多選單）或分頁在背景：等一下再換，不要打斷
    if(document.visibilityState !== "visible" || document.querySelector("dialog[open]:not(.te), #moreSheet.open")){
      pendingRefresh = { who }; setTimeout(()=>{ if(pendingRefresh) liveRefresh(pendingRefresh.who); }, 4000); return;
    }
    pendingRefresh = null;
    try{
      const rec = await fetchTrip();
      if(!rec) return;
      saveCache(rec);
      const name = who || rec.updated_by_name || "";
      // 能原地重畫就不重新載入（只換有變的那幾天，畫面不閃）；天數、日期、其他頁有變才整頁重來
      if(started && typeof window.TRIP_REFRESH === "function" && hasDays(rec) && apply(rec) && window.TRIP_REFRESH()){
        cloud.latest = Math.max(cloud.latest || 0, rec.version);
        showLiveNote(name);
        return;
      }
      sessionStorage.setItem(LIVE_KEY, JSON.stringify({ y: window.scrollY, who: name }));
      location.reload();
    }catch(e){ offerUpdate(); }
  }
  function liveNote(){
    let v = null;
    try{ v = JSON.parse(sessionStorage.getItem(LIVE_KEY) || "null"); sessionStorage.removeItem(LIVE_KEY); }catch(e){}
    if(!v) return;
    requestAnimationFrame(()=> window.scrollTo(0, v.y || 0));
    showLiveNote(v.who);
  }
  function showLiveNote(who){
    document.querySelectorAll(".cloud-update.is-note").forEach((b)=> b.remove());
    const bar = document.createElement("div");
    bar.className = "cloud-update is-note";
    bar.setAttribute("role", "status");
    bar.textContent = (who ? who + " " : "有人") + "剛更新了行程，已換成最新的內容";
    document.body.appendChild(bar);
    setTimeout(()=> bar.remove(), 4500);
  }

  function offerUpdate(){
    if(document.querySelector("dialog.te[open]")) return;   // the editor loads others' saves itself
    const show = ()=>{
      if(document.getElementById("cloudUpdate")) return;
      const bar = document.createElement("div");
      bar.id = "cloudUpdate";
      bar.className = "cloud-update";
      bar.setAttribute("role", "status");
      bar.innerHTML = `<span>行程有新的修改</span><button type="button">更新</button>`;
      bar.querySelector("button").onclick = ()=> location.reload();
      document.body.appendChild(bar);
    };
    if(document.getElementById("main")) show(); else setTimeout(show, 500);
  }

  /* ---------- edit buttons ---------- */
  function signedIn(){
    try{
      for(let i = 0; i < localStorage.length; i++){ if(/^sb-ofevarwtqzvzrvhbanmf-auth-token$/.test(localStorage.key(i) || "")) return true; }
    }catch(e){}
    return false;
  }
  const PENCIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  /* 「大家一起帶」：群組成員共用的清單（誰帶什麼、認領），放在行李清單頁最下面。
     元件在 /group/lists.js，資料在群組的資料庫，不是群組成員就不顯示。
     頁面被重畫（別人改了行程）時，把同一份搬回去，不重讀 */
  function groupList(){
    if(shared && !slug) return;
    const holder = document.createElement("div");
    holder.className = "trip-glist";
    const place = ()=>{ const pg = document.getElementById("page-packing"); if(pg && holder.parentNode !== pg) pg.append(holder); };
    const go = ()=>{
      if(!window.GList) return;
      place();
      window.GList.mount(holder, { kind: "trip", target: slug, title: "大家一起帶", hint: "共用的東西（帳篷、延長線、藥）誰帶，認領了大家都看得到" });
      const main = document.getElementById("main");
      if(main && "MutationObserver" in window) new MutationObserver(()=>{ if(!holder.isConnected) place(); }).observe(main, { childList: true, subtree: true });
    };
    if(window.GList){ go(); return; }
    const sc = document.createElement("script");
    sc.src = "/group/lists.js";
    sc.async = true;
    sc.onload = go;
    document.head.appendChild(sc);
  }
  function afterEngine(){
    const unlock = document.getElementById("contactsUnlock");
    if(unlock) unlock.addEventListener("click", ()=> unlockContacts(unlock));
    liveNote();
    if(!slug || !signedIn()) return;
    if("requestIdleCallback" in window) requestIdleCallback(listenLive, { timeout: 5000 }); else setTimeout(listenLive, 2000);
    groupList();
    document.querySelectorAll('.day-page[id^="day-"] .day-head').forEach((head)=>{
      const idx = Number(head.parentElement.id.slice(4));
      head.classList.add("has-edit");
      head.insertAdjacentHTML("beforeend", `<button type="button" class="day-edit" data-edit-day="${idx}" aria-label="編輯 DAY ${String(idx + 1).padStart(2, "0")}">${PENCIL}編輯</button>`);
    });
    const PAGE_NAMES = { flights: "航班", contacts: "住宿與聯絡", packing: "行李清單" };
    Object.keys(PAGE_NAMES).forEach((p)=>{
      const head = document.querySelector("#page-" + p + " .day-head");
      if(!head) return;
      head.classList.add("has-edit");
      head.insertAdjacentHTML("beforeend", `<button type="button" class="day-edit" data-edit-page="${p}" aria-label="編輯${PAGE_NAMES[p]}">${PENCIL}編輯</button>`);
    });
    document.getElementById("main").addEventListener("click", (e)=>{
      const b = e.target.closest("[data-edit-day], [data-edit-page]");
      if(!b) return;
      e.stopPropagation();
      openEditor(b.dataset.editPage || Number(b.dataset.editDay), b);
    }, true);
    const again = sessionStorage.getItem("trip-edit-reopen");
    if(again){ sessionStorage.removeItem("trip-edit-reopen"); openEditor(/^\d+$/.test(again) ? Number(again) : again); }
  }
  // "登入後查看": renew the session (or go sign in), then read the trip again as a member
  async function unlockContacts(btn){
    btn.disabled = true;
    const goSignIn = ()=>{
      try{ localStorage.setItem("splitbill-post-login-redirect", "../trip/" + location.pathname.split("/trip/")[1] + location.search + "#contacts"); }catch(e){}
      location.href = "/group/index.html";
    };
    if(!signedIn()){ goSignIn(); return; }
    try{
      if(!window.supabase) await new Promise((ok, no)=>{ const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
      const { data: { session } } = await window.supabase.createClient(SB_URL, SB_KEY).auth.getSession();
      if(!session){ goSignIn(); return; }
      const rec = await fetchTrip(session.access_token);
      if(rec && rec.data && Array.isArray(rec.data.CONTACTS)){ saveCache(rec); location.hash = "#contacts"; location.reload(); return; }
      if(typeof showToast === "function") showToast("你不在這個行程的群組裡，看不到團員的聯絡方式");
    }catch(e){ if(typeof showToast === "function") showToast("讀不到聯絡方式，請檢查網路後再試"); }
    btn.disabled = false;
  }

  let loading = null;
  function openEditor(idx, btn){   // idx: a day number, or a page name (flights, contacts, packing, settings)
    if(window.TripEditor){ window.TripEditor.open(idx); return; }
    if(btn) btn.classList.add("busy");
    loading = loading || new Promise((resolve, reject)=>{
      const css = document.createElement("link");
      css.rel = "stylesheet"; css.href = base + "edit.css";
      document.head.appendChild(css);
      const s = document.createElement("script");
      s.src = base + "edit.js"; s.onload = resolve; s.onerror = reject;
      document.body.appendChild(s);
    });
    loading.then(()=> window.TripEditor.open(idx))
      .catch(()=>{ loading = null; if(typeof showToast === "function") showToast("編輯工具載入失敗，請檢查網路"); })
      .finally(()=>{ if(btn) btn.classList.remove("busy"); });
  }
})();
