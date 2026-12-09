// ============================================================
// 派派常駐（2026-11）：標題旁永遠有派派，沒事時打瞌睡、眨眼；
// 有話要說時從她旁邊冒出一個小泡泡（幾秒後自己收起來）。
//
// · sbPai.say(text, opts)     冒泡泡。opts：{ mood, level, action:{label, fn}, auto }
//                             auto＝不是使用者自己點的，這種一天最多 3 次，打字中、有提示訊息時不冒
// · sbPai.moments(ctx)        首頁載入完呼叫：挑今天最值得講的一件事（有人還你錢、活動、固定支出、
//                             月初、節日、很久沒記帳、打招呼），一次開頁最多講一件
// · sbPai.recordLine(info)    記帳成功畫面的那一句（大筆支出嚇一跳、這個月第幾筆）
// · sbPai.tap(btn, onClick)   標題旁的派派被點：第 1 下照原本的事做，連點會不耐煩，點 7 下會裂開
// · 往下拖派派會彈回去；網路斷了會哭、回來會開心；首頁載入超過 2 秒會出來轉圈
//
// 派派提醒設成「關閉」時這裡全部不做；「溫和」時不會不耐煩、不會裂開。
// 用到的東西都在 shared-ui.js（sbNagMode、sbNagSetLogo、sbPieMascotSVG、sbNagMoney…），要在它後面載入。
// ============================================================
(function(){
  const store = {
    get(k, d){ try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch(e){ return d; } },
    set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
  };
  const today = () => sbIsoDay(new Date());
  const dayNum = iso => Math.round(Date.parse(iso + "T00:00:00Z") / 86400000);
  const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return sbIsoDay(d); };
  const mode = () => (typeof sbNagMode === "function" ? sbNagMode() : "normal");
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const has = k => t(k) !== k;
  // 同一組台詞（key1、key2…）每天換一句
  function pick(prefix, vars){
    const keys = [];
    for(let i = 1; i <= 9; i++) if(has(prefix + i)) keys.push(prefix + i);
    if(!keys.length) return has(prefix) ? t(prefix, vars) : "";
    return t(keys[(Math.round(Date.now() / 86400000) + prefix.length) % keys.length], vars);
  }

  // ---------- 沒事時的派派：半夜睡覺，其他時間微笑（CSS 讓她偶爾眨眼） ----------
  function idleMood(){
    const h = new Date().getHours();
    if(!navigator.onLine) return "cry";
    return h >= 1 && h < 6 ? "sleep" : "smile";
  }
  function idleLogo(){
    if(mode() === "off" || typeof sbNagSetLogo !== "function") return;
    sbNagSetLogo(0, idleMood(), () => poke(), true);
  }

  // ---------- 泡泡 ----------
  let bubbleEl = null, bubbleTimer = null;
  function headerPie(){ return document.querySelector(".app-header .title-row .sb-title-pie"); }
  function blocked(){
    const a = document.activeElement;
    if(a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return true;
    const toasts = document.getElementById("sbToastContainer");
    if(toasts && toasts.children.length) return true;
    if(document.querySelector(".sb-record-overlay, .modal-overlay:not(.hidden), .calc-modal.show, dialog[open]")) return true;
    return false;
  }
  function autoLeft(){
    const c = store.get("sb-pai-auto", null);
    return !c || c.day !== today() ? 3 : 3 - c.n;
  }
  function countAuto(){
    const c = store.get("sb-pai-auto", null);
    store.set("sb-pai-auto", { day: today(), n: (c && c.day === today() ? c.n : 0) + 1 });
  }
  function hide(){
    clearTimeout(bubbleTimer);
    if(!bubbleEl) return;
    const el = bubbleEl; bubbleEl = null;
    el.classList.add("is-out");
    setTimeout(() => el.remove(), 200);
  }
  // 自動冒的泡泡：被擋住（打字中、有提示）就等一下再試，最多試 3 次
  function say(text, opts = {}, tries = 0){
    if(opts.auto && opts.onShown && tries === 0){ const cb = opts.onShown; opts = Object.assign({}, opts, { onShown: null, _cb: cb }); }
    if(!text || mode() === "off") return false;
    const btn = headerPie();
    if(!btn){ idleLogo(); if(!headerPie()) return false; return say(text, opts, tries); }
    if(opts.auto){
      if(autoLeft() <= 0) return false;
      const r = btn.getBoundingClientRect();
      if(blocked() || document.hidden || r.bottom < 0 || r.top > innerHeight){
        // 被擋住就每 3 秒再試，最多等 30 秒（例如更新公告還開著）
        if(tries < 10) setTimeout(() => say(text, opts, tries + 1), 3000);
        return false;
      }
      countAuto();
      if(opts._cb) opts._cb();
    }
    hide();
    if(opts.mood) setMood(opts.mood, opts.level, opts.hold);
    const el = document.createElement("div");
    el.className = "sb-pai-bubble";
    el.setAttribute("role", "status");
    const p = document.createElement("p");
    p.textContent = text;
    el.appendChild(p);
    if(opts.action){
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sb-pai-bubble-act";
      b.textContent = opts.action.label;
      b.addEventListener("click", ev => { ev.stopPropagation(); hide(); opts.action.fn(); });
      el.appendChild(b);
    }
    el.addEventListener("click", hide);
    document.body.appendChild(el);
    place(el, btn);
    bubbleEl = el;
    bubbleTimer = setTimeout(hide, opts.action ? 8000 : Math.min(7000, 3200 + text.length * 70));
    return true;
  }
  // 泡泡放在派派正下方，箭頭對著她；靠邊時往內縮，不超出螢幕
  function place(el, btn){
    const r = btn.getBoundingClientRect();
    const w = el.offsetWidth, gutter = 12;
    const cx = r.left + r.width / 2;
    const left = Math.max(gutter, Math.min(innerWidth - w - gutter, cx - w / 2));
    el.style.left = (left + scrollX) + "px";
    el.style.top = (r.bottom + scrollY + 8) + "px";
    el.style.setProperty("--arrow", Math.round(cx - left) + "px");
  }
  addEventListener("resize", hide);
  // 點到別的地方（例如打開通知、選單）就把泡泡收起來，不要蓋在彈窗上面
  document.addEventListener("pointerdown", e => { if(bubbleEl && !bubbleEl.contains(e.target) && !e.target.closest(".sb-title-pie")) hide(); }, true);

  // 暫時換表情（泡泡收起來後換回原本的）
  let moodTimer = null;
  function setMood(mood, level, hold){
    const btn = headerPie();
    if(!btn) return;
    if(btn.dataset.baseMood == null){
      btn.dataset.baseMood = btn.dataset.mood || "smile";
      btn.dataset.baseLevel = btn.dataset.level || "0";
    }
    btn.innerHTML = sbPieMascotSVG(level || 0, mood, false, { weather: true });
    clearTimeout(moodTimer);
    moodTimer = setTimeout(() => restoreMood(btn), hold || 4500);
  }
  function restoreMood(btn){
    if(!btn || btn.dataset.baseMood == null) return;
    btn.innerHTML = sbPieMascotSVG(Number(btn.dataset.baseLevel) || 0, btn.dataset.baseMood, true, { weather: true });
    delete btn.dataset.baseMood; delete btn.dataset.baseLevel;
  }

  // ---------- 點她 ----------
  function hourKey(){
    const h = new Date().getHours();
    return h >= 5 && h < 11 ? "morning" : h >= 11 && h < 14 ? "noon" : h >= 14 && h < 18 ? "afternoon" : h >= 18 && h < 23 ? "evening" : "late";
  }
  // 沒事時點她：講一句跟現在有關的話（不算在一天 3 次裡）
  function poke(){
    const s = window.__sbPaiStats || {};
    const pool = [pick("pai.hi." + hourKey())];
    if(s.monthCount) pool.push(t("pai.poke.month", { n: s.monthCount }));
    if(s.streak >= 3) pool.push(t("nag.streakTitle", { n: s.streak }));
    if(!navigator.onLine) pool.push(t("pai.offline"));
    for(let i = 1; i <= 6; i++) if(has("pai.poke" + i)) pool.push(t("pai.poke" + i));
    const n = store.get("sb-pai-poke", 0);
    store.set("sb-pai-poke", n + 1);
    say(pool[n % pool.length], { mood: n % 3 === 2 ? "sweet" : undefined });
  }
  let taps = 0, tapTimer = null, cracked = false;
  function tap(btn, onClick){
    if(btn.dataset.dragged){ delete btn.dataset.dragged; return; }
    if(cracked) return;
    taps++;
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => { taps = 0; }, 900);
    if(taps === 1){ if(onClick) onClick(); return; }
    const gentle = mode() === "gentle";
    if(taps === 3) say(pick(gentle ? "pai.tapSoft" : "pai.tap"), { mood: gentle ? "sweet" : "sideeye" });
    else if(taps === 5 && !gentle) say(pick("pai.tapMore"), { mood: "angry", level: 2 });
    else if(taps === 7 && !gentle){
      cracked = true;
      buzz([30, 50, 30]);
      hide();
      btn.classList.add("is-cracked");
      say(pick("pai.cracked"), { mood: "dead", level: 4, hold: 2600 });
      setTimeout(() => {
        btn.classList.remove("is-cracked");
        restoreMood(btn);
        cracked = false; taps = 0;
        say(pick("pai.fixed"), { mood: "smirk" });
      }, 2600);
    }
  }

  // ---------- 往下拖：拉到一個程度放手會彈回去 ----------
  function enableDrag(btn){
    if(btn.dataset.drag) return;
    btn.dataset.drag = "1";
    let y0 = null, id = null, dy = 0;
    btn.addEventListener("pointerdown", e => { if(e.button) return; y0 = e.clientY; id = e.pointerId; dy = 0; btn.classList.remove("is-spring"); });
    btn.addEventListener("pointermove", e => {
      if(e.pointerId !== id || y0 == null) return;
      dy = Math.max(0, e.clientY - y0);
      if(dy > 6){
        btn.setPointerCapture(id);
        btn.style.transform = "translateY(" + Math.round(Math.min(56, dy * .55)) + "px) rotate(" + Math.round(Math.min(12, dy * .15)) + "deg)";
      }
    });
    const end = e => {
      if(e.pointerId !== id) return;
      id = null; y0 = null;
      if(dy > 6){
        btn.dataset.dragged = "1";
        setTimeout(() => delete btn.dataset.dragged, 400);
        btn.classList.add("is-spring");
        btn.style.transform = "";
        buzz(12);
        if(dy > 40 && mode() !== "off") say(pick("pai.drag"), { mood: "shock" });
      }
      dy = 0;
    };
    btn.addEventListener("pointerup", end);
    btn.addEventListener("pointercancel", end);
  }

  // ---------- 首頁的大小事：一次開頁只講一件 ----------
  // ctx：{ myId, expenses, repayments, events, recurring, notifications, memberName(id) }
  function moments(ctx){
    if(mode() === "off" || !ctx) return;
    const T = today(), tomorrow = addDays(1);
    const once = (key, every) => { const d = store.get("sb-pai-m-" + key, null); return !d || (every ? dayNum(T) - dayNum(d) >= every : false); };
    const mark = key => store.set("sb-pai-m-" + key, T);
    const nagShown = () => { const c = document.getElementById("nagCard"); return c && !c.hidden && c.querySelector(".sb-nag"); };
    const list = [];

    // 1. 有人還你錢（通知裡還沒看過的那幾筆）
    (ctx.notifications || []).forEach(n => {
      const p = n.params || {};
      if(n.type === "repayments_insert" && p.role === "to" && once("repaid-" + n.id))
        list.push({ key: "repaid-" + n.id, mood: "joy", text: t("pai.repaid", { name: p.from || p.actor || "?", amount: sbNagMoney(p.amount, p.currency) }), strong: true, buzz: true });
    });
    // 2. 自己開的活動已經過了日期還沒結算 → 問要不要結算（三天問一次）
    (ctx.events || []).forEach(ev => {
      if(ev.created_by === ctx.myId && ev.event_date && ev.event_date < T && once("evdone-" + ev.id, 3))
        list.push({ key: "evdone-" + ev.id, mood: "smirk", text: t("pai.eventDone", { title: ev.title }), strong: true,
          action: { label: t("pai.eventDoneGo"), fn: () => { location.href = "events.html#" + encodeURIComponent(ev.id); } } });
    });
    // 3. 明天有活動
    (ctx.events || []).forEach(ev => {
      if(ev.event_date === tomorrow && once("evtmr-" + ev.id))
        list.push({ key: "evtmr-" + ev.id, mood: "sweet", text: t("pai.eventTomorrow", { title: ev.title }) });
    });
    // 4. 明天要繳的固定支出
    (ctx.recurring || []).forEach(r => {
      if(r.active !== false && r.next_due_date === tomorrow && once("rec-" + r.id + "-" + r.next_due_date))
        list.push({ key: "rec-" + r.id + "-" + r.next_due_date, mood: "stare", text: t("pai.recurringTomorrow", { title: r.description, amount: sbNagMoney(r.amount, r.currency) }) });
    });
    // 5. 月初（1～3 號）：上個月我分到多少
    const now = new Date();
    if(now.getDate() <= 3){
      const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const ym = lm.getFullYear() + "-" + String(lm.getMonth() + 1).padStart(2, "0");
      let total = 0, n = 0;
      (ctx.expenses || []).forEach(e => {
        if(!String(e.expense_date || "").startsWith(ym)) return;
        const s = (e.shares || []).find(x => x.member_id === ctx.myId);
        if(!s) return;
        n++;
        total += typeof convertToTWD === "function" ? Number(convertToTWD(s.amount, e.currency || "TWD")) || 0 : Number(s.amount) || 0;
      });
      if(n && once("month-" + ym)) list.push({ key: "month-" + ym, mood: "smile", text: t("pai.lastMonth", { month: lm.getMonth() + 1, amount: sbNagMoney(Math.round(total), "TWD"), n }) });
    }
    // 6. 節日當天
    const hol = document.documentElement.getAttribute("data-holiday");
    if(hol && has("pai.holiday." + hol) && once("hol-" + hol + "-" + T)) list.push({ key: "hol-" + hol + "-" + T, mood: "sweet", text: t("pai.holiday." + hol) });
    // 6.5 天氣：下雨、很熱、很冷，一天講一次
    const wx = typeof sbPaiWeatherKind === "function" ? sbPaiWeatherKind() : "";
    if(wx && has("pai.weather." + wx) && once("wx-" + T)) list.push({ key: "wx-" + T, mood: wx === "hot" ? "shock" : wx === "cold" ? "cry" : "stare", text: t("pai.weather." + wx) });
    // 7. 群組 7 天以上沒有新帳（三天問一次）
    const last = (ctx.expenses || []).reduce((m, e) => (e.expense_date || "") > m ? e.expense_date : m, "");
    if(last && dayNum(T) - dayNum(last) >= 7 && once("idle", 3)) list.push({ key: "idle", mood: "stare", text: t("pai.noRecord", { days: dayNum(T) - dayNum(last) }) });
    // 8. 每天第一次打開：依時段打招呼
    if(once("hi-" + T)) list.push({ key: "hi-" + T, mood: hourKey() === "late" ? "sleep" : "sweet", text: pick("pai.hi." + hourKey()) });

    // 派派的欠款卡片這次正完整出現的話，只講真正要緊的（有人還錢、活動結算）
    const item = list.find(x => !nagShown() || x.strong);
    if(!item) return;
    setTimeout(() => say(item.text, { mood: item.mood, action: item.action, auto: true, onShown: () => { mark(item.key); if(item.buzz) buzz([20, 60, 20]); } }), 900);
  }

  // ---------- 記帳成功畫面的那一句 ----------
  // info：{ id, amount, currency, myId, expenses }（expenses 是這個幣別或全部的支出，可能還沒有剛記的這筆）
  function recordLine(info){
    if(mode() === "off" || !info) return null;
    const toTWD = (a, c) => typeof convertToTWD === "function" ? Number(convertToTWD(a, c || "TWD")) || Number(a) || 0 : Number(a) || 0;
    const mine = (info.expenses || []).filter(e => e.id !== info.id && ((e.shares || []).some(s => s.member_id === info.myId) || (e.payers || []).some(p => p.member_id === info.myId)));
    // 大筆：換成台幣 3,000 以上，而且是最近 30 筆中位數的 3 倍以上
    const amt = toTWD(info.amount, info.currency);
    const recent = mine.slice().sort((a, b) => String(b.expense_date).localeCompare(String(a.expense_date))).slice(0, 30).map(e => toTWD(e.amount, e.currency)).sort((a, b) => a - b);
    const median = recent.length >= 5 ? recent[Math.floor(recent.length / 2)] : 0;
    if(amt >= 3000 && median && amt >= median * 3) return { mood: "shock", level: 0, line: t("pai.bigSpend", { amount: sbNagMoney(info.amount, info.currency), x: Math.round(amt / median) }) };
    // 這個月第幾筆：一天最多誇兩次
    const c = store.get("sb-pai-praise", null);
    if(c && c.day === today() && c.n >= 2) return null;
    const ym = today().slice(0, 7);
    const d = new Date(); const lmDate = new Date(d.getFullYear(), d.getMonth() - 1, Math.min(d.getDate(), 28));
    const lmYm = sbIsoDay(lmDate).slice(0, 7), lmCut = sbIsoDay(lmDate);
    const n = mine.filter(e => String(e.expense_date || "").startsWith(ym)).length + 1;
    const lastN = mine.filter(e => String(e.expense_date || "").startsWith(lmYm) && e.expense_date <= lmCut).length;
    store.set("sb-pai-praise", { day: today(), n: (c && c.day === today() ? c.n : 0) + 1 });
    window.__sbPaiStats = Object.assign(window.__sbPaiStats || {}, { monthCount: n });
    return { mood: "sweet", level: 0, line: n > lastN && lastN > 0 ? t("pai.recordMore", { n, last: lastN }) : n === 1 ? t("pai.recordFirst") : t("pai.recordN", { n }) };
  }

  // ---------- 載入超過 2 秒：派派在骨架上轉圈 ----------
  function watchLoading(){
    setTimeout(() => {
      if(mode() === "off") return;
      const box = document.getElementById("myAmtList");
      if(!box || !box.querySelector(".skeleton") || box.querySelector(".sb-pai-loading")) return;
      box.insertAdjacentHTML("afterbegin", '<div class="sb-pai-loading" role="status">' + sbPieMascotSVG(0, "smile", true) + '<span>' + escapeHtml(t("pai.loading")) + '</span></div>');
    }, 2000);
  }

  // ---------- 網路斷了／回來了 ----------
  addEventListener("offline", () => { if(mode() === "off") return; idleLogo(); say(t("pai.offline"), { mood: "cry" }); });
  addEventListener("online", () => { if(mode() === "off") return; say(t("pai.online"), { mood: "joy" }); setTimeout(idleLogo, 4600); });

  // ---------- 天氣：沿用首頁定位存下的經緯度，一小時查一次 Open-Meteo ----------
  // 下雨撐傘、30 度以上流汗、12 度以下或下雪戴毛帽（配件畫在 shared-ui.js 的 sbPieWeatherSVG）
  const WX_RAIN = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99];
  const WX_SNOW = [71, 73, 75, 77, 85, 86];
  async function loadWeather(){
    const old = store.get("sb-pai-weather", null);
    if(old && Date.now() - old.ts < 3600 * 1000) return;
    const loc = store.get("sb_location_weather_cache", null);
    const info = loc && loc.info;
    if(!info || info.lat == null || info.lon == null || !navigator.onLine) return;
    try {
      const ctrl = new AbortController();
      setTimeout(() => ctrl.abort(), 5000);
      const lat = Number(info.lat).toFixed(2), lon = Number(info.lon).toFixed(2);
      const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon + "&current=temperature_2m,weather_code&timezone=auto", { signal: ctrl.signal });
      if(!r.ok) return;
      const d = await r.json();
      const c = d && d.current;
      if(!c || c.temperature_2m == null) return;
      const code = Number(c.weather_code), temp = Number(c.temperature_2m);
      const kind = WX_RAIN.includes(code) ? "rain" : WX_SNOW.includes(code) || temp <= 12 ? "cold" : temp >= 30 ? "hot" : "";
      store.set("sb-pai-weather", { ts: Date.now(), kind, temp: Math.round(temp), code });
      if(kind !== ((old && Date.now() - old.ts < 3 * 3600 * 1000) ? old.kind : "")) refreshHeader();
    } catch(e){}
  }
  // 標題旁的派派重畫一次（沒在講話時）
  function refreshHeader(){
    const btn = headerPie();
    if(!btn || btn.dataset.baseMood != null) return;
    btn.innerHTML = sbPieMascotSVG(Number(btn.dataset.level) || 0, btn.dataset.mood || "smile", true, { weather: true });
  }

  // ---------- 衣櫃：看過的表情夠了就解鎖新衣服，解鎖時講一聲 ----------
  function checkUnlock(){
    if(typeof SB_PIE_OUTFITS === "undefined") return;
    const n = sbPaiSeenCount();
    const open = SB_PIE_OUTFITS.filter(o => n >= o.need);
    const known = store.get("sb-pai-unlocked", null);
    if(known == null){ store.set("sb-pai-unlocked", open.length); return; } // 第一次：不補講以前的
    if(open.length <= known) return;
    store.set("sb-pai-unlocked", open.length);
    const o = open[open.length - 1];
    say(t("pai.outfitUnlocked", { item: t("pai.outfit." + o.id) }), { mood: "joy", hold: 6000,
      action: document.getElementById("paiDex") ? null : { label: t("pai.outfitGo"), fn: () => { location.href = "settings.html#paiDex"; } } });
  }

  function boot(){
    if(mode() === "off") return;
    if(!headerPie()) idleLogo();
    loadWeather();
    setTimeout(checkUnlock, 2500);
    watchLoading();
    // 活動頁沒有活動時，空白頁的圖示換成派派
    const ee = document.querySelector("#eventEmpty > .sb-ico");
    if(ee) ee.outerHTML = '<span class="sb-empty-pie" aria-hidden="true">' + sbPieMascotSVG(0, "sweet", true) + '</span>';
    mountDex();
    setTimeout(() => syncPull(false), 3000);
  }

  // ---------- 設定頁的派派圖鑑：看過的表情才顯示，沒看過的是問號 ----------
  // ---------- 衣櫃：「不穿」＋五件衣服，沒解鎖的顯示還差幾種表情（圖鑑和「我的照片」都有一份）----------
  // 預覽用 sbPieMascotSVG 畫，選了「我的照片」時就是自己的照片戴上衣服
  function wardrobeHTML(got){
    const cur = sbPaiOutfit() || "none";
    const items = [{ id: "none", need: 0 }].concat(SB_PIE_OUTFITS);
    return '<p class="sb-pai-wd-title">' + escapeHtml(t("pai.wardrobe")) + '</p><div class="sb-pai-wd" role="radiogroup" aria-label="' + escapeHtml(t("pai.wardrobe")) + '">'
      + items.map(o => {
        const locked = got < o.need;
        const label = t(o.id === "none" ? "pai.outfitNone" : "pai.outfit." + o.id);
        return '<button type="button" role="radio" class="sb-pai-wd-item' + (locked ? " is-locked" : "") + '" data-outfit="' + o.id + '" aria-checked="' + (cur === o.id) + '"' + (locked ? ' disabled' : '') + '>'
          + (locked ? '<span class="sb-pai-dex-q" aria-hidden="true">?</span>' : sbPieMascotSVG(0, "smile", true, { outfit: o.id }))
          + '<span>' + escapeHtml(locked ? t("pai.outfitNeed", { n: o.need - got }) : label) + '</span></button>';
      }).join("") + '</div>';
  }
  function wardrobeClick(e){
    const b = e.target.closest(".sb-pai-wd-item");
    if(!b || b.disabled) return;
    const id = b.dataset.outfit;
    try { if(id === "none") localStorage.removeItem("sb-pai-outfit"); else localStorage.setItem("sb-pai-outfit", id); } catch(err){}
    document.dispatchEvent(new Event("sb-pai-outfit-changed"));
    idleLogo();
    say(t(id === "none" ? "pai.outfitOff" : "pai.outfitOn", { item: t("pai.outfit." + id) }), { mood: id === "none" ? "smile" : "joy" });
  }

  function mountDex(){
    const row = document.querySelector(".sb-nag-setting");
    if(!row || document.getElementById("paiDex")) return;
    const wrap = document.createElement("details");
    wrap.className = "sbs-row sb-pai-dex";
    wrap.id = "paiDex";
    row.after(wrap);
    const render = () => {
      let seen = [];
      try { seen = JSON.parse(localStorage.getItem("sb-pai-seen") || "[]"); } catch(e){}
      const all = SB_PIE_MOODS;
      const got = all.filter(m => seen.includes(m)).length;
      const open = wrap.open;
      wrap.innerHTML = '<summary><span class="sbs-body"><span class="sbs-title">' + escapeHtml(t("pai.dexTitle")) + '</span>'
        + '<span class="sbs-hint">' + escapeHtml(t("pai.dexHint", { n: got, left: all.length - got })) + '</span></span>'
        + '<span class="sbs-ctl"><span class="sbs-val">' + got + ' / ' + all.length + '</span></span></summary>'
        + '<ul class="sb-pai-dex-grid">' + all.map(m => seen.includes(m)
          ? '<li title="' + escapeHtml(t("pai.mood." + m)) + '">' + sbPieMascotSVG(m === "dead" ? 4 : m === "sob" ? 3 : 0, m, true, { outfit: "none", drawn: true }) + '<span>' + escapeHtml(t("pai.mood." + m)) + '</span></li>'
          : '<li class="is-locked"><span class="sb-pai-dex-q" aria-hidden="true">?</span><span>' + escapeHtml(t("pai.dexLocked")) + '</span></li>').join("") + '</ul>'
        + wardrobeHTML(got);
      wrap.open = open;
    };
    wrap.addEventListener("click", wardrobeClick);
    document.addEventListener("sb-pai-outfit-changed", () => { if(wrap.open) render(); });
    // 從泡泡的「去換」過來：切到偏好設定分頁、打開圖鑑
    if(location.hash === "#paiDex"){
      wrap.open = true;
      setTimeout(() => {
        const tab = document.querySelector('[data-settings-tab="prefs"]');
        if(tab) tab.click();
        wrap.scrollIntoView({ block: "center" });
      }, 300);
    }
    render();
    document.addEventListener("splitbill-lang-changed", render);
    wrap.addEventListener("toggle", () => { if(wrap.open) render(); });
    mountPhotos(wrap);
  }

  // ---------- 派派照片跨裝置同步（2026-12） ----------
  // 存在私人的 Storage bucket「pai」、自己的 user id 資料夾裡（只有本人讀得到；v1008–v1010 放在公開的 avatars，第一次同步時搬過來）：
  //   {uid}/pai.json            清單：{ updated, moods: { smile: { f: 檔名, free } } }
  //   {uid}/pai-smile-xxxx.jpg  照片本身；每次換照片都用新檔名，舊的刪掉，快取不會卡到舊圖
  // 本機照樣存一份（畫派派不用等網路）。本機改了先標 dirty，傳上去才拿掉；
  // 刪掉的表情記在 sb-pai-del，傳上去才清。沒登入、沒網路就先放著，下次再傳。
  let syncChain = Promise.resolve();
  const EMPTY_MAN = () => ({ v: 1, updated: 0, moods: {} });
  async function cloud(){
    const sb = window.sb;
    if(!sb || !sb.auth || !sb.storage || !navigator.onLine) return null;
    const { data } = await sb.auth.getSession();
    const u = data && data.session && data.session.user;
    if(!u) return null;
    const c = { uid: u.id, bucket: sb.storage.from("pai"), sb };
    // 舊檔還沒搬完就先不同步：不然新的私人空間是空的，會被當成「別台刪掉了」把這台的照片也刪掉
    return (await moveLegacy(c)) ? c : null;
  }
  // 私人 bucket 沒有公開網址：用登入身分下載
  const notFound = err => { const st = Number(err && (err.statusCode || err.status || (err.originalError && err.originalError.status))); return st === 400 || st === 404 || /not.?found/i.test(String(err && err.message)); };
  async function download(c, name){
    const { data, error } = await c.bucket.download(c.uid + "/" + name); // pai.json 存的時候是 cacheControl 0，每次都會重新跟伺服器確認
    if(error){ if(notFound(error)) return null; throw error; }
    return data;
  }
  async function readManifest(c){
    const blob = await download(c, "pai.json");
    if(!blob) return EMPTY_MAN(); // 還沒有清單
    const j = JSON.parse(await blob.text());
    return j && j.moods ? j : EMPTY_MAN();
  }
  // 舊版放在公開的 avatars：複製到私人的 pai，全部複製成功才刪舊的。每個帳號在每台裝置只做一次；
  // 中途失敗就下次再來（複製用 upsert，重來不會出錯）。回傳 true＝搬好了（或本來就沒有舊檔）
  let legacyP = null;
  function moveLegacy(c){
    const key = "sb-pai-moved-" + c.uid;
    if(store.get(key, false)) return Promise.resolve(true);
    if(!legacyP){
      legacyP = (async () => {
        const old = c.sb.storage.from("avatars");
        const { data: list, error } = await old.list(c.uid, { limit: 100, search: "pai" });
        if(error) throw error;
        const files = (list || []).map(o => o.name).filter(n => /^pai(.json|-[a-z]+-[a-z0-9]+.(jpg|png))$/.test(n));
        // 清單最後搬：照片都到了才讓別台看得到新清單
        files.sort((a, b) => (a === "pai.json") - (b === "pai.json"));
        for(const n of files){
          const { data: blob, error: e1 } = await old.download(c.uid + "/" + n);
          if(e1) throw e1;
          const type = n.endsWith(".json") ? "application/json" : n.endsWith(".png") ? "image/png" : "image/jpeg";
          const { error: e2 } = await c.bucket.upload(c.uid + "/" + n, blob, { contentType: type, cacheControl: n.endsWith(".json") ? "0" : "31536000", upsert: true });
          if(e2) throw e2;
        }
        if(files.length){
          const { error: e3 } = await old.remove(files.map(n => c.uid + "/" + n));
          if(e3) console.warn("舊的派派照片沒刪掉（下次再試）：", e3);
          else store.set(key, true);
        } else store.set(key, true);
        return true;
      })().catch(e => { console.warn("派派照片搬到私人空間失敗（下次再試）：", e); return false; }).finally(() => { legacyP = null; });
    }
    return legacyP;
  }
  async function writeManifest(c, man){
    const blob = new Blob([JSON.stringify(man)], { type: "application/json" });
    const { error } = await c.bucket.upload(c.uid + "/pai.json", blob, { contentType: "application/json", cacheControl: "0", upsert: true });
    if(error) throw error;
  }
  const pendingDel = () => store.get("sb-pai-del", []);
  function markDeleted(moods){ store.set("sb-pai-del", Array.from(new Set(pendingDel().concat(moods)))); }
  function photosChanged(){
    refreshHeader();
    document.dispatchEvent(new Event("sb-pai-photos-changed"));
  }
  const blobToDataURL = blob => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = bad; r.readAsDataURL(blob); });

  async function pushNow(moods){
    const c = await cloud();
    if(!c) return;
    const man = await readManifest(c);
    const stale = [];
    const del = pendingDel();
    const onDirty = store.get("sb-pai-on-dirty", false);
    let touched = onDirty;
    for(const m of moods){
      const loc = sbPaiPhotos()[m], rem = man.moods[m];
      if(loc && loc.src){
        if(!loc.dirty && rem && rem.f === loc.f){
          if(loc.fitDirty){
            rem.fit = loc.fit;
            touched = true;
            const now = sbPaiPhotos()[m];
            if(now && now.f === loc.f && JSON.stringify(now.fit) === JSON.stringify(loc.fit)) sbPaiSetPhoto(m, Object.assign({}, now, { fitDirty: undefined }));
          }
          continue;
        }
        const f = "pai-" + m + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + (loc.free ? ".png" : ".jpg");
        const blob = await (await fetch(loc.src)).blob();
        const { error } = await c.bucket.upload(c.uid + "/" + f, blob, { contentType: loc.free ? "image/png" : "image/jpeg", cacheControl: "31536000", upsert: false });
        if(error) throw error;
        if(rem && rem.f) stale.push(rem.f);
        man.moods[m] = { f, free: !!loc.free, fit: loc.fit };
        // 上傳的時候使用者又換了一張：不要蓋掉，下一輪再傳
        const now = sbPaiPhotos()[m];
        if(now && now.src === loc.src) sbPaiSetPhoto(m, { src: loc.src, free: !!loc.free, f, fit: now.fit, fitDirty: JSON.stringify(now.fit) !== JSON.stringify(loc.fit) || undefined });
        touched = true;
      } else if(del.includes(m)){
        if(rem){ if(rem.f) stale.push(rem.f); delete man.moods[m]; touched = true; }
      }
    }
    if(touched){
      man.on = sbPaiUsePhotos();
      man.updated = Date.now();
      await writeManifest(c, man);
      store.set("sb-pai-synced", man.updated);
      if(onDirty) store.set("sb-pai-on-dirty", false);
    }
    store.set("sb-pai-del", pendingDel().filter(m => !moods.includes(m)));
    if(stale.length) c.bucket.remove(stale.map(f => c.uid + "/" + f)).catch(() => {});
  }
  // 切換「派派／我的照片」：fromCloud＝從別台同步來的，不用再傳回去
  function setUsePhotos(on, fromCloud){
    try { localStorage.setItem("sb-pai-use-photos", on ? "1" : "0"); } catch(e){}
    if(!fromCloud) store.set("sb-pai-on-dirty", true);
  }
  function syncPush(moods){
    syncChain = syncChain.then(() => pushNow(moods)).catch(e => console.warn("派派照片同步失敗（下次再試）：", e));
    return syncChain;
  }
  // 從雲端抓：別台換了、刪了的照片跟著改；本機還沒傳上去的就傳上去。一般五分鐘最多看一次
  async function pullNow(){
    const c = await cloud();
    if(!c) return;
    const man = await readManifest(c);
    const del = pendingDel();
    const toPush = [];
    let changed = false;
    for(const m of SB_PIE_MOODS){
      const loc = sbPaiPhotos()[m], rem = man.moods[m];
      if(del.includes(m)){ toPush.push(m); continue; }
      if(loc && (loc.dirty || !loc.f || loc.fitDirty)){ toPush.push(m); continue; }
      if(rem){
        if(loc && loc.f === rem.f){
          if(JSON.stringify(loc.fit || null) !== JSON.stringify(rem.fit || null)){ sbPaiSetPhoto(m, Object.assign({}, loc, { fit: rem.fit })); changed = true; }
          continue;
        }
        const blob = await download(c, rem.f).catch(() => null);
        if(!blob) continue;
        const src = await blobToDataURL(blob);
        if(sbPaiSetPhoto(m, { src, free: !!rem.free, f: rem.f, fit: rem.fit })) changed = true;
      } else if(loc){
        sbPaiSetPhoto(m, null); // 別台刪掉了
        changed = true;
      }
    }
    // 「派派／我的照片」也跟著帳號走（本機剛切換、還沒傳上去的就以本機為準）
    if(!store.get("sb-pai-on-dirty", false) && typeof man.on === "boolean" && man.on !== sbPaiUsePhotos()){
      setUsePhotos(man.on, true);
      changed = true;
    }
    store.set("sb-pai-synced", man.updated || 0);
    if(changed) photosChanged();
    if(toPush.length || store.get("sb-pai-on-dirty", false)) await pushNow(toPush);
  }
  function syncPull(force){
    if(!force && Date.now() - store.get("sb-pai-sync-at", 0) < 5 * 60 * 1000) return syncChain;
    store.set("sb-pai-sync-at", Date.now());
    syncChain = syncChain.then(pullNow).catch(e => console.warn("派派照片同步失敗（下次再試）：", e));
    return syncChain;
  }

  // ---------- 設定頁：每種表情換成自己的照片（只存在這台裝置） ----------
  // 有透明背景的圖（貼圖、去背照）不裁圓，其他照片裁成正方形、畫的時候裁成派的圓。
  const PHOTO_PX = 192;
  function loadImage(file){
    return new Promise((ok, bad) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => ok(img); // 裁切視窗還要用這個網址，用完才收
      img.onerror = () => { URL.revokeObjectURL(url); bad(new Error("image")); };
      img.src = url;
    });
  }
  async function photoFromFile(file){
    const img = await loadImage(file);
    try { return await photoFromImage(img); } finally { URL.revokeObjectURL(img.src); }
  }
  async function photoFromImage(img){
    const w = img.naturalWidth, h = img.naturalHeight;
    if(!w || !h) throw new Error("image");
    // 先看四個角是不是透明的
    const probe = document.createElement("canvas");
    probe.width = probe.height = 24;
    const pc = probe.getContext("2d");
    pc.drawImage(img, 0, 0, 24, 24);
    const px = pc.getImageData(0, 0, 24, 24).data;
    const alphaAt = (x, y) => px[(y * 24 + x) * 4 + 3];
    const free = [[0, 0], [23, 0], [0, 23], [23, 23]].some(([x, y]) => alphaAt(x, y) < 245);
    const c = document.createElement("canvas");
    c.width = c.height = PHOTO_PX;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    // 每張都進裁切視窗。已經去背的圖（四角透明）一開始整張放進框裡、可以縮得比框小，存成透明 PNG
    const side = free ? Math.max(w, h) : Math.min(w, h);
    const pick = await cropDialog(img, { cx: w / 2, cy: h / 2, side }, { transparent: free });
    if(!pick || pick === "retake") return pick;
    if(pick.cutout) return pick.cutout;
    const failed = !!pick.cutFailed;
    const k = PHOTO_PX / pick.side;
    ctx.drawImage(img, -(pick.cx - pick.side / 2) * k, -(pick.cy - pick.side / 2) * k, w * k, h * k);
    return free ? { src: c.toDataURL("image/png"), free: true } : { src: c.toDataURL("image/jpeg", 0.85), cutFailed: failed || undefined };
  }

  // ---------- 找臉：MediaPipe 臉部偵測，在手機上跑、照片不會傳出去 ----------
  // 第一次選照片時才下載（壓縮後約 3.6 MB，之後瀏覽器會快取）。載不到、找不到就回傳 null。
  const MP_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0";
  const MP_MODEL = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";
  let faceDetP = null;
  function faceDetector(){
    if(!faceDetP){
      faceDetP = (async () => {
        const vision = await import(MP_BASE + "/vision_bundle.mjs");
        const files = await vision.FilesetResolver.forVisionTasks(MP_BASE + "/wasm");
        return vision.FaceDetector.createFromOptions(files, {
          baseOptions: { modelAssetPath: MP_MODEL, delegate: "CPU" }, runningMode: "IMAGE", minDetectionConfidence: 0.5
        });
      })();
      faceDetP.catch(() => { faceDetP = null; });
    }
    return faceDetP;
  }
  // 回傳建議的正方形 { cx, cy, side }（原圖像素）：最大那張臉往外放大，頭髮、下巴都進來
  async function findFace(img){
    const w = img.naturalWidth, h = img.naturalHeight;
    const det = await Promise.race([faceDetector(), new Promise((_, bad) => setTimeout(() => bad(new Error("timeout")), 25000))]);
    // 大照片先縮到 1024，偵測比較快
    const s = Math.min(1, 1024 / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * s); c.height = Math.round(h * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const faces = (det.detect(c).detections || []).map(d => d.boundingBox).filter(Boolean);
    if(!faces.length) return null;
    const b = faces.sort((x, y) => y.width * y.height - x.width * x.height)[0];
    const bw = b.width / s, bh = b.height / s;
    return { cx: (b.originX + b.width / 2) / s, cy: (b.originY + b.height / 2) / s - bh * 0.12, side: Math.max(bw, bh) * 1.7,
      box: { x: b.originX / s, y: b.originY / s, w: bw, h: bh } };
  }

  // ---------- 去背：只留頭（2026-12）----------
  // 用 MediaPipe 的人像分割（selfie_segmenter，約 250 KB）找出人，再從下巴以下慢慢淡掉，只剩頭和頭髮。
  // 更細的「頭髮／臉／衣服」分割模型要 16 MB，手機上太重，所以用下巴位置切。
  const SEG_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";
  let segP = null;
  function segmenter(){
    if(!segP){
      segP = (async () => {
        const vision = await import(MP_BASE + "/vision_bundle.mjs");
        const files = await vision.FilesetResolver.forVisionTasks(MP_BASE + "/wasm");
        return vision.ImageSegmenter.createFromOptions(files, {
          baseOptions: { modelAssetPath: SEG_MODEL, delegate: "CPU" }, runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false
        });
      })();
      segP.catch(() => { segP = null; });
    }
    return segP;
  }
  // pick：{ cx, cy, side, box }（原圖像素，box＝找到的臉）。成功回傳 { src: 透明背景 PNG, free: true }，做不到回傳 null
  async function cutoutHead(img, pick){
    const N = 256;
    const c = document.createElement("canvas");
    c.width = c.height = N;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, pick.cx - pick.side / 2, pick.cy - pick.side / 2, pick.side, pick.side, 0, 0, N, N);
    const seg = await Promise.race([segmenter(), new Promise((_, bad) => setTimeout(() => bad(new Error("timeout")), 25000))]);
    const res = seg.segment(c);
    const masks = (res && res.confidenceMasks) || [];
    if(!masks.length) return null;
    const m = masks[masks.length - 1].getAsFloat32Array();
    masks.forEach(x => { try { x.close(); } catch(e){} });
    if(m.length !== N * N) return null;
    // 有的模型「人」是 1、有的是 0：中間（臉）跟四個角比一比就知道
    const patch = (x0, y0) => { let s = 0; for(let y = y0; y < y0 + 8; y++) for(let x = x0; x < x0 + 8; x++) s += m[y * N + x]; return s / 64; };
    const mid = patch(N / 2 - 4, N / 2 - 4), edge = (patch(0, 0) + patch(N - 8, 0)) / 2;
    const inv = mid < edge;
    // 下巴：臉框底下一點開始淡掉，淡到全透明
    const k = N / pick.side, top = pick.cy - pick.side / 2;
    const chin = pick.box ? (pick.box.y + pick.box.h * 0.9 - top) * k : null;
    const fade = N * 0.06;
    const id = ctx.getImageData(0, 0, N, N), px = id.data;
    let kept = 0;
    for(let y = 0; y < N; y++){
      const g = chin == null ? 1 : Math.min(1, Math.max(0, 1 - (y - chin) / fade));
      for(let x = 0; x < N; x++){
        let p = m[y * N + x];
        if(inv) p = 1 - p;
        const t2 = Math.min(1, Math.max(0, (p - 0.3) / 0.4));
        const a = t2 * t2 * (3 - 2 * t2) * g;
        px[(y * N + x) * 4 + 3] = Math.round(a * 255);
        kept += a;
      }
    }
    if(kept < N * N * 0.04) return null; // 幾乎什麼都沒留：當作失敗，用一般照片
    ctx.putImageData(id, 0, 0);
    const out = document.createElement("canvas");
    out.width = out.height = PHOTO_PX;
    const o = out.getContext("2d");
    o.imageSmoothingQuality = "high";
    o.drawImage(c, 0, 0, PHOTO_PX, PHOTO_PX);
    return { src: out.toDataURL("image/png"), free: true, cut: true };
  }

  // ---------- 卡通、寵物去背：MediaPipe 的 magic touch（點一下就分出那個東西，約 6 MB）----------
  // 沒找到人臉時用：使用者已經把頭擺在圓框中間，就拿正中間當作要留下來的東西。只有需要時才下載
  const OBJ_MODEL = "https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/latest/magic_touch.tflite";
  let objP = null;
  function objSegmenter(){
    if(!objP){
      objP = (async () => {
        const vision = await import(MP_BASE + "/vision_bundle.mjs");
        const files = await vision.FilesetResolver.forVisionTasks(MP_BASE + "/wasm");
        return vision.InteractiveSegmenterLegacy.createFromOptions(files, {
          baseOptions: { modelAssetPath: OBJ_MODEL, delegate: "CPU" }, outputCategoryMask: false, outputConfidenceMasks: true
        });
      })();
      objP.catch(() => { objP = null; });
    }
    return objP;
  }
  async function cutoutObject(img, pick){
    const N = 256;
    const c = document.createElement("canvas");
    c.width = c.height = N;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    const k0 = N / pick.side;
    ctx.drawImage(img, -(pick.cx - pick.side / 2) * k0, -(pick.cy - pick.side / 2) * k0, img.naturalWidth * k0, img.naturalHeight * k0);
    const seg = await Promise.race([objSegmenter(), new Promise((_, bad) => setTimeout(() => bad(new Error("timeout")), 40000))]);
    const res = seg.segment(c, { keypoint: { x: 0.5, y: 0.5 } });
    const masks = (res && res.confidenceMasks) || [];
    if(!masks.length) return null;
    const mk = masks[masks.length - 1], mw = mk.width, mh = mk.height, m = mk.getAsFloat32Array();
    masks.forEach(x => { try { x.close(); } catch(e){} });
    const id = ctx.getImageData(0, 0, N, N), px = id.data;
    let kept = 0;
    for(let y = 0; y < N; y++){
      const row = Math.min(mh - 1, Math.floor(y * mh / N)) * mw;
      for(let x = 0; x < N; x++){
        const p = m[row + Math.min(mw - 1, Math.floor(x * mw / N))];
        const t2 = Math.min(1, Math.max(0, (p - 0.3) / 0.4));
        const a = t2 * t2 * (3 - 2 * t2) * (px[(y * N + x) * 4 + 3] / 255);
        px[(y * N + x) * 4 + 3] = Math.round(a * 255);
        kept += a;
      }
    }
    // 幾乎什麼都沒留、或幾乎整張都留（等於沒去背）都算失敗
    if(kept < N * N * 0.04 || kept > N * N * 0.96) return null;
    ctx.putImageData(id, 0, 0);
    const out = document.createElement("canvas");
    out.width = out.height = PHOTO_PX;
    const o = out.getContext("2d");
    o.imageSmoothingQuality = "high";
    o.drawImage(c, 0, 0, PHOTO_PX, PHOTO_PX);
    return { src: out.toDataURL("image/png"), free: true, cut: true };
  }


  // ---------- 裁切視窗：先放整張照片，找到臉就自動對準，使用者可以再拖曳、縮放 ----------
  // 回傳 { cx, cy, side }、"retake"（重新選）或 null（關掉）
  function cropDialog(img, start, opts){
    const clear = !!(opts && opts.transparent);
    const W = img.naturalWidth, H = img.naturalHeight, maxSide = clear ? Math.max(W, H) : Math.min(W, H);
    let modal = document.getElementById("paiCropModal");
    if(!modal){
      modal = document.createElement("div");
      modal.className = "calc-modal";
      modal.id = "paiCropModal";
      modal.innerHTML = '<div class="calc-card card avatar-crop-modal-card" role="dialog" aria-modal="true" aria-labelledby="paiCropTitle">'
        + '<div class="avatar-modal-header"><div class="avatar-modal-title" id="paiCropTitle"></div><button type="button" class="calc-close" data-act="close">✕</button></div>'
        + '<div class="avatar-crop-stage"><img class="avatar-crop-img" draggable="false" alt=""><div class="avatar-crop-frame"></div></div>'
        + '<p class="avatar-crop-hint" aria-live="polite"></p>'
        + '<input type="range" class="avatar-crop-zoom-slider" min="100" max="800" value="100">'
        + '<label class="sb-pai-crop-cut"><input type="checkbox"><span></span></label>'
        + '<div class="avatar-crop-actions"><button type="button" class="btn secondary small" data-act="retake"></button><button type="button" class="btn small" data-act="ok"></button></div></div>';
      document.body.appendChild(modal);
    }
    const stage = modal.querySelector(".avatar-crop-stage");
    const im = modal.querySelector(".avatar-crop-img");
    const hint = modal.querySelector(".avatar-crop-hint");
    const zoom = modal.querySelector(".avatar-crop-zoom-slider");
    modal.querySelector("#paiCropTitle").textContent = t("pai.cropTitle");
    modal.querySelector('[data-act="retake"]').textContent = t("settings.retake");
    modal.querySelector('[data-act="ok"]').textContent = t("common.confirmCropping");
    hint.textContent = t("pai.cropFinding");
    const cutBox = modal.querySelector(".sb-pai-crop-cut input");
    modal.querySelector(".sb-pai-crop-cut span").textContent = t("pai.cropCutout");
    cutBox.checked = store.get("sb-pai-cutout", true);
    modal.querySelector(".sb-pai-crop-cut").hidden = clear; // 本來就去背了
    stage.classList.toggle("is-clear", clear);
    const okBtn = modal.querySelector('[data-act="ok"]');
    okBtn.disabled = false;
    let faceBox = null;
    let st = Object.assign({}, start), touched = false, ended = false;
    const clamp = () => {
      st.side = Math.min(maxSide, Math.max(maxSide / 8, st.side));
      // 框比圖小：框不能跑出圖；框比圖大（去背圖縮小）：圖不能跑出框
      const lim = (c, len) => { const a = st.side / 2, b = len - st.side / 2; return Math.min(Math.max(a, b), Math.max(Math.min(a, b), c)); };
      st.cx = lim(st.cx, W);
      st.cy = lim(st.cy, H);
    };
    const draw = () => {
      clamp();
      const size = stage.getBoundingClientRect().width || 240;
      const k = size / st.side;
      im.style.width = W * k + "px";
      im.style.height = H * k + "px";
      im.style.transform = "translate(-50%, -50%) translate(" + (W / 2 - st.cx) * k + "px, " + (H / 2 - st.cy) * k + "px)";
      zoom.value = String(Math.round(maxSide / st.side * 100));
    };
    im.src = img.src;
    modal.classList.add("show");
    draw();
    findFace(img).then(face => {
      if(ended) return;
      if(!face){ hint.textContent = t("pai.cropNoFace"); return; }
      hint.textContent = t("pai.cropFound");
      if(touched) return; // 使用者已經自己調了，就不要搶
      im.style.transition = reduced() ? "" : "transform .35s cubic-bezier(.16,1,.3,1), width .35s cubic-bezier(.16,1,.3,1), height .35s cubic-bezier(.16,1,.3,1)";
      faceBox = face.box;
      st = { cx: face.cx, cy: face.cy, side: face.side }; draw();
      setTimeout(() => { im.style.transition = ""; }, 400);
    }).catch(() => { if(!ended) hint.textContent = t("pai.cropNoFace"); });

    return new Promise(done => {
      let drag = null;
      const onDown = e => { touched = true; drag = { x: e.clientX, y: e.clientY, cx: st.cx, cy: st.cy }; stage.classList.add("dragging"); stage.setPointerCapture(e.pointerId); };
      const onMove = e => {
        if(!drag) return;
        const k = (stage.getBoundingClientRect().width || 240) / st.side;
        st.cx = drag.cx - (e.clientX - drag.x) / k;
        st.cy = drag.cy - (e.clientY - drag.y) / k;
        draw();
      };
      const onUp = () => { drag = null; stage.classList.remove("dragging"); };
      const setZoom = z => { touched = true; st.side = maxSide / (z / 100); draw(); };
      const onZoom = () => setZoom(Number(zoom.value));
      const onWheel = e => { e.preventDefault(); setZoom(Math.min(800, Math.max(100, Number(zoom.value) - Math.sign(e.deltaY) * 20))); };
      const onClick = e => {
        const act = e.target.closest("[data-act]");
        if(act && act.dataset.act === "ok") confirm();
        else if(act) finish(act.dataset.act === "retake" ? "retake" : null);
        else if(e.target === modal) finish(null);
      };
      const onKey = e => { if(e.key === "Escape") finish(null); };
      // 確定：要去背的話在這裡先做好（按鈕顯示處理中），做不到就用一般裁切
      async function confirm(){
        const sel = Object.assign({}, st, { box: faceBox });
        store.set("sb-pai-cutout", cutBox.checked);
        if(clear || !cutBox.checked) return finish(sel);
        okBtn.disabled = true;
        okBtn.textContent = t("common.processing");
        let cut = null;
        // 有人臉：用人像分割、下巴以下切掉；沒有人臉（卡通、寵物）或人像分割失敗：改用 magic touch
        if(faceBox){ try { cut = await cutoutHead(img, sel); } catch(err){ console.warn("人像去背失敗：", err); } }
        if(!cut){
          if(!objP) hint.textContent = t("pai.cutoutDownloading");
          try { cut = await cutoutObject(img, sel); } catch(err){ console.warn("去背失敗，改用一般照片：", err); }
        }
        okBtn.disabled = false;
        okBtn.textContent = t("common.confirmCropping");
        finish(Object.assign(sel, { cutout: cut, cutFailed: !cut }));
      }
      function finish(v){
        ended = true;
        modal.classList.remove("show");
        stage.removeEventListener("pointerdown", onDown); stage.removeEventListener("pointermove", onMove);
        stage.removeEventListener("pointerup", onUp); stage.removeEventListener("pointercancel", onUp);
        stage.removeEventListener("wheel", onWheel); zoom.removeEventListener("input", onZoom);
        modal.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey);
        done(v);
      }
      stage.addEventListener("pointerdown", onDown); stage.addEventListener("pointermove", onMove);
      stage.addEventListener("pointerup", onUp); stage.addEventListener("pointercancel", onUp);
      stage.addEventListener("wheel", onWheel, { passive: false }); zoom.addEventListener("input", onZoom);
      modal.addEventListener("click", onClick); document.addEventListener("keydown", onKey);
      setTimeout(() => modal.querySelector('[data-act="ok"]').focus(), 50);
    });
  }
  function mountPhotos(after){
    if(document.getElementById("paiPhotos") || typeof sbPaiSetPhoto !== "function") return;
    // 一列「派派的樣子」切換按鈕；選「我的照片」時下面才出現 14 個表情的照片格子
    const row = document.createElement("div");
    row.className = "sbs-row sbs-row-seg sb-pai-look";
    row.id = "paiPhotos";
    row.innerHTML = '<span class="sbs-ico sb-nag-setting-icon sb-pai-look-icon" aria-hidden="true"></span>'
      + '<div class="sbs-body"><span class="sbs-title"></span><p class="sbs-hint"></p></div>'
      + '<div class="sbs-ctl"><div class="sb-seg" role="radiogroup">'
      + '<button type="button" role="radio" data-look="pie"></button><button type="button" role="radio" data-look="photo"></button></div></div>';
    const panel = document.createElement("div");
    panel.className = "sbs-row sb-pai-photo-panel";
    after.after(row);
    row.after(panel);
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.hidden = true;
    let target = "";
    const render = () => {
      const on = sbPaiUsePhotos();
      const mine = sbPaiPhotos();
      const n = SB_PIE_MOODS.filter(m => mine[m]).length;
      const seg = row.querySelector(".sb-seg");
      seg.setAttribute("aria-label", t("pai.lookTitle"));
      row.querySelector(".sbs-title").textContent = t("pai.lookTitle");
      row.querySelector(".sbs-hint").textContent = !on ? t("pai.lookHintPie") : n ? t("pai.photoHintSome", { n }) : t("pai.photoHint");
      row.querySelector(".sb-pai-look-icon").innerHTML = sbPieMascotSVG(0, "smile", true, { outfit: "none" });
      seg.querySelectorAll("[data-look]").forEach(b => {
        const sel = (b.dataset.look === "photo") === on;
        b.textContent = t(b.dataset.look === "photo" ? "pai.lookPhoto" : "pai.lookPie");
        b.classList.toggle("is-on", sel);
        b.setAttribute("aria-checked", String(sel));
      });
      panel.hidden = !on;
      if(!on){ panel.innerHTML = ""; return; }
      // 微笑是主要那張：放大擺最前面；其他表情是選填，沒放就用微笑那張加表情符號
      const cell = m => {
        const name = t("pai.mood." + m);
        return '<li' + (mine[m] ? ' class="has-photo"' : '') + '><button type="button" class="sb-pai-photo-pick" data-mood="' + m + '" aria-label="' + escapeHtml(t("pai.photoPick", { mood: name })) + '">'
          + sbPieMascotSVG(m === "dead" ? 4 : m === "sob" ? 3 : 0, m, true, { outfit: "none" }) + '</button>'
          + '<span class="sb-pai-photo-name">' + (SB_PAI_MOOD_EMOJI[m] || "") + " " + escapeHtml(name) + '</span>'
          + (mine[m] ? '<button type="button" class="sb-pai-photo-del" data-mood="' + m + '" aria-label="' + escapeHtml(t("pai.photoRemove", { mood: name })) + '">✕</button>' : '')
          + '</li>';
      };
      const main = mine.smile;
      panel.innerHTML = '<div class="sb-pai-photo-main' + (main ? " has-photo" : "") + '">'
          + '<button type="button" class="sb-pai-photo-pick sb-pai-photo-main-pick" data-mood="smile" aria-label="' + escapeHtml(t("pai.photoPick", { mood: t("pai.mood.smile") })) + '">'
          + sbPieMascotSVG(0, "smile", true, { weather: true }) + '</button>'
          + '<div class="sb-pai-photo-main-body"><span class="sb-pai-photo-main-title">' + escapeHtml(t("pai.photoMainTitle")) + '</span>'
          + '<span class="sb-pai-photo-main-hint">' + escapeHtml(t("pai.photoMainHint")) + '</span>'
          + '<span class="sb-pai-photo-main-acts"><button type="button" class="sbs-btn sb-pai-photo-main-change" data-mood="smile">' + escapeHtml(t(main ? "pai.photoChange" : "pai.photoChoose")) + '</button>'
          + (main ? '<button type="button" class="sbs-btn sbs-btn-quiet sb-pai-photo-main-del" data-mood="smile">' + escapeHtml(t("pai.photoRemoveShort")) + '</button>' : "") + '</span></div></div>'
        + '<p class="sb-pai-photo-sub">' + escapeHtml(t("pai.photoOthers")) + '</p>'
        + '<ul class="sb-pai-dex-grid sb-pai-photo-grid">' + SB_PIE_MOODS.filter(m => m !== "smile").map(cell).join("") + '</ul>'
        + '<div class="sb-pai-photo-wd">' + wardrobeHTML(sbPaiSeenCount()) + '<p class="sb-pai-photo-wd-note">' + escapeHtml(t("pai.wardrobeNote")) + '</p></div>'
        + (n ? fitHTML() : "")
        + (n ? '<div class="sb-pai-photo-foot"><button type="button" class="sb-pai-photo-clear">' + escapeHtml(t("pai.photoClear")) + '</button></div>' : '');
      panel.appendChild(input);
    };
    const changed = () => { render(); refreshHeader(); };
    const note = msg => (typeof window.sbAlert === "function" ? window.sbAlert(msg) : window.alert(msg));
    row.addEventListener("click", e => {
      const b = e.target.closest("[data-look]");
      if(!b) return;
      const on = b.dataset.look === "photo";
      if(on === sbPaiUsePhotos()) return;
      setUsePhotos(on);
      changed();
      syncPush([]);
      if(on) syncPull(true);
    });
    // ---- 調整配件位置：在大圖上拖曳配件、滑桿調大小；放開才存（也跟著帳號同步）----
    const clampFit = f => ({ x: Math.max(-20, Math.min(20, f.x)), y: Math.max(-20, Math.min(20, f.y)), s: Math.max(0.6, Math.min(1.6, f.s)), r: Math.max(-45, Math.min(45, f.r || 0)) });
    const fitOutfit = () => sbPaiOutfit() || "bow"; // 沒穿衣服時拿蝴蝶結來對位置
    // 每張照片各自調：要調哪一張（有自己照片的表情，微笑排第一）
    let fitMood = "smile";
    const fitMoods = () => SB_PIE_MOODS.filter(m => sbPaiPhotos()[m]);
    const fitTarget = () => { const list = fitMoods(); if(!list.includes(fitMood)) fitMood = list[0] || "smile"; return fitMood; };
    const curFit = () => { const e = sbPaiPhotos()[fitTarget()]; const f = e && e.fit; return f && isFinite(f.x) ? { x: f.x, y: f.y, s: f.s, r: f.r || 0 } : sbPaiAccFit(); };
    const fitSVG = f => sbPieMascotSVG(0, fitTarget(), true, { outfit: fitOutfit(), fit: f });
    function fitHTML(){
      const f = curFit(), list = fitMoods();
      return '<div class="sb-pai-fit"><p class="sb-pai-wd-title">' + escapeHtml(t("pai.fitTitle")) + '</p>'
        + '<p class="sb-pai-photo-wd-note">' + escapeHtml(t("pai.fitHint")) + '</p>'
        + (list.length > 1 ? '<div class="sb-pai-fit-pick" role="radiogroup" aria-label="' + escapeHtml(t("pai.fitWhich")) + '">' + list.map(m =>
            '<button type="button" role="radio" class="sb-pai-fit-chip' + (m === fitMood ? " is-on" : "") + '" data-fitmood="' + m + '" aria-checked="' + (m === fitMood) + '">'
            + (SB_PAI_MOOD_EMOJI[m] || "") + " " + escapeHtml(t("pai.mood." + m)) + '</button>').join("") + '</div>' : "")
        + '<div class="sb-pai-fit-row"><div class="sb-pai-fit-stage" tabindex="0" role="application" aria-label="' + escapeHtml(t("pai.fitTitle")) + '">' + fitSVG(f) + '</div>'
        + '<div class="sb-pai-fit-ctl"><label class="sb-pai-fit-size"><span>' + escapeHtml(t("pai.fitSize")) + '</span>'
        + '<input type="range" min="60" max="160" step="2" value="' + Math.round(f.s * 100) + '"></label>'
        + '<label class="sb-pai-fit-size sb-pai-fit-rot"><span>' + escapeHtml(t("pai.fitAngle")) + ' <output>' + Math.round(f.r) + '°</output></span>'
        + '<input type="range" min="-45" max="45" step="1" value="' + Math.round(f.r) + '"></label>'
        + '<button type="button" class="sbs-btn sbs-btn-quiet sb-pai-fit-reset">' + escapeHtml(t("pai.fitReset")) + '</button></div></div></div>';
    }
    function saveFit(f){
      f = clampFit(f);
      const m = fitTarget(), entry = sbPaiPhotos()[m];
      if(!entry) return;
      sbPaiSetPhoto(m, Object.assign({}, entry, { fit: { x: +f.x.toFixed(2), y: +f.y.toFixed(2), s: +f.s.toFixed(2), r: Math.round(f.r) }, fitDirty: true }));
      render();
      refreshHeader();
      syncPush([m]);
    }
    let fitDrag = null, fitLive = null;
    const fitStage = () => panel.querySelector(".sb-pai-fit-stage");
    const showFit = f => { fitLive = clampFit(f); const st = fitStage(); if(st) st.innerHTML = fitSVG(fitLive); };
    panel.addEventListener("pointerdown", e => {
      const st = e.target.closest(".sb-pai-fit-stage");
      if(!st) return;
      e.preventDefault();
      st.setPointerCapture(e.pointerId);
      fitDrag = { x: e.clientX, y: e.clientY, f: curFit(), k: 64 / (st.getBoundingClientRect().width || 160) };
      st.classList.add("is-dragging");
    });
    panel.addEventListener("pointermove", e => {
      if(!fitDrag) return;
      showFit({ x: fitDrag.f.x + (e.clientX - fitDrag.x) * fitDrag.k, y: fitDrag.f.y + (e.clientY - fitDrag.y) * fitDrag.k, s: fitDrag.f.s, r: fitDrag.f.r });
    });
    const endFit = () => { if(!fitDrag) return; fitDrag = null; if(fitLive) saveFit(fitLive); fitLive = null; };
    panel.addEventListener("pointerup", endFit);
    panel.addEventListener("pointercancel", endFit);
    panel.addEventListener("keydown", e => {
      if(!e.target.closest(".sb-pai-fit-stage")) return;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if(!d) return;
      e.preventDefault();
      const f = curFit();
      saveFit({ x: f.x + d[0], y: f.y + d[1], s: f.s, r: f.r });
      const st = fitStage(); if(st) st.focus();
    });
    const sliderFit = el => {
      const f = curFit(), v = Number(el.value);
      if(el.closest(".sb-pai-fit-rot")){
        const out = el.closest(".sb-pai-fit-rot").querySelector("output");
        if(out) out.textContent = v + "°";
        return { x: f.x, y: f.y, s: f.s, r: v };
      }
      return { x: f.x, y: f.y, s: v / 100, r: f.r };
    };
    panel.addEventListener("input", e => { if(e.target.closest(".sb-pai-fit-size")) showFit(sliderFit(e.target)); });
    panel.addEventListener("change", e => { if(e.target.closest(".sb-pai-fit-size")) saveFit(sliderFit(e.target)); });
    panel.addEventListener("click", e => {
      if(e.target.closest(".sb-pai-fit-reset")) saveFit({ x: 0, y: 0, s: 1, r: 0 });
      const chip = e.target.closest(".sb-pai-fit-chip");
      if(chip){ fitMood = chip.dataset.fitmood; render(); const c = panel.querySelector('.sb-pai-fit-chip[data-fitmood="' + fitMood + '"]'); if(c) c.focus(); }
    });
    panel.addEventListener("click", wardrobeClick);
    document.addEventListener("sb-pai-outfit-changed", render);
    panel.addEventListener("click", async e => {
      const pick = e.target.closest(".sb-pai-photo-pick, .sb-pai-photo-main-change");
      const del = e.target.closest(".sb-pai-photo-del, .sb-pai-photo-main-del");
      const clear = e.target.closest(".sb-pai-photo-clear");
      if(pick){ target = pick.dataset.mood; input.value = ""; input.click(); }
      else if(del){ const m = del.dataset.mood; sbPaiSetPhoto(m, null); markDeleted([m]); changed(); syncPush([m]); }
      else if(clear){
        const msg = t("pai.photoClearConfirm");
        if(!(typeof window.sbConfirm === "function" ? await window.sbConfirm(msg) : window.confirm(msg))) return;
        SB_PIE_MOODS.forEach(m => sbPaiSetPhoto(m, null));
        markDeleted(SB_PIE_MOODS);
        setUsePhotos(false);
        syncPush(SB_PIE_MOODS);
        changed();
        say(t("pai.photoBack"), { mood: "joy" });
      }
    });
    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      if(!file || !target) return;
      try {
        const photo = await photoFromFile(file);
        const cutFailed = !!(photo && photo.cutFailed);
        if(photo && photo.cutFailed) delete photo.cutFailed;
        if(photo === "retake"){ input.value = ""; input.click(); return; }
        if(!photo) return;
        if(!sbPaiSetPhoto(target, Object.assign(photo, { dirty: true }))){ note(t("pai.photoFull")); return; }
        changed();
        store.set("sb-pai-del", pendingDel().filter(m => m !== target));
        syncPush([target]);
        if(cutFailed) say(t("pai.cutoutFailed"), { mood: "cry", hold: 6000 });
        else say(t("pai.photoSaved", { mood: t("pai.mood." + target) }), { mood: target });
      } catch(err){ note(t("pai.photoBad")); }
    });
    render();
    document.addEventListener("splitbill-lang-changed", render);
    document.addEventListener("sb-pai-photos-changed", render);
    syncPull(true);
  }

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();


  // ---------- 幣別頁：跟這個幣別有關的一件事 ----------
  // ctx：{ currency, label, myId, expenses, repayments }（都是這個幣別的）
  function curMoments(ctx){
    if(mode() === "off" || !ctx || !(ctx.expenses || []).length) return;
    const T = today(), code = ctx.currency;
    const once = (key, every) => { const d = store.get("sb-pai-m-" + key, null); return !d || dayNum(T) - dayNum(d) >= every; };
    const mark = key => store.set("sb-pai-m-" + key, T);
    const nag = document.querySelector("#settleReminderBanner .sb-nag");
    if(nag) return; // 欠款卡片正完整出現，就不另外講
    const items = typeof sbNagItems === "function" ? sbNagItems(ctx.myId, ctx.expenses, ctx.repayments) : [];
    const list = [];
    // 這個幣別跟大家都兩清（一週講一次）
    if(!items.length) list.push({ key: "cur-settled-" + code, every: 7, mood: "joy", text: t("pai.curSettled", { cur: ctx.label }) });
    // 別人欠你的加起來（三天講一次）
    const owed = items.filter(x => !x.iOwe).reduce((s, x) => s + x.amount, 0);
    if(owed > 0) list.push({ key: "cur-owed-" + code, every: 3, mood: "smirk", text: t("pai.curOwed", { cur: ctx.label, amount: sbNagMoney(owed, code), n: items.filter(x => !x.iOwe).length }) });
    // 這個月這個幣別你分到多少（一天講一次）
    const ym = T.slice(0, 7);
    let mine = 0, n = 0;
    ctx.expenses.forEach(e => {
      if(!String(e.expense_date || "").startsWith(ym)) return;
      const s = (e.shares || []).find(x => x.member_id === ctx.myId);
      if(s){ mine += Number(s.amount) || 0; n++; }
    });
    if(n) list.push({ key: "cur-month-" + code, every: 1, mood: "sweet", text: t("pai.curMonth", { cur: ctx.label, amount: sbNagMoney(mine, code), n }) });
    const item = list.find(x => once(x.key, x.every));
    if(item) setTimeout(() => say(item.text, { mood: item.mood, auto: true, onShown: () => mark(item.key) }), 1200);
  }

  // ---------- 震動：App 和支援的 Android 瀏覽器才會震，減少動態時不震 ----------
  function buzz(pattern){
    // 使用者還沒點過頁面時瀏覽器不准震動（還會在主控台報錯），直接略過
    const ua = navigator.userActivation;
    if(ua && !ua.hasBeenActive) return;
    try { if(!reduced() && navigator.vibrate) navigator.vibrate(pattern); } catch(e){}
  }

  window.sbPai = { say, moments, curMoments, recordLine, tap, enableDrag, idleLogo, idleMood, hide, buzz };
})();
