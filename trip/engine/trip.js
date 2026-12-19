/* ============================================================
   trip.js — the shared trip-page engine.
   Each trip folder has schedule.html (page shell), theme.css (colours)
   and data.js (TRIP settings + the itinerary). This file only reads
   those globals; nothing here is specific to one trip.
   Load order: leaflet → engine/trip-core.js → engine/icons.js → data.js → engine/trip.js
   ============================================================ */

// Header subtitle typewriter: types the destination list, pauses,
// deletes it, types the date range, pauses, deletes, and loops.
// Looks for an element with id="subtitleType" — if the page
// doesn't have one, this quietly does nothing.
// Pacing: most characters type at a steady clip with tiny random
// jitter (feels more like a real typist); separators ("・" and
// "～") get a longer pause before the next character, the way a
// person briefly pauses between items in a spoken list.
(function typewriterSubtitle(){
  const el = document.getElementById("subtitleType");
  if(!el) return;
  const dests = TRIP.dests.join(" ・ ");
  const dateRange = TRIP.dateRange;
  const phrases = [dests, dateRange];
  const PAUSE_CHARS = ["・", "～"];
  // static subtitle: show both lines at once instead of typing them
  const dr = dateRange.match(/^(\d{4})年(.+?)～(\d{4})年(.+)$/);
  const dates = dr && dr[1] === dr[3] ? `${dr[1]}年${dr[2]}～${dr[4]}` : dateRange;
  el.innerHTML = `<span class="sub-route">${TRIP.dests.join("・")}</span><span class="sub-dates">${dates}</span>`;
  // the draft note joins the badges row instead of sitting between the title and the route
  const draft = document.querySelector(".draft-note"), badges = document.querySelector(".header-badges");
  if(draft && badges) badges.prepend(draft);
  return;
  let phraseIndex = 0, charIndex = 0, deleting = false;

  function jitter(base){ return base + Math.round((Math.random() - 0.5) * 20); }

  function tick(){
    const current = phrases[phraseIndex];
    let delay = jitter(65);
    if(!deleting){
      charIndex++;
      el.textContent = current.slice(0, charIndex);
      const justTyped = current[charIndex - 1];
      if(PAUSE_CHARS.includes(justTyped)) delay = 320; // brief pause after a separator
      if(charIndex === current.length){
        deleting = true;
        delay = 1500;
      }
    } else {
      charIndex--;
      el.textContent = current.slice(0, charIndex);
      delay = jitter(32);
      if(charIndex === 0){
        deleting = false;
        phraseIndex = (phraseIndex + 1) % phrases.length;
        delay = 400;
      }
    }
    setTimeout(tick, delay);
  }
  tick();
})();

// Trip countdown: counts down to departure (TRIP.departISO).
// Looks for an element with id="countdown" — if the page doesn't have one,
// this quietly does nothing. Builds a flip-card layout once, then each
// second only the digits that actually changed play a 3D flip animation
// (the swap to the new number happens at the animation's midpoint, timed
// by JS via setTimeout — a classic flip-clock technique).
// date of day i of the trip (labels look like "8/18（二）"; the year comes from TRIP.departISO)
function tripDayDate(i){
  const dep = new Date(TRIP.departISO);
  const m = (days[i] && days[i].date || "").match(/(\d+)\/(\d+)/);
  if(!m) return null;
  let y = dep.getFullYear();
  if(Number(m[1]) < dep.getMonth() + 1) y += 1;   // a trip that crosses New Year
  return new Date(y, Number(m[1]) - 1, Number(m[2]));
}
function todayIndex(){
  const t = new Date(); t.setHours(0, 0, 0, 0);
  for(let i = 0; i < days.length; i++){ const d = tripDayDate(i); if(d && d.getTime() === t.getTime()) return i; }
  return -1;
}
(function tripCountdown(){
  const el = document.getElementById("countdown");
  if(!el) return;
  const DAY = 86400000;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = new Date(TRIP.departISO); start.setHours(0, 0, 0, 0);
  const end = tripDayDate(days.length - 1) || start;
  if(today > end) el.innerHTML = `<div class="cd-done">${tl("旅程已結束")}</div>`;
  else if(today >= start) el.innerHTML = `<div class="cd-done">${tl("旅行中・第 {0} 天", Math.round((today - start) / DAY) + 1)}</div>`;
  else {
    const n = Math.round((start - today) / DAY);
    el.innerHTML = n === 1 ? `<div class="cd-done">${tl("明天出發")}</div>` : `<div class="cd-done">${tl("還有 {0} 天出發", `<b class="cd-big">${n}</b>`)}</div>`;
  }
})();

// JPY→TWD exchange rate badge, always visible (no tap needed). Frankfurter
// (ECB data) doesn't carry TWD at all, so this tries ExchangeRate-API's
// open-access endpoint first (free, keyless, no signup), then two more
// free fallbacks if that's unreachable.
(function tripForex(){
  const el = document.getElementById("forexBadge");
  if(!el) return;
  el.innerHTML = '<span class="spinner"></span>' + tl("讀取中…");

  // three independent free, keyless providers, tried in order — different
  // response shapes, so each has its own parser
  const sources = [
    { url:"https://open.er-api.com/v6/latest/JPY",
      parse:(data)=> data && data.rates && data.rates.TWD },
    { url:"https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/jpy.json",
      parse:(data)=> data && data.jpy && data.jpy.twd },
    { url:"https://latest.currency-api.pages.dev/v1/currencies/jpy.json",
      parse:(data)=> data && data.jpy && data.jpy.twd }
  ];

  function fetchWithTimeout(url, ms){
    const controller = new AbortController();
    const timer = setTimeout(()=> controller.abort(), ms);
    return fetch(url, { signal: controller.signal }).finally(()=> clearTimeout(timer));
  }

  function tryFetch(i){
    if(i >= sources.length){
      el.innerHTML = tl("匯率讀取失敗");
      return;
    }
    fetchWithTimeout(sources[i].url, 6000)
      .then(r=>{ if(!r.ok) throw new Error("bad response"); return r.json(); })
      .then(data=>{
        const rate = sources[i].parse(data);
        if(!rate) throw new Error("no rate");
        const twd1 = rate.toFixed(3);
        window.tripJpyTwd = rate; if(window.fillDayTwd) window.fillDayTwd();
        el.innerHTML = '<span class="cd-forex-jpy">¥1</span><span class="cd-forex-eq">=</span><span class="cd-forex-twd">NT$' + twd1 + '</span>';
      })
      .catch(()=> tryFetch(i+1));
  }
  tryFetch(0);
})();

// Header parallax: the hero header's background layer drifts slightly
// slower than the page as you scroll, giving it a subtle sense of depth.
// Looks for an element with id="heroBg" — if the page doesn't have one,
// this quietly does nothing. Throttled to one update per animation frame.
(function heroParallax(){
  const bg = document.getElementById("heroBg");
  const hero = document.getElementById("heroHeader");
  if(!bg || !hero) return;
  let ticking = false;
  function apply(){
    const rect = hero.getBoundingClientRect();
    if(rect.bottom > 0){
      const offset = Math.max(0, -rect.top) * 0.35;
      bg.style.transform = "translateY(" + offset + "px)";
    }
    ticking = false;
  }
  window.addEventListener("scroll", ()=>{
    if(!ticking){
      requestAnimationFrame(apply);
      ticking = true;
    }
  }, { passive:true });
  apply();
})();

// Light/dark theme toggle. Remembers the choice (localStorage) and falls
// back to the visitor's OS preference the first time. Adds a small
// floating button (top-right) to switch — no HTML markup needed on
// either page, this creates it itself.
(function themeToggle(){
  // one light/dark setting for the whole system (Splitbill, the group home, every trip)
  const KEY = "splitbill-theme";

  // the theme is already applied synchronously by an inline <script> at the
  // top of <head> (before first paint, to avoid a flash of the wrong theme)
  // — this just reads that current value and wires up the toggle button
  function getPreferred(){
    const applied = document.documentElement.getAttribute("data-theme");
    if(applied === "dark" || applied === "light") return applied;
    try{
      const saved = localStorage.getItem(KEY);
      if(saved === "dark" || saved === "light") return saved;
    }catch(e){}
    return (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
  }

  let current = getPreferred();
  document.documentElement.setAttribute("data-theme", current);
  const label = ()=> current === "dark" ? tl("淺色模式") : tl("深色模式");
  // the menu button (built later) calls this; a saved choice wins over the phone's setting from then on
  window.toggleTripTheme = ()=>{
    current = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", current);
    try{ localStorage.setItem(KEY, current); }catch(e){}
    document.querySelectorAll('[data-act="theme"] .lbl').forEach(el=> el.textContent = current === "dark" ? tl("淺色") : tl("深色"));
  };
  window.tripThemeLabel = label;
  // no saved choice: follow the phone when it switches
  if(window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", (e)=>{
    try{ if(localStorage.getItem(KEY)) return; }catch(err){}
    current = e.matches ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", current);
    document.querySelectorAll('[data-act="theme"] .lbl').forEach(el=> el.textContent = current === "dark" ? tl("淺色") : tl("深色"));
  });
})();

function hasInfo(info){
  if(!info) return false;
  const txt = (v)=> String(v || "").replace(/<[^>]*>/g, "").trim();
  return !!(txt(info.intro) || txt(info.tip) || txt(info.souvenir) || txt(info.coupon) || (info.links && info.links.length));
}
const attr = (v)=> String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function renderRow(item, est){
  if(item.type==="section"){
    return `<div class="section-label">${item.label}</div>`;
  }
  if(item.type==="note"){
    return `<div class="row"><div class="note">${item.text}</div></div>`;
  }
  if(item.type==="activity"){
    const ic = (TAG[item.tag]||{icon:"・"}).icon;
    const mapUrl = item.map ? (MAP_URL_OVERRIDE[item.map] || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.map)}`) : "";
    const mapLink = mapUrl ? `<a class="maplink" href="${mapUrl}" target="_blank" rel="noopener">${SB_ICON.pin}${tl("地圖")}</a>` : "";
    const info = item.map && hasInfo(INFO[item.map]) ? INFO[item.map] : null;
    const detail = info ? `<div class="activity-detail">
        ${info.intro ? `<p>${info.intro}</p>` : ""}
        ${info.tip ? `<p class="tip">${info.tip}</p>` : ""}
        ${info.souvenir ? `<p class="souvenir">${info.souvenir}</p>` : ""}
        ${info.coupon ? `<p class="souvenir">${info.coupon}　<a href="${TRIP.couponFile}" target="_blank" rel="noopener" download class="pack-link">${tl("下載優惠券PDF")}</a></p>` : ""}
        ${info.links ? `<p class="info-links">${info.links.map(l=>`<a href="${l.url}" target="_blank" rel="noopener" class="pack-link">🔗 ${l.label} →</a>`).join("")}</p>` : ""}
      </div>` : "";
    const clickable = info ? " clickable" : "";
    const chevron = info ? `<span class="chevron" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span>` : "";
    const when = item.time ? `<span class="time">${item.time}</span>` : est ? `<span class="time est" title="${attr(tl("約 {0}", est))}">${tl("約 {0}", est)}</span>` : "";
    return `<div class="row${item.time || est ? " has-time" : ""}">
      <span class="dot" style="background:var(--accent)"></span>
      <div class="activity${clickable}"${item.map ? ` data-map="${String(item.map).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"` : ""}>
        <div class="activity-head">
          <span class="ic">${ic}</span>
          <div class="txt">${when}<span class="tt">${item.text}</span></div>
        </div>
        ${mapLink || chevron ? `<div class="act-foot">${mapLink}${chevron}</div>` : ""}
        ${detail}
      </div>
    </div>`;
  }
  // transit
  const m = MODE[item.mode] || MODE.rail;
  const chips = [];
  if(item.price) chips.push(`<span class="chip price">${item.price}</span>`);
  if(item.transfer) chips.push(`<span class="chip transfer">${item.transfer}</span>`);
  const timeFrom = item.ft ? `<span class="time">${item.ft}</span>` : "";
  const timeTo = item.tt ? `<span class="time">${item.tt}</span>` : "";
  const gmapsUrl = (name)=> MAP_URL_OVERRIDE[name] || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`;
  const fromLink = `<a class="stop-link" href="${gmapsUrl(item.from)}" target="_blank" rel="noopener">${item.from}</a>`;
  const toLink = `<a class="stop-link" href="${gmapsUrl(item.to)}" target="_blank" rel="noopener">${item.to}</a>`;
  const yen = fareYen(item.price);
  return `<div class="row row-transit" data-from="${attr(item.from)}" data-to="${attr(item.to)}" data-ft="${attr(item.ft)}" data-tt="${attr(item.tt)}" data-mode="${attr(tl(m.label))}" data-lo="${yen ? yen[0] : ""}" data-hi="${yen ? yen[1] : ""}">
    <span class="dot" style="border-color:${m.color}"></span>
    <div class="transit">
      <div class="leg">
        <span class="stop">${fromLink}${timeFrom? " "+timeFrom : ""}</span>
        <span class="mid"><span class="mode-tag" style="--mc:${m.color}">${tl(m.label)}</span></span>
        <span class="stop right">${toLink}${timeTo? " "+timeTo : ""}</span>
      </div>
      <div class="meta">
        <span class="chip line-tag" style="--mc:${m.color}">${item.line}</span>
        ${chips.join("")}
      </div>
    </div>
  </div>`;
}
// yen in a fare: "¥600", "850円", "410-470円", "約¥6,000-8,000/趟"; nothing else counts
function fareYen(s){
  s = String(s || "").replace(/,/g, "");
  if(!/[¥円]/.test(s)) return null;
  const r = s.match(/(\d+)\s*[-–~〜]\s*(\d+)/);
  if(r) return [Number(r[1]), Number(r[2])];
  const m = s.match(/\d+/);
  return m ? [Number(m[0]), Number(m[0])] : null;
}
const fmtNum = (n)=> Math.round(n).toLocaleString("en-US");
function daySummary(day){
  let lo = 0, hi = 0, fares = 0, stops = 0;
  const times = [];
  day.items.forEach(it=>{
    if(it.type === "activity"){ stops++; (String(it.time || "").match(/\d{1,2}:\d{2}/g) || []).forEach(t=> times.push(t)); }
    else if(it.type === "transit"){
      [it.ft, it.tt].forEach(t=>{ if(t) times.push(t); });
      const y = fareYen(it.price);
      if(y){ lo += y[0]; hi += y[1]; fares++; }
    }
  });
  const parts = [];
  if(stops) parts.push(`<span>${tl("{0} 個行程", `<b>${stops}</b>`)}</span>`);
  if(times.length > 1 && times[0] !== times[times.length - 1]) parts.push(`<span class="tnum">${times[0]}–${times[times.length - 1]}</span>`);
  if(fares) parts.push(`<span class="ds-yen" data-lo="${lo}" data-hi="${hi}">${tl("交通")} <b class="tnum">¥${fmtNum(lo)}${hi > lo ? "–" + fmtNum(hi) : ""}</b><em class="ds-twd tnum"></em></span>`);
  return parts.length ? `<div class="day-sum">${parts.join("")}</div>` : "";
}
window.fillDayTwd = ()=>{
  const r = window.tripJpyTwd; if(!r) return;
  document.querySelectorAll(".ds-yen").forEach(el=>{
    const lo = Number(el.dataset.lo) * r, hi = Number(el.dataset.hi) * r;
    el.querySelector(".ds-twd").textContent = `≈ NT$${fmtNum(lo)}${hi - lo >= 1 ? "–" + fmtNum(hi) : ""}`;
  });
};
function buildPage(day, idx){
  // a stop with no time of its own shows when the leg before it gets there
  const rows = day.items.map((it, k)=>{
    let est = "";
    if(it.type === "activity" && !it.time){
      for(let j = k - 1; j >= 0; j--){
        const p = day.items[j];
        if(p.type === "transit"){ est = p.tt || ""; break; }
        if(p.type === "activity") break;
      }
    }
    return renderRow(it, est);
  }).join("");
  const hotelChip = day.hotel ? `<button type="button" class="hotel-info" data-goto="contacts">${tl("住宿：{0}", day.hotel)} ›</button>` : "";
  return `<section class="day-page" id="day-${idx}">
    <div class="day-head">
      <div class="dnum mono">${String(idx+1).padStart(2,"0")}</div>
      <div class="dmeta">
        <div class="ddate">${day.date}</div>
        <div class="dtitle">${day.theme}</div>
        ${hotelChip}
      </div>
      ${TRIP.sun ? `<div class="sun-info" id="sun-${idx}">${SB_ICON.sun} ${tl("讀取中…")}</div>` : ""}
      <div class="wxd" id="wxd-${idx}" hidden></div>
    </div>
    ${dayStops(day).length >= 2 ? `<div class="daymap-wrap">
      <div class="daymap-label">${tl("今日移動路線")}</div>
      <div class="daymap-box"><div class="daymap" id="daymap-${idx}"></div><button type="button" class="daymap-grow" aria-expanded="false" aria-controls="daymap-${idx}"><span>${tl("放大地圖")}</span></button></div>
      ${daySummary(day)}
    </div>` : `<div class="daymap-wrap no-map">${daySummary(day)}</div>`}
    <div class="timeline">${rows || `<p class="day-empty">${tl("這一天還沒有安排。")}</p>`}</div>
    <div class="day-end">
      ${day.hotel && !String((day.items[day.items.length - 1] || {}).text || "").includes(day.hotel) ? `<button type="button" class="de-hotel" data-goto="contacts"><span class="de-k">${tl("今晚住")}</span><b>${day.hotel}</b></button>` : ""}
      ${days[idx + 1] ? `<button type="button" class="de-next" data-goto="${idx + 1}"><span class="de-k">${tl("下一天")} · DAY ${String(idx + 2).padStart(2, "0")}</span><b>${days[idx + 1].theme}</b><span class="de-arr" aria-hidden="true">›</span></button>` : `<p class="de-last">${tl("行程最後一天")}</p>`}
    </div>
  </section>`;
}

// ---- Packing checklist ----
const packWords = (s)=> String(s || "").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
function buildPackingPage(){
  const groups = PACKING.map((g, gi)=>`
    <div class="pack-group">
      <div class="pack-cat">${g.cat}</div>
      ${g.items.map((it,ii)=>{
        const id = "p-"+gi+"-"+ii;
        // ticks are kept by the item's words (items can be added, moved or renamed on the web); data-old is the
        // position key used before 2026-12, moved over once by initPacking
        const key = ("t:" + packWords(g.cat) + "|" + packWords(it)).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
        return `<label class="pack-item" for="${id}">
          <input type="checkbox" id="${id}" data-key="${key}" data-old="${id}">
          <span class="pack-text">${it}</span>
        </label>`;
      }).join("")}
    </div>`).join("");

  return `<section class="day-page" id="page-packing">
    <div class="day-head">
      <div class="dnum mono">🧳</div>
      <div class="dmeta">
        <div class="ddate">PACKING LIST</div>
        <div class="dtitle">${tl("行李清單")}</div>
      </div>
    </div>
    <div class="pack-progress">
      <div class="pack-bar"><div class="pack-fill" id="packFill"></div></div>
      <div class="pack-count mono" id="packCount">0 / 0</div>
      <button class="pack-reset" id="packReset">${tl("全部清空")}</button>
    </div>
    ${groups}
  </section>`;
}

// ---- Weather ----
// drawing, reading and wording live in weather.js, loaded the first time they are needed
const WX_JS = document.currentScript && document.currentScript.src ? new URL("weather.js", document.currentScript.src).href : "../engine/weather.js";
let wxJob = null;
function needWx(){
  if(window.TripWx) return Promise.resolve();
  return wxJob = wxJob || new Promise((ok, no)=>{
    const s = document.createElement("script");
    s.src = WX_JS; s.onload = ()=> ok(); s.onerror = ()=>{ wxJob = null; s.remove(); no(new Error("weather.js")); };
    document.head.appendChild(s);
  });
}
const WX_REACH = 16;   // the forecast covers today and the 15 days after it
const wxRecent = (el)=> Date.now() - Number(el.dataset.at || 0) < 18e5;   // asked within the last half hour
const daysFromToday = (date)=>{ const t = new Date(); t.setHours(0, 0, 0, 0); return date ? Math.round((date - t) / 864e5) : NaN; };
function buildWeatherPage(){
  const cityBlocks = WEATHER_CITIES.map(c=>`
    <div class="wx-city">
      <div class="wx-city-head"><b>${c.name}</b><span class="wx-now" id="wxnow-${c.key}"></span></div>
      <div class="wx-body" id="wx-${c.key}">
        <div class="wx-loading"><span class="spinner"></span>${tl("讀取天氣資料中…")}</div>
      </div>
    </div>`).join("");

  return `<section class="day-page" id="page-weather">
    <div class="day-head">
      <div class="dnum mono">🌤</div>
      <div class="dmeta">
        <div class="ddate">WEATHER</div>
        <div class="dtitle">${tl("天氣預報")}</div>
      </div>
    </div>
    <p class="wx-note">${TRIP.weatherNote}<span class="wx-legend" id="wxLegend"></span></p>
    ${cityBlocks}
  </section>`;
}
const wxState = {};   // city key → { current, fresh, days }
let wxPicked = null;  // the day being looked at, the same one for every city
const tripIsos = ()=> new Set(days.map((_, i)=> tripDayDate(i)).filter(Boolean).map(TripWx.isoOf));
// ten days at a time: from today, or moved along so that the days of the trip are in view
function wxTen(list){
  const trip = tripIsos(), n = Math.min(10, list.length), on = list.map((d, i)=> trip.has(d.iso) ? i : -1).filter((i)=> i >= 0);
  return !on.length || on[on.length - 1] < n ? list.slice(0, n) : list.slice(Math.min(on[0], list.length - n), Math.min(on[0], list.length - n) + n);
}
function drawWxDay(key){
  const el = document.getElementById("wx-" + key), state = wxState[key], d = state && (state.days.find((x)=> x.iso === wxPicked) || state.days[0]);
  if(!el || !d) return;
  el.querySelector(".wx-day").innerHTML = `${TripWx.big(d)}<p class="wx-tip"><b>${TripWx.dateName(d.date)}</b> ${TripWx.join(TripWx.advice(d))}</p>`;
  el.querySelectorAll(".wx-d").forEach((b)=> b.setAttribute("aria-pressed", String(b.dataset.iso === d.iso)));
  TripWx.watch(el);
}
function drawWxCity(key){
  const el = document.getElementById("wx-" + key), state = wxState[key], ten = wxTen(state.days), trip = tripIsos(), now = state.current;
  if(!ten.some((d)=> d.iso === wxPicked)) wxPicked = (trip.has(ten[0].iso) ? ten[0] : ten.find((d)=> trip.has(d.iso)) || ten[0]).iso;
  el.innerHTML = `<div class="wx-day"></div><div class="wx-days" role="group" aria-label="${tl("選一天")}">${ten.map((d, i)=>{
    const label = !i || d.date.getDate() === 1 ? `${d.date.getMonth() + 1}/${d.date.getDate()}` : d.date.getDate();
    return `<button type="button" class="wx-d${trip.has(d.iso) ? " is-trip" : ""}" data-iso="${d.iso}" aria-pressed="false" aria-label="${TripWx.dateName(d.date)} ${TripWx.name(d.code)} ${tl("最高 {0}°，最低 {1}°", d.hi, d.lo)}"><span class="wx-dn">${label}</span><span class="wx-pane">${TripWx.pane(d)}</span><b>${d.hi}°</b><span class="wx-lo">${d.lo}°</span></button>`;
  }).join("")}</div>`;
  if(now) document.getElementById("wxnow-" + key).textContent = [state.fresh ? tl("現在 {0}°", Math.round(now.temperature_2m)) : tl("{0} 時 {1}°", Number(now.time.slice(11, 13)), Math.round(now.temperature_2m)), TripWx.name(now.weather_code), tl("濕度 {0}%", now.relative_humidity_2m)].join(TRIP_LANG === "en" ? " · " : "・");
  drawWxDay(key);
}
// a tap on a day shows that day in every city, and the row stays where the finger is
function pickWxDay(b){
  const y = b.getBoundingClientRect().top;
  wxPicked = b.dataset.iso;
  Object.keys(wxState).forEach(drawWxDay);
  const moved = b.getBoundingClientRect().top - y;
  if(Math.abs(moved) > 1) window.scrollBy(0, moved);
}
function wxLegend(){
  const el = document.getElementById("wxLegend"); if(!el) return;
  const at = days.map((_, i)=> daysFromToday(tripDayDate(i))), pick = tl("點一天就看那天。"), first = tripDayDate(0);
  if(at.some((n)=> n >= 0 && n < WX_REACH)) el.innerHTML = `<b>${tl("有顏色的日期")}</b>${tl("是行程的日子。")}${pick}`;
  else if(at[0] >= WX_REACH){ first.setDate(first.getDate() - WX_REACH + 1); el.textContent = tl("{0} 起看得到行程第一天的天氣。", `${first.getMonth() + 1}/${first.getDate()}`) + pick; }
  else el.textContent = pick;
}
async function loadWeather(){
  wxLegend();
  const fail = (el)=>{ el.innerHTML = `<div class="wx-error">${tl("天氣資料載入失敗，請確認網路連線後重新整理頁面。")}</div>`; };
  await Promise.all(WEATHER_CITIES.map(async (c)=>{
    const el = document.getElementById("wx-" + c.key);
    if(!el || wxRecent(el)) return;
    el.dataset.at = Date.now();
    try{ await needWx(); wxState[c.key] = await TripWx.load(c.lat, c.lng); drawWxCity(c.key); }
    catch(err){ delete el.dataset.at; if(!wxState[c.key]) fail(el); }
  }));
}

/* ---------- the weather of one day, as a thin strip under its heading ----------
   Only when the forecast already reaches that day. Asked for where the day is spent: the stop in the middle of
   the others (so an airport at either end does not count), or the trip's weather city when one is close by. */
const kmApart = (a, b)=> Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos(a.lat * Math.PI / 180));
function dayWxPlace(idx){
  const stops = dayStops(days[idx]), cities = WEATHER_CITIES.filter((c)=> Number.isFinite(c.lat) && Number.isFinite(c.lng));
  if(!stops.length) return cities.length === 1 ? cities[0] : null;
  let best = null, least = Infinity;
  stops.forEach((s)=>{ const far = stops.reduce((n, o)=> n + kmApart(s, o), 0); if(far < least || (far === least && idx === 0)){ least = far; best = s; } });
  const near = cities.slice().sort((a, b)=> kmApart(a, best) - kmApart(b, best))[0];
  return near && kmApart(near, best) <= 25 ? near : best;
}
async function loadDayWeather(idx){
  const box = document.getElementById("wxd-" + idx), date = tripDayDate(idx), n = daysFromToday(date);
  if(!box || wxRecent(box) || !(n >= 0 && n < WX_REACH)) return;
  const at = dayWxPlace(idx); if(!at) return;
  box.dataset.at = Date.now(); box.hidden = false;   // keeps its height while loading, so the page does not jump
  let d = null;
  try{ await needWx(); const iso = TripWx.isoOf(date); d = (await TripWx.load(at.lat, at.lng)).days.find((x)=> x.iso === iso); }catch(err){}
  if(!d){ delete box.dataset.at; box.hidden = !box.firstElementChild; return; }
  const [first, ...more] = TripWx.advice(d);
  box.innerHTML = `<button type="button" class="wxd-row" aria-expanded="false" aria-controls="wxd-more-${idx}"><span class="wxd-pic">${TripWx.scene(d, true)}</span><span class="wxd-tx"><b>${first}</b><span>${d.hi}° / ${d.lo}°${d.pop == null ? "" : (TRIP_LANG === "en" ? " · " : "・") + tl("降雨 {0}%", d.pop)}</span></span><span class="wxd-arr" aria-hidden="true"></span></button>
    <div class="wxd-more" id="wxd-more-${idx}" hidden>${TripWx.big(d)}${more.length ? `<p class="wxd-say">${TripWx.join(more)}</p>` : ""}<p>${tl("{0}的預報", at.name)}</p></div>`;
  TripWx.watch(box);
}
function openWxStrip(b){
  const open = b.getAttribute("aria-expanded") !== "true";
  b.setAttribute("aria-expanded", String(open));
  b.nextElementSibling.hidden = !open;
}
function buildNav(){
  const dayTabs = days.map((d,i)=>`
    <button class="daytab${i===0?" active":""}" data-page="${i}">
      <span class="num">DAY ${String(i+1).padStart(2,"0")}</span>
      <span class="lbl">${d.theme}</span>
    </button>`).join("");
  return `<div class="daytabs-scroll">${dayTabs}</div>`;
}
function buildUtilBar(){
  // each page: icon, name, and a short status line (filled in by refreshMenuStatus when the menu opens)
  const item = (page, icon, label, extra = "")=> `<button class="util-btn" data-page="${page}"${extra}><span class="u-ic">${SB_ICON[icon]}</span><span class="u-tx"><span class="u-l">${label}</span><span class="u-s" data-sub="${page}"></span></span></button>`;
  const tool = (act, icon, label)=> `<button class="util-btn util-act" data-act="${act}">${SB_ICON[icon]}<span class="lbl">${label}</span></button>`;
  return `
    <div class="util-grp" role="presentation">${tl("行程")}</div>
    ${item("days", "days", tl("每日行程"), ' style="grid-column:1 / -1"')}
    ${item("flights", "plane", tl("航班"))}
    ${item("contacts", "bed", tl("住宿與聯絡"))}
    <div class="util-grp" role="presentation">${tl("出發前")}</div>
    ${item("packing", "checklist", tl("行李清單"))}
    ${item("weather", "cloud", tl("天氣"))}
    <div class="util-grp" role="presentation">${tl("在當地")}</div>
    ${TRIP.food ? item("food", "food", tl("美食地圖")) : ""}
    ${item("driving", "car", tl("租車自駕"))}
    ${item("quake", "quake", tl("地震"))}
    <a class="util-btn" href="/splitbill/summary.html"><span class="u-ic">${SB_ICON.coins}</span><span class="u-tx"><span class="u-l">${tl("旅費分帳")}</span></span></a>
    <div class="util-grp" role="presentation">${tl("工具")}</div>
    <div class="util-tools">
      ${tool("print", "print", tl("列印"))}
      ${tool("ics", "calendar", tl("行事曆"))}
      ${tool("theme", "moon", document.documentElement.getAttribute("data-theme") === "dark" ? tl("淺色") : tl("深色"))}
      <button class="util-btn util-act" data-act="lang" aria-label="${tl("語言")}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg><span class="lbl">${{ "zh-Hant": "中文", ja: "日本語", en: "English" }[TRIP_LANG]}</span></button>
    </div>`;
}
// the status line under each menu item, read fresh every time the menu opens
function refreshMenuStatus(){
  const set = (page, text)=>{ const el = document.querySelector(`[data-sub="${page}"]`); if(el) el.textContent = text || ""; };
  const t = todayIndex(), d = Number(lastDayPage);
  set("days", t >= 0 ? `${tl("今天")} DAY ${String(t + 1).padStart(2, "0")}・${days[t].theme}` : `DAY ${String(d + 1).padStart(2, "0")}・${days[d] ? days[d].theme : ""}`);
  // next flight still ahead (dates come from the labels, times are local)
  let flight = "";
  if(typeof FLIGHTS !== "undefined"){
    const dep = new Date(TRIP.departISO), now = new Date();
    const list = FLIGHTS.flatMap(fd=> (fd.entries || []).map(f=>{
      const m = String(fd.date).match(/(\d+)\/(\d+)/), hm = String(f.dep || "").match(/(\d{1,2}):(\d{2})/);
      if(!m || !hm) return null;
      let y = dep.getFullYear(); if(Number(m[1]) < dep.getMonth() + 1) y += 1;
      return { at: new Date(y, Number(m[1]) - 1, Number(m[2]), Number(hm[1]), Number(hm[2])), f, label: `${m[1]}/${m[2]}` };
    })).filter(Boolean).sort((a, b)=> a.at - b.at);
    const next = list.find(x=> x.at > now);
    flight = !list.length ? tl("尚未訂票") : next ? tl("下一班 {0}", `${next.label} ${next.f.flight} ${next.f.dep}`) : tl("航班都已結束");
  }
  set("flights", flight);
  const tonight = t >= 0 && days[t].hotel ? days[t].hotel : "";
  set("contacts", tonight ? tl("今晚：{0}", tonight) : (typeof LODGING !== "undefined" && LODGING.length ? tl("{0} 間住宿", LODGING.length) : ""));
  const boxes = document.querySelectorAll("#page-packing input[type=checkbox]");
  const done = document.querySelectorAll("#page-packing input[type=checkbox]:checked").length;
  set("packing", boxes.length ? tl("{0} / {1} 完成", done, boxes.length) : "");
  const pk = document.querySelector('[data-page="packing"] .u-tx');
  if(pk && boxes.length){
    let bar = pk.querySelector(".u-bar");
    if(!bar){ bar = document.createElement("span"); bar.className = "u-bar"; bar.innerHTML = "<i></i>"; pk.appendChild(bar); }
    bar.firstChild.style.width = Math.round(done / boxes.length * 100) + "%";
  }
  const c0 = typeof WEATHER_CITIES !== "undefined" ? WEATHER_CITIES[0] : null, w = c0 && wxState[c0.key];
  set("weather", w && w.current ? `${c0.name.split(/[／\/]/)[0]} ${Math.round(w.current.temperature_2m)}°・${TripWx.name(w.current.weather_code)}` : (typeof WEATHER_CITIES !== "undefined" ? `${WEATHER_CITIES.length} 個城市` : ""));
  set("food", TRIP.food ? tl("{0}美食・伴手禮", TRIP.food.city || "") : "");
  set("driving", tl("取還車・注意事項"));
  set("quake", tl("最近的地震"));
}
function buildFoodPage(){
  const areaBlocks = FOOD_AREAS.map((a,ai)=>{
    const rows = a.items.map((it)=>{
      const gmapsUrl = it.url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(it.name + " " + a.area + " " + TRIP.food.city)}`;
      return `<a class="food-item" href="${gmapsUrl}" target="_blank" rel="noopener">
        <span class="food-name">${it.name}</span>
        <span class="food-type">${it.type}</span>
        <span class="food-pin">${SB_ICON.pin}</span>
      </a>`;
    }).join("");
    return `<div class="food-area">
      <button type="button" class="food-area-head" data-area="${ai}">
        <span class="food-area-name">${a.area}</span>
        <span class="food-area-count mono">${a.items.length}</span>
        <span class="chevron">▾</span>
      </button>
      <div class="food-area-list" id="food-area-${ai}">
        <div class="food-area-items">${rows}</div>
      </div>
    </div>`;
  }).join("");

  // souvenir tab is built from the same INFO{} data already used for each
  // activity's expandable card, so it never drifts out of sync with the itinerary
  const souvenirEntries = Object.entries(INFO).filter(([,v])=>v.souvenir);
  const souvenirRows = souvenirEntries.map(([key,v],i)=>{
    const mapId = `souv-map-${i}`;
    const text = v.souvenir.replace(/^🛍\s*伴手禮：/, "");
    return `<div class="food-item-wrap">
      <button type="button" class="souvenir-item" data-coord-key="${key.replace(/"/g,'&quot;')}" data-map-id="${mapId}" data-name="${key.replace(/"/g,'&quot;')}">
        <span class="souvenir-place">${key}</span>
        <span class="souvenir-text">${text}</span>
        <span class="food-pin">${SB_ICON.pin}</span>
      </button>
      <div class="food-map-slot" id="${mapId}"></div>
    </div>`;
  }).join("");

  return `<section class="day-page" id="page-food">
    <div class="day-head">
      <div class="dnum mono">🍜</div>
      <div class="dmeta">
        <div class="ddate">FOOD &amp; SHOPPING</div>
        <div class="dtitle">${tl("美食・伴手禮")}</div>
      </div>
    </div>
    <div class="food-tabs">
      <button type="button" class="food-tab active" data-tab="eat">${tl("美食")}</button>
      <button type="button" class="food-tab" data-tab="buy">${tl("伴手禮")}</button>
    </div>
    <div class="food-tab-panel active" id="foodTabEat">
      <p class="wx-note">依地區整理的美食口袋名單，人在附近時可以點開對應區域看看，點餐廳名字會直接開 Google Maps 導航／查詳細資訊。</p>
      ${areaBlocks}
    </div>
    <div class="food-tab-panel" id="foodTabBuy">
      <p class="wx-note">這份清單是從行程裡每個景點卡片的「🛍 伴手禮」欄位自動彙整的，跟行程本身同步，不用另外維護。點地點名稱可以展開地圖看它在哪。</p>
      ${souvenirRows}
    </div>
  </section>`;
}
function buildContactsPage(){
  const contactRows = CONTACTS.map(c=>`
    <div class="contact-row">
      <div class="contact-name">${c.name}</div>
      <a class="contact-phone" href="tel:${c.phone.replace(/-/g,"")}">${c.phone}</a>
      <button type="button" class="addr-copy-mini" data-val="${c.phone}" aria-label="複製 ${c.name} 的電話">${SB_ICON.copy}</button>
      ${c.fb ? `<a class="fb-icon" href="${c.fb}" target="_blank" rel="noopener" title="${c.name} 的 Facebook">f</a>` : ""}
    </div>`).join("");

  const lodgingRows = LODGING.map(l=>`
    <div class="lodging-card">
      <div class="lodging-city">${l.city}</div>
      <div class="lodging-name">${l.name}</div>
      <div class="addr-line"><span class="addr-v">${l.addrJa || l.addr}</span><button type="button" class="addr-copy-mini" data-val="${l.addrJa || l.addr}" aria-label="複製 ${l.name} 的地址">${SB_ICON.copy}</button></div>
      ${l.checkin || l.checkout ? `<div class="lodging-times">${l.checkin ? tl("入住 {0}", l.checkin) : ""}${l.checkin && l.checkout ? "・" : ""}${l.checkout ? tl("退房 {0}", l.checkout) : ""}</div>` : ""}
      ${l.tel ? `<a class="lodging-tel" href="tel:${l.tel.replace(/[^\d+]/g, "")}">${l.tel}</a>` : ""}
      <button type="button" class="show-driver" data-name="${l.name}" data-addr="${l.addrJa || l.addr}">${tl("給司機看")}</button>
      <a class="maplink" href="${MAP_URL_OVERRIDE[l.addr] || ('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(l.addr))}" target="_blank" rel="noopener">${SB_ICON.pin}地圖</a>
    </div>`).join("");

  // trips in the cloud keep phone numbers for group members only (cloud.js says when they're held back)
  const locked = !contactRows && window.TRIP_CLOUD && window.TRIP_CLOUD.contactsLocked;
  const people = `<div class="section-label">${tl("團員聯絡方式")}</div>
      ${contactRows ? `<div class="contact-block">${contactRows}</div>`
        : locked ? `<div class="contacts-locked">${SB_ICON.lock}<p>${tl("團員的電話只有群組成員看得到。")}</p><button type="button" class="gate-btn" id="contactsUnlock">登入後查看</button></div>`
        : `<div class="empty-note">${tl("還沒有團員聯絡資訊。")}</div>`}`;
  const gate = TRIP.contactsGate;

  return `<section class="day-page" id="page-contacts">
    <div class="day-head">
      <div class="dnum mono">📇</div>
      <div class="dmeta">
        <div class="ddate">CONTACTS</div>
        <div class="dtitle">${tl("住宿與聯絡")}</div>
      </div>
    </div>
    ${gate ? `
    <div class="gate-wrap" id="contactsGate">
      <div class="gate-q">${SB_ICON.lock}${gate.question.replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, "")}</div>
      <div class="gate-row">
        <input type="text" id="gateInput" class="gate-input" placeholder="${tl("輸入答案")}" aria-label="${tl("輸入答案")}" autocomplete="off">
        <button type="button" id="gateSubmit" class="gate-btn">${tl("解鎖")}</button>
      </div>
      <div class="gate-msg" id="gateMsg"></div>
    </div>

    <div class="gate-content" id="contactsContent" style="display:none">
      ${people}
    </div>` : people}

    <div class="section-label">${tl("住宿")}</div>
    ${lodgingRows || `<div class="empty-note">${tl("住宿還沒訂好，訂好後會出現在這裡。")}</div>`}
  </section>`;
}
function buildFlightsPage(){
  const totalPax = FLIGHTS.reduce((sum,d)=> sum + d.entries.reduce((s,e)=>s+(e.pax||0),0), 0);
  const cards = FLIGHTS.map(d=>`
    <div class="flight-day">
      <div class="flight-day-head">
        <span class="flight-date">${d.date}</span>
        <span class="flight-note">${d.note}</span>
      </div>
      ${d.entries.length ? d.entries.map(e=>`
        <div class="flight-item">
          <div class="flight-item-top">
            <div class="flight-no">${e.flight}</div>
            <div class="flight-airline">${e.airline}・${e.aircraft}</div>
            ${e.pax ? `<div class="flight-pax">${SB_ICON.person}× ${e.pax}</div>` : ""}
          </div>
          <div class="flight-route">
            <div class="flight-leg">
              <span class="flight-time mono">${e.dep}<span class="flight-tz">${e.depTz}</span></span>
              <div class="flight-airport">${e.from}</div>
            </div>
            <div class="flight-arrow"><span class="plane">✈︎</span></div>
            <div class="flight-leg right">
              <span class="flight-time mono">${e.arr}<span class="flight-tz">${e.arrTz}</span></span>
              <div class="flight-airport">${e.to}</div>
            </div>
          </div>
          <a class="flight-link" href="${e.link}" target="_blank" rel="noopener">${tl("查詢航班動態／時刻表 →")}</a>
        </div>`).join("") : `<div class="flight-pending">${d.pending || tl("尚未訂票")}</div>`}
    </div>`).join("");

  return `<section class="day-page" id="page-flights">
    <div class="day-head">
      <div class="dnum mono">✈️</div>
      <div class="dmeta">
        <div class="ddate">FLIGHT INFO</div>
        <div class="dtitle">${tl("航班資訊")}</div>
      </div>
    </div>
    <p class="wx-note">${typeof TRIP.flightsNote === "function" ? TRIP.flightsNote(totalPax) : TRIP.flightsNote}</p>
    ${cards}
  </section>`;
}
function buildQuakePage(){
  return `<section class="day-page" id="page-quake">
    <div class="day-head">
      <div class="dnum mono">🌏</div>
      <div class="dmeta">
        <div class="ddate">EARTHQUAKE INFO</div>
        <div class="dtitle">${TRIP.quake.title}</div>
      </div>
    </div>
    <p class="wx-note">${TRIP.quake.note}</p>
    <div class="daymap-wrap">
      <div class="daymap-label">${TRIP.quake.mapLabel}</div>
      <div class="daymap" id="quake-map">
        <div class="wx-loading"><span class="spinner"></span>${tl("讀取地震資訊中…")}</div>
      </div>
    </div>
    <div class="section-label">${tl("詳細列表（依時間近到遠）")}</div>
    <div id="quake-list"></div>
  </section>`;
}
const SHINDO_MAP = {
  10:"震度1", 20:"震度2", 30:"震度3", 40:"震度4",
  45:"震度5弱", 50:"震度5強", 55:"震度6弱", 60:"震度6強", 70:"震度7"
};
function shindoColor(scale){
  if(scale >= 55) return "#7A1F1F"; // 震度6弱以上
  if(scale >= 45) return "#A13D2C"; // 震度5弱・5強
  if(scale >= 30) return TRIP.colors.shindo3; // 震度3・4
  return TRIP.colors.shindo1; // 震度1・2
}
function formatQuakeTime(t){
  // P2P quake API time format: "2026/08/05 12:34:56.789" — show "08/05<br>12:34"
  const m = String(t).match(/^\d{4}\/(\d{2}\/\d{2}) (\d{2}:\d{2})/);
  return m ? `${m[1]}<br>${m[2]}` : t;
}
async function loadQuakes(){
  const mapEl = document.getElementById("quake-map");
  if(!mapEl || mapEl.dataset.loaded) return;
  mapEl.dataset.loaded = "1";
  try{
    const res = await fetch("https://api.p2pquake.net/v2/history?codes=551&limit=100");
    if(!res.ok) throw new Error("fetch failed");
    const data = await res.json();

    // Kyushu bounding box (mainland Kyushu + nearby offshore epicenters)
    const inKyushu = (hp)=> hp && typeof hp.latitude==="number" && typeof hp.longitude==="number"
      && hp.latitude >= TRIP.quake.bbox.latMin && hp.latitude <= TRIP.quake.bbox.latMax
      && hp.longitude >= TRIP.quake.bbox.lngMin && hp.longitude <= TRIP.quake.bbox.lngMax;

    const valid = data.filter(q => inKyushu(q.earthquake.hypocenter));
    valid.sort((a,b)=> new Date(b.earthquake.time) - new Date(a.earthquake.time)); // most recent first

    const listEl = document.getElementById("quake-list");
    if(listEl){
      if(!valid.length){
        document.querySelector("#page-quake .wx-loading")?.remove();
        listEl.innerHTML = `<div class="quake-empty">近期${TRIP.quake.region}沒有偵測到地震資訊。</div>`;
      } else {
        document.querySelector("#page-quake .wx-loading")?.remove();
        listEl.innerHTML = valid.map((q,i)=>{
          const eq = q.earthquake;
          const hp = eq.hypocenter;
          const color = shindoColor(eq.maxScale);
          const shindo = SHINDO_MAP[eq.maxScale] || "—";
          const tsunami = eq.domesticTsunami && eq.domesticTsunami!=="None" && eq.domesticTsunami!=="Unknown"
            ? `<span class="quake-tsunami">⚠ 有海嘯資訊</span>` : "";
          return `<div class="quake-item" data-idx="${i}" style="--quake-c:${color}">
            <div class="quake-item-time mono">${formatQuakeTime(eq.time)}</div>
            <div class="quake-item-body">
              <div class="quake-item-place">${hp.name}</div>
              <div class="quake-item-meta">最大<span class="quake-item-shindo">${shindo}</span>・M${hp.magnitude}・深度${hp.depth}km ${tsunami}</div>
            </div>
          </div>`;
        }).join("");
      }
    }

    const map = L.map(mapEl, {
      scrollWheelZoom:true, doubleClickZoom:true, touchZoom:true,
      boxZoom:true, keyboard:true, zoomControl:true
    }).setView(TRIP.quake.center, 7);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      subdomains: 'abc', maxZoom: 19, crossOrigin: ''
    }).addTo(map);

    if(!valid.length){
      return; // no recent Kyushu quakes — just show the base map
    }

    const latlngs = [];
    const quakeMarkers = [];
    valid.forEach(q=>{
      const eq = q.earthquake;
      const hp = eq.hypocenter;
      const color = shindoColor(eq.maxScale);
      const radius = 6 + Math.max(0, (Number(hp.magnitude)||3) - 3) * 3;
      const shindo = SHINDO_MAP[eq.maxScale] || "—";
      const tsunami = eq.domesticTsunami && eq.domesticTsunami!=="None" && eq.domesticTsunami!=="Unknown"
        ? `<br><span class="quake-tsunami">⚠ 有海嘯資訊</span>` : "";
      const marker = L.circleMarker([hp.latitude, hp.longitude], {
        radius, color, fillColor:color, fillOpacity:0.55, weight:2
      }).addTo(map).bindPopup(
        `<span class="day-popup">${hp.name}<br>最大${shindo}・M${hp.magnitude}，深度${hp.depth}km<br>${eq.time}${tsunami}</span>`
      );
      quakeMarkers.push(marker);
      latlngs.push([hp.latitude, hp.longitude]);
    });
    if(latlngs.length > 1) map.fitBounds(latlngs, {padding:[24,24]});

    // clicking a list entry pans the map to that quake's marker and opens its popup
    if(listEl){
      listEl.addEventListener("click", (e)=>{
        const item = e.target.closest(".quake-item");
        if(!item) return;
        const idx = Number(item.dataset.idx);
        const marker = quakeMarkers[idx];
        if(!marker) return;
        map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 9), { duration:0.6 });
        setTimeout(()=> marker.openPopup(), 620);
        document.querySelectorAll(".quake-item.selected").forEach(el=>el.classList.remove("selected"));
        item.classList.add("selected");
      });
    }
  }catch(err){
    mapEl.innerHTML = `<div class="wx-error">${tl("地震資料載入失敗，請確認網路連線後重新整理頁面。")}</div>`;
  }
}
// a small line above the title: where and how long (TRIP.eyebrow overrides the key)
(function heroEyebrow(){
  const h = document.querySelector("header.hero");
  if(h && !h.hasAttribute("data-eyebrow")) h.setAttribute("data-eyebrow", (TRIP.eyebrow || TRIP.key) + " · " + days.length + " days");
})();
const main = document.getElementById("main");
// 記住每一頁是用什麼畫出來的：別人改了行程時，只重畫有變的那幾天（window.TRIP_REFRESH）
const otherPages = ()=> buildContactsPage() + buildFlightsPage() + buildDrivingPage() + buildWeatherPage() + buildQuakePage() + (TRIP.food ? buildFoodPage() : "") + buildPackingPage();
let builtDays = days.map(buildPage), builtOther = otherPages(), builtNav = days.map((d)=> d.date + "|" + d.theme).join("\n");
main.innerHTML = builtDays.join("") + builtOther;
document.getElementById("dayNav").innerHTML = buildNav();
document.getElementById("utilBar").innerHTML = buildUtilBar();
// one top bar: the menu button names where you are and opens every page;
// beside it sit the date tabs on day pages, or a way back to them elsewhere
(function topBar(){
  const nav = document.getElementById("dayNav"), util = document.getElementById("utilBar"), home = document.querySelector(".home-link");
  const bar = document.createElement("div");
  bar.className = "sb-top";
  bar.innerHTML = `<a class="sb-home" href="/group/index.html" aria-label="${tl("回群組首頁")}"><svg class="sb-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg><span class="sb-home-lbl">${tl("群組")}</span></a><button type="button" class="sb-menu-btn" aria-label="${tl("選單")}" aria-expanded="false" aria-controls="utilBar"><svg class="sb-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg><span class="sb-menu-lbl">${tl("選單")}</span></button><div class="sb-daypick"><button type="button" class="sb-step" data-step="-1" aria-label="前一天">‹</button><button type="button" class="sb-day-cur" aria-expanded="false" aria-controls="dayNav"><span class="sb-day-num"></span><span class="sb-day-lbl"></span></button><button type="button" class="sb-step" data-step="1" aria-label="後一天">›</button></div><button type="button" class="sb-back" hidden></button>`;
  document.body.prepend(bar);
  bar.after(util);
  util.after(nav);
  util.hidden = true; nav.hidden = true;
  // 回群組首頁：放在頂列最左邊；選單裡那一顆也改成回群組首頁
  if(home){ home.href = "/group/index.html"; home.textContent = tl("← 回群組首頁"); (util.querySelector(".util-tools") || util).appendChild(home); }
  const btn = bar.querySelector(".sb-menu-btn"), cur = bar.querySelector(".sb-day-cur");
  // two dropdowns share the space under the bar; opening one closes the other
  const panels = [[util, btn], [nav, cur]];
  const setOpen = (panel)=>{
    panels.forEach(([p, b])=>{ const open = p === panel; p.hidden = !open; b.setAttribute("aria-expanded", String(open)); });
    document.documentElement.classList.toggle("menu-open", !!panel);
    if(panel === util){
      refreshMenuStatus();
      // computers: a panel under the menu button, not a full-width sheet
      util.style.left = BOARD_MQ.matches ? Math.round(btn.getBoundingClientRect().left) + "px" : "";
      (util.querySelector(".util-btn.active") || util.querySelector(".util-btn"))?.focus({preventScroll: true});
    }
  };
  // arrow keys move through the menu
  util.addEventListener("keydown", (e)=>{
    if(!["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    const items = [...util.querySelectorAll(".util-btn, .home-link")];
    const i = items.indexOf(document.activeElement);
    const n = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (i + (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
    items[n]?.focus(); e.preventDefault();
  });
  btn.addEventListener("click", ()=> setOpen(util.hidden ? util : null));
  cur.addEventListener("click", ()=> setOpen(nav.hidden ? nav : null));
  bar.querySelectorAll(".sb-step").forEach(s=> s.addEventListener("click", ()=>{
    const next = Number(lastDayPage) + Number(s.dataset.step);
    if(next >= 0 && next < days.length){ setOpen(null); activatePage(String(next)); }
  }));
  util.addEventListener("click", (e)=>{ if(e.target.closest(".util-btn, .home-link")) setOpen(null); });
  nav.addEventListener("click", (e)=>{ if(e.target.closest(".daytab")) setOpen(null); });
  document.addEventListener("click", (e)=>{ if(!e.target.closest(".sb-top, #utilBar, #dayNav")) setOpen(null); });
  document.addEventListener("keydown", (e)=>{
    if(e.key !== "Escape") return;
    const open = panels.find(([p])=> !p.hidden);
    if(open){ setOpen(null); open[1].focus(); }
  });
  bar.querySelector(".sb-back").addEventListener("click", ()=> activatePage(lastDayPage));
})();

// ---- Scroll reveal for cards ----
const REDUCED_EARLY = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
(function initScrollReveal(){
  const selector = ".row, .pack-item, .contact-row, .flight-item, .drv-block, .sign-card, .lodging-card, .fs-item, .quake-item";
  const els = document.querySelectorAll(selector);
  if(!("IntersectionObserver" in window) || REDUCED_EARLY){
    els.forEach(el=>el.classList.add("revealed"));
    return;
  }
  const observer = new IntersectionObserver((entries)=>{
    entries.forEach(entry=>{
      if(entry.isIntersecting){
        entry.target.classList.add("revealed");
        observer.unobserve(entry.target);
      }
    });
  }, {threshold:0.12, rootMargin:"0px 0px -30px 0px"});
  els.forEach(el=>{
    el.classList.add("reveal");
    observer.observe(el);
  });
})();

// 每一天畫好之後要再整理的：交通收成一行、卡片可以點、複製鈕、拿掉開頭的表情符號。
// 一開始對整頁做一次；即時更新重畫某一天時，對那一天再做一次
const fmtYenRange = (lo, hi)=> "¥" + fmtNum(lo) + (hi > lo ? "–" + fmtNum(hi) : "");
let moveSeq = 0;
function enhance(root){
// a move (its label and the legs under it) reads as one block between two places
root.querySelectorAll(".timeline > .section-label").forEach(label=>{
  if(!label.nextElementSibling || !label.nextElementSibling.classList.contains("row-transit")) return;
  const move = document.createElement("div");
  move.className = "move";
  label.before(move); move.appendChild(label);
  while(move.nextElementSibling && move.nextElementSibling.classList.contains("row-transit")) move.appendChild(move.nextElementSibling);
});
root.querySelectorAll(".timeline > .row-transit").forEach(row=>{
  if(row.parentElement.classList.contains("move")) return;
  const move = document.createElement("div");
  move.className = "move";
  row.before(move); move.appendChild(row);
  while(move.nextElementSibling && move.nextElementSibling.classList.contains("row-transit")) move.appendChild(move.nextElementSibling);
});
root.querySelectorAll(".timeline .move").forEach(move=>{
  const legs = [...move.querySelectorAll(":scope > .row-transit")];
  if(!legs.length) return;
  const a = legs[0].dataset, z = legs[legs.length - 1].dataset;
  const label = move.querySelector(":scope > .section-label");
  const title = label ? label.textContent.trim() : (a.from && z.to ? tl("移動：{0} → {1}", a.from, z.to) : "");
  const modes = [...new Set(legs.map(r=> r.dataset.mode).filter(Boolean))].join("・");
  let lo = 0, hi = 0, priced = 0;
  legs.forEach(r=>{ if(r.dataset.lo){ lo += Number(r.dataset.lo); hi += Number(r.dataset.hi); priced++; } });
  const when = a.ft || z.tt ? `${a.ft || ""}–${z.tt || ""}` : "";
  const body = document.createElement("div");
  body.className = "move-body";
  body.id = "move-" + (++moveSeq);
  if(label) label.classList.add("move-own-label");
  [...move.children].forEach(c=> body.appendChild(c));
  const sum = document.createElement("button");
  sum.type = "button";
  sum.className = "move-sum";
  sum.setAttribute("aria-expanded", "false");
  sum.setAttribute("aria-controls", body.id);
  sum.innerHTML = `<span class="ms-main"><span class="ms-title">${title}</span><span class="ms-meta">${[
      modes ? `<span>${modes}${legs.length > 1 ? " · " + tl("{0} 段", legs.length) : ""}</span>` : "",
      when ? `<span class="tnum">${when}</span>` : "",
      priced ? `<span class="tnum">${fmtYenRange(lo, hi)}${priced < legs.length ? "+" : ""}</span>` : ""].join("")}</span></span><span class="ms-chev" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span>`;
  move.append(sum, body);
  move.classList.add("is-folded");
});
root.querySelectorAll(".activity.clickable").forEach(card=>{
  card.setAttribute("role", "button"); card.tabIndex = 0; card.setAttribute("aria-expanded", "false");
});
// copy buttons written into data.js still carry the clipboard emoji: give them the shared icon and a name
root.querySelectorAll(".addr-copy-mini").forEach(b=>{
  if(b.querySelector(".sb-ic")) return;
  b.innerHTML = SB_ICON.copy;
  if(!b.hasAttribute("aria-label")) b.setAttribute("aria-label", tl("複製 {0}", b.dataset.val || ""));
});
// strip emoji used as icons at the start of headings and notes written in data.js
root.querySelectorAll(".drv-title, .section-label, .souvenir, .activity-detail p, .flight-note").forEach(el=>{
  const first = el.firstChild;
  if(first && first.nodeType === 3) first.textContent = first.textContent.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, "");
});
}
enhance(main);
const setMoveOpen = (move, open)=>{
  move.classList.toggle("is-folded", !open);
  move.querySelector(".move-sum")?.setAttribute("aria-expanded", String(open));
};
main.addEventListener("click", (e)=>{
  const sum = e.target.closest(".move-sum");
  if(!sum) return;
  const move = sum.parentElement;
  move.dataset.touched = "1";
  setMoveOpen(move, move.classList.contains("is-folded"));
});
const toggleCard = (card)=>{ const open = card.classList.toggle("open"); card.setAttribute("aria-expanded", String(open)); };
main.addEventListener("click", (e)=>{
  const wx = e.target.closest(".wx-d, .wxd-row");
  if(wx){ wx.classList.contains("wx-d") ? pickWxDay(wx) : openWxStrip(wx); return; }
  const go = e.target.closest("[data-goto]");
  if(go){ activatePage(go.dataset.goto); return; }
  const drv = e.target.closest(".show-driver");
  if(drv){ showDriver(drv.dataset.name, drv.dataset.addr); return; }
  if(e.target.closest(".maplink")) return; // let the Google Maps link navigate normally
  const placed = e.target.closest(".activity[data-pin]");
  if(placed) showPinFor(placed);
  const card = e.target.closest(".activity.clickable");
  if(!card) return;
  toggleCard(card);
});
main.addEventListener("keydown", (e)=>{
  if(e.key !== "Enter" && e.key !== " ") return;
  const card = e.target.closest(".activity.clickable");
  if(!card || e.target !== card) return;
  e.preventDefault(); toggleCard(card);
});
// big address card for a taxi driver
function showDriver(name, addr){
  const d = document.createElement("dialog");
  d.className = "driver-card";
  d.innerHTML = `<p class="driver-name">${name}</p><p class="driver-addr">${addr}</p><p class="driver-ask" lang="ja">この住所までお願いします</p><button type="button" class="driver-close">關閉</button>`;
  document.body.appendChild(d);
  d.querySelector(".driver-close").onclick = ()=>{ d.close(); d.remove(); };
  d.addEventListener("cancel", ()=> d.remove());
  d.showModal();
}

// ---- Per-day route maps ----
function dayStops(day){
  const stops = [];
  const push = (name)=>{
    const c = COORDS[name];
    if(!c) return;
    const last = stops[stops.length-1];
    if(last){
      const dLat = last.lat - c[0], dLng = last.lng - c[1];
      const closeEnough = Math.sqrt(dLat*dLat + dLng*dLng) < 0.003; // ~300m
      if(last.name===name || closeEnough) return;
    }
    stops.push({name, lat:c[0], lng:c[1]});
  };
  day.items.forEach(item=>{
    if(item.type==="transit"){ push(item.from); push(item.to); }
    else if(item.type==="activity" && item.map){ push(item.map); }
  });
  return stops;
}

// ---- Sunrise / sunset ----
const sunLoaded = {}; // idx -> true once fetched
function dayDateISO(dateLabel){
  // dateLabel looks like "8/18（二）" — pick the next upcoming occurrence of that month/day
  const m = dateLabel.match(/(\d+)\/(\d+)/);
  if(!m) return null;
  const month = Number(m[1]), day = Number(m[2]);
  const now = new Date();
  let year = now.getFullYear();
  const candidate = new Date(year, month-1, day);
  if(candidate < now) year += 1; // that date already passed this year — assume next year's trip
  const mm = String(month).padStart(2,"0");
  const dd = String(day).padStart(2,"0");
  return `${year}-${mm}-${dd}`;
}
async function loadSunTimes(idx){
  if(sunLoaded[idx]) return;
  const el = document.getElementById("sun-"+idx);
  if(!el) return;
  const stops = dayStops(days[idx]);
  const iso = dayDateISO(days[idx].date);
  if(!stops.length || !iso){ el.textContent = ""; return; }
  const { lat, lng } = stops[0];
  try{
    const url = `https://api.sunrise-sunset.org/json?lat=${lat}&lng=${lng}&date=${iso}&formatted=0`;
    const res = await fetch(url);
    if(!res.ok) throw new Error("fetch failed");
    const data = await res.json();
    sunLoaded[idx] = true;
    const fmt = (utcStr)=> new Date(utcStr).toLocaleTimeString("ja-JP", {hour:"2-digit", minute:"2-digit", timeZone:"Asia/Tokyo"});
    el.textContent = `↑${fmt(data.results.sunrise)} ↓${fmt(data.results.sunset)}`;
  }catch(err){
    el.textContent = "";
  }
}
const dayMaps = {}; // idx -> leaflet map instance
const dayPins = {};
// a card was tapped: light its pin and bring it into the middle of the map
function showPinFor(card){
  const page = card.closest('.day-page'), idx = page ? Number(page.id.replace("day-", "")) : -1, pins = dayPins[idx];
  if(!pins || card.dataset.pin == null) return;
  const mk = pins[Number(card.dataset.pin)];
  pins.forEach(p=> p.getElement()?.querySelector(".daypin")?.classList.remove("hot"));
  mk.getElement()?.querySelector(".daypin")?.classList.add("hot");
  const map = dayMaps[idx], r = map.getContainer().getBoundingClientRect();
  if(r.bottom > 0 && r.top < innerHeight) map.panTo(mk.getLatLng(), {animate: !REDUCED_EARLY});
}
// a pin was tapped: scroll to its card and mark it for a moment
function showCardFor(idx, i){
  const card = document.querySelector(`#day-${idx} .activity[data-pin="${i}"]`);
  if(!card) return;
  card.scrollIntoView({block: "center", behavior: REDUCED_EARLY ? "auto" : "smooth"});
  card.classList.remove("flash"); void card.offsetWidth; card.classList.add("flash");
  dayPins[idx].forEach((p, j)=> p.getElement()?.querySelector(".daypin")?.classList.toggle("hot", j === i));
}
// phones start with a short, still map; one tap makes it tall and lets it move, another folds it again
main.addEventListener("click", (e)=>{
  const b = e.target.closest(".daymap-grow"); if(!b) return;
  const wrap = b.closest(".daymap-wrap"), open = wrap.classList.toggle("is-tall");
  b.setAttribute("aria-expanded", String(open));
  b.firstElementChild.textContent = tl(open ? "縮小地圖" : "放大地圖");
});
function buildDayMap(idx){
  if(dayMaps[idx]) { dayMaps[idx].invalidateSize(); return; }
  const el = document.getElementById("daymap-"+idx);
  if(!el) return;
  const stops = dayStops(days[idx]);
  if(stops.length < 2){ el.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--ink-soft);font-size:12px;">（無足夠地點資料）</div>`; return; }

  // when the same spot is revisited later that day, nudge it outward a little
  // so the pin doesn't sit exactly on top of the earlier visit and hide its number
  const seen = {};
  stops.forEach(s=>{
    const key = s.lat.toFixed(4)+","+s.lng.toFixed(4);
    const count = seen[key] || 0;
    seen[key] = count + 1;
    if(count > 0){
      const angle = count * 2.4; // golden-angle-ish spiral
      const radius = 0.0007 * count;
      s.lat += radius * Math.cos(angle);
      s.lng += radius * Math.sin(angle) / Math.cos(s.lat * Math.PI/180);
    }
  });

  const isBranch = !!TRIP.branch && idx >= TRIP.branch.fromDay;
  const color = isBranch ? TRIP.colors.branch : TRIP.colors.route;

  // each stop's own place, before the nudge above, to match the cards against
  const orig = stops.map(s=> COORDS[s.name] || [s.lat, s.lng]);
  const map = L.map(el, {
    scrollWheelZoom:true,
    doubleClickZoom:true,
    touchZoom:true,
    boxZoom:true,
    keyboard:true,
    zoomControl:true
  }).setView([stops[0].lat, stops[0].lng], 11);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    subdomains: 'abc', maxZoom: 19, crossOrigin: ''
  }).addTo(map);

  const latlngs = stops.map(s=>[s.lat,s.lng]);
  const pins = [];

  // arrival pins — all drawn immediately
  stops.forEach((s,i)=>{
    const isStart = i===0, isEnd = i===stops.length-1;
    const ring = isStart ? "0 0 0 3px #2F8F4E, 0 1px 4px rgba(0,0,0,.35)" : isEnd ? "0 0 0 3px #8C7FB0, 0 1px 4px rgba(0,0,0,.35)" : "0 1px 4px rgba(0,0,0,.35)";
    const size = (isStart||isEnd) ? 28 : 24;
    const icon = L.divIcon({
      className:"",
      html:`<div class="daypin" style="background:${color};width:${size}px;height:${size}px;box-shadow:${ring}">${isStart?"起":isEnd?"終":i+1}</div>`,
      iconSize:[size,size], iconAnchor:[size/2,size/2]
    });
    const label = isStart ? `起點：${s.name}` : isEnd ? `終點：${s.name}` : `${i+1}. ${s.name}`;
    const mk = L.marker([s.lat,s.lng], {icon, title: label}).addTo(map).bindPopup(`<span class="day-popup">${label}</span>`);
    mk.on("click", ()=> showCardFor(idx, i));
    pins.push(mk);
  });

  // a card belongs to the nearest pin to its place
  document.querySelectorAll(`#day-${idx} .activity[data-map]`).forEach(card=>{
    const c = COORDS[card.dataset.map]; if(!c) return;
    let best = -1, bd = Infinity;
    orig.forEach((o, j)=>{ const d = (o[0] - c[0]) ** 2 + (o[1] - c[1]) ** 2; if(d < bd){ bd = d; best = j; } });
    if(best >= 0 && bd < 0.0004) card.dataset.pin = best;
  });
  dayPins[idx] = pins;

  // direction arrows at each leg's midpoint — all drawn immediately
  for(let i=0;i<stops.length-1;i++){
    const a = stops[i], b = stops[i+1];
    const midLat = (a.lat+b.lat)/2, midLng = (a.lng+b.lng)/2;
    const angle = Math.atan2(b.lng-a.lng, b.lat-a.lat) * 180/Math.PI;
    const arrowIcon = L.divIcon({
      className:"",
      html:`<div class="dayarrow" style="color:${color};transform:rotate(${angle}deg)">▲</div>`,
      iconSize:[16,16], iconAnchor:[8,8]
    });
    L.marker([midLat,midLng], {icon:arrowIcon, interactive:false}).addTo(map);
  }

  // route line — all drawn immediately (one polyline per leg keeps the
  // per-leg direction arrows lined up, though there's no visual seam)
  for(let i=0;i<stops.length-1;i++){
    const a = stops[i], b = stops[i+1];
    L.polyline([[a.lat,a.lng],[b.lat,b.lng]], {color, weight:3, opacity:0.85}).addTo(map);
  }

  // room for the pins, and for the credit line along the bottom of the short phone map
  const FIT = {paddingTopLeft:[24,18], paddingBottomRight:[24,30], animate:false};
  map.attributionControl.setPrefix(false);
  // fit every stop in view — everything is already drawn, no animation
  map.fitBounds(latlngs, FIT);

  dayMaps[idx] = map;
  // the layout changes size between phone, tablet and computer: redraw and refit when the box does
  if(window.ResizeObserver){
    let w = el.clientWidth, h = el.clientHeight;
    new ResizeObserver(()=>{
      if(!el.clientWidth || (el.clientWidth === w && el.clientHeight === h)) return;
      w = el.clientWidth; h = el.clientHeight;
      map.invalidateSize(); map.fitBounds(latlngs, FIT);
    }).observe(el);
  }
}
const EXTRA_PAGES = ["contacts","flights","driving","weather","quake","packing"].concat(TRIP.food ? ["food"] : []);
const EXTRA_PAGE_META = {
  contacts: {icon:"📇", label:"聯絡資訊"},
  flights:  {icon:"✈️", label:"航班資訊"},
  driving:  {icon:"🚗", label:"租車自駕"},
  weather:  {icon:"🌤", label:"天氣預報"},
  quake:    {icon:"🌏", label:"地震資訊"},
  packing:  {icon:"🧳", label:"行李清單"},
  food:     {icon:"🍜", label:"美食・伴手禮"}
};

// ---- Bottom mobile nav + "more" sheet ----
function buildMoreSheet(){
  const dayGrid = days.map((d,i)=>`
    <div class="more-sheet-day" data-page="${i}" ${TRIP.branch && i>=TRIP.branch.fromDay?'data-branch="b"':""}>
      <div class="n mono">${String(i+1).padStart(2,"0")}</div>
      <div class="t">${d.theme}</div>
    </div>`).join("");
  const itemGrid = EXTRA_PAGES.map(p=>`
    <div class="more-sheet-item" data-page="${p}">
      <span class="msi-icon">${EXTRA_PAGE_META[p].icon}</span>
      <span>${EXTRA_PAGE_META[p].label}</span>
    </div>`).join("") + `
    <a class="more-sheet-item" href="https://jschang0512.github.io/splitbill/" target="_blank" rel="noopener">
      <span class="msi-icon">💰</span>
      <span>${tl("旅費分帳")}</span>
    </a>`;
  document.getElementById("moreSheetDays").innerHTML = dayGrid;
  document.getElementById("moreSheetGrid").innerHTML = itemGrid;
}
function openMoreSheet(){ document.getElementById("moreSheet").classList.add("open"); }
function closeMoreSheet(){ document.getElementById("moreSheet").classList.remove("open"); }

// drag the handle down to dismiss the sheet, like a native bottom sheet
(function initSheetDrag(){
  const panel = document.querySelector(".more-sheet-panel");
  const handle = document.querySelector(".more-sheet-handle");
  if(!panel || !handle) return;
  let startY = 0, dragY = 0, dragging = false;

  function start(y){ dragging = true; startY = y; panel.style.transition = "none"; }
  function move(y){
    if(!dragging) return;
    dragY = Math.max(0, y - startY);
    panel.style.transform = `translateY(${dragY}px)`;
  }
  function end(){
    if(!dragging) return;
    dragging = false;
    panel.style.transition = "transform .25s ease";
    if(dragY > 90){
      panel.style.transform = "translateY(100%)";
      setTimeout(()=>{ closeMoreSheet(); panel.style.transform = ""; }, 200);
    } else {
      panel.style.transform = "";
    }
    dragY = 0;
  }

  handle.addEventListener("touchstart", e=>start(e.touches[0].clientY), {passive:true});
  handle.addEventListener("touchmove", e=>move(e.touches[0].clientY), {passive:true});
  handle.addEventListener("touchend", end);
  handle.addEventListener("mousedown", e=>{
    start(e.clientY);
    const onMove = ev=>move(ev.clientY);
    const onUp = ()=>{ end(); document.removeEventListener("mousemove", onMove); document.removeEventListener("mouseup", onUp); };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  });
})();
document.getElementById("moreSheetClose").addEventListener("click", closeMoreSheet);

// food/buy sub-tabs
document.addEventListener("click", (e)=>{
  const tab = e.target.closest(".food-tab");
  if(!tab) return;
  document.querySelectorAll(".food-tab").forEach(t=>t.classList.remove("active"));
  document.querySelectorAll(".food-tab-panel").forEach(p=>p.classList.remove("active"));
  tab.classList.add("active");
  const panel = document.getElementById(tab.dataset.tab === "eat" ? "foodTabEat" : "foodTabBuy");
  if(panel) panel.classList.add("active");
});

// re-measures an open accordion's max-height after content inside it
// expands, so nothing gets clipped
function resyncFoodAreaHeight(fromEl){
  const list = fromEl.closest(".food-area-list");
  if(list && list.style.maxHeight && list.style.maxHeight !== "0px"){
    list.style.maxHeight = list.scrollHeight + "px";
  }
}
document.addEventListener("click", (e)=>{
  const head = e.target.closest(".food-area-head");
  if(head){
    const list = document.getElementById("food-area-" + head.dataset.area);
    if(!list) return;
    const open = head.classList.toggle("open");
    list.style.maxHeight = open ? (list.scrollHeight + "px") : "0px";
    return;
  }

  const souvBtn = e.target.closest(".souvenir-item");
  if(souvBtn){ toggleSouvenirMap(souvBtn); return; }
});
function toggleSouvenirMap(btn){
  const slot = document.getElementById(btn.dataset.mapId);
  if(!slot) return;
  const isOpen = slot.classList.toggle("open");
  if(!isOpen){ resyncFoodAreaHeight(slot); return; }

  if(!slot.dataset.built){
    slot.dataset.built = "1";
    const coord = COORDS[btn.dataset.coordKey];
    const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(btn.dataset.name)}`;
    if(coord){
      renderInlineMap(slot, coord[0], coord[1], btn.dataset.name, gmapsUrl);
    } else {
      slot.innerHTML = `<div class="food-map-loading">目前沒有這個地點的座標，<a href="${gmapsUrl}" target="_blank" rel="noopener">直接開 Google Maps 查詢 →</a></div>`;
    }
  }
  resyncFoodAreaHeight(slot);
}
function renderInlineMap(slot, lat, lng, label, gmapsUrl){
  slot.innerHTML = `<div class="food-map-canvas"></div><a class="maplink food-map-gmaps" href="${gmapsUrl}" target="_blank" rel="noopener">📍 在 Google Maps 開啟</a>`;
  const canvas = slot.querySelector(".food-map-canvas");
  const map = L.map(canvas, { zoomControl:false, attributionControl:false }).setView([lat,lng], 16);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { subdomains:'abc', maxZoom:19, crossOrigin:'' }).addTo(map);
  L.marker([lat,lng]).addTo(map).bindPopup(label);
}
function updateBottomNav(page, isExtra){
  const numEl = document.getElementById("bnCurrentNum");
  const themeEl = document.getElementById("bnCurrentTheme");
  const prevBtn = document.getElementById("bnPrev");
  const nextBtn = document.getElementById("bnNext");
  if(!numEl) return;
  if(isExtra){
    numEl.textContent = "EXTRA";
    themeEl.textContent = EXTRA_PAGE_META[page].icon + " " + EXTRA_PAGE_META[page].label;
    prevBtn.disabled = true;
    nextBtn.disabled = true;
  } else {
    const idx = Number(page);
    numEl.textContent = "DAY " + String(idx+1).padStart(2,"0");
    themeEl.textContent = days[idx].theme;
    prevBtn.disabled = idx <= 0;
    nextBtn.disabled = idx >= days.length-1;
  }
  document.querySelectorAll(".more-sheet-day").forEach(d=>{
    d.classList.toggle("active", !isExtra && d.dataset.page === page);
  });
}
document.getElementById("bnPrev").addEventListener("click", ()=>{
  const btn = document.querySelector(".daytab.active");
  if(!btn) return;
  const idx = Number(btn.dataset.page);
  if(idx > 0) switchDayWithTransition(String(idx-1), "prev");
});
document.getElementById("bnNext").addEventListener("click", ()=>{
  const btn = document.querySelector(".daytab.active");
  if(!btn) return;
  const idx = Number(btn.dataset.page);
  if(idx < days.length-1) switchDayWithTransition(String(idx+1), "next");
});
document.getElementById("bnCurrent").addEventListener("click", ()=>{ buildMoreSheet(); openMoreSheet(); });
document.getElementById("bnMore").addEventListener("click", ()=>{ buildMoreSheet(); openMoreSheet(); });
document.getElementById("moreSheetBackdrop").addEventListener("click", closeMoreSheet);
document.getElementById("moreSheet").addEventListener("click", (e)=>{
  const dayCard = e.target.closest(".more-sheet-day");
  const itemCard = e.target.closest(".more-sheet-item");
  if(dayCard){ activatePage(dayCard.dataset.page); closeMoreSheet(); }
  else if(itemCard){ activatePage(itemCard.dataset.page); closeMoreSheet(); }
});
const REDUCED = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
let lastDayPage = "0";   // where "每日行程" in the top menu returns to
// computers: the menu opens as a panel under its button
const BOARD_MQ = window.matchMedia ? matchMedia("(min-width: 1024px)") : { matches:false, addEventListener(){} };
// on today's page: fade what is over, mark what comes next
function markNext(idx){
  const page = document.getElementById("day-" + idx);
  if(!page) return;
  page.querySelectorAll(".is-past, .is-next").forEach(r=>r.classList.remove("is-past", "is-next"));
  page.querySelectorAll(".next-pill, .now-line").forEach(p=>p.remove());
  if(idx !== todayIndex()) return;
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
  // most rows carry no time; only legs do. Rows before the latest leg already under way are over,
  // and the first leg still ahead is next.
  const rows = [...page.querySelectorAll(".timeline .row")];
  const timeOf = (r)=>{ const t = (r.querySelector(".time")?.textContent || "").match(/(\d{1,2}):(\d{2})/); return t ? Number(t[1]) * 60 + Number(t[2]) : null; };
  let current = -1, next = -1;
  rows.forEach((r, i)=>{ const m = timeOf(r); if(m === null) return; if(m <= mins) current = i; else if(next < 0) next = i; });
  rows.forEach((r, i)=>{ if(i < current) r.classList.add("is-past"); });
  page.querySelectorAll(".timeline .move").forEach(mv=>{
    const legs = [...mv.querySelectorAll(".row")];
    if(legs.length && legs.every(r=> r.classList.contains("is-past"))) mv.classList.add("is-past");
  });
  if(next < 0) return;
  const row = rows[next], mv = row.closest(".move");
  const at = mv || row;
  at.classList.add("is-next");
  (mv ? mv.querySelector(".move-sum .ms-main") : row).insertAdjacentHTML("afterbegin", `<span class="next-pill">${tl("下一站")}</span>`);
  if(mv && !mv.dataset.touched) setMoveOpen(mv, true);
  const hm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
  if(next > 0) at.insertAdjacentHTML("beforebegin", `<div class="now-line" role="note"><span>${tl("現在 {0}", hm)}</span></div>`);
}
function activatePage(page, {jump=true, dir=null}={}){
  const isExtra = EXTRA_PAGES.includes(page);
  const btn = isExtra ? document.querySelector(`.util-btn[data-page="${page}"]`)
                       : document.querySelector(`.daytab[data-page="${page}"]`);
  const el = (page==="packing") ? document.getElementById("page-packing")
           : (page==="weather") ? document.getElementById("page-weather")
           : (page==="quake") ? document.getElementById("page-quake")
           : (page==="flights") ? document.getElementById("page-flights")
           : (page==="driving") ? document.getElementById("page-driving")
           : (page==="contacts") ? document.getElementById("page-contacts")
           : (page==="food") ? document.getElementById("page-food")
           : document.getElementById("day-"+page);
  if(!btn || !el) return;
  document.querySelectorAll(".daytab").forEach(b=>b.classList.remove("active"));
  document.querySelectorAll(".util-btn").forEach(b=>b.classList.remove("active"));
  document.querySelectorAll(".day-page").forEach(p=>p.classList.remove("active","slide-next","slide-prev","exit-next","exit-prev"));
  btn.classList.add("active");
  el.classList.add("active");
  if(!isExtra){ lastDayPage = String(page); const d = document.querySelector('.util-btn[data-page="days"]'); if(d) d.classList.add("active"); }
  document.querySelectorAll(".daytab, .util-btn").forEach(b=>b.removeAttribute("aria-current"));
  btn.setAttribute("aria-current", "page");
  const menuBtn = isExtra ? btn : document.querySelector('.util-btn[data-page="days"]');
  if(menuBtn) menuBtn.setAttribute("aria-current", "page");
  const pick = document.querySelector(".sb-daypick");
  if(pick){
    pick.hidden = isExtra;
    const d = Number(lastDayPage);
    pick.querySelector(".sb-day-num").textContent = "DAY " + String(d + 1).padStart(2, "0") + (d === todayIndex() ? "・" + tl("今天") : "");
    pick.querySelector(".sb-day-lbl").textContent = days[d] ? days[d].theme : "";
    pick.querySelector('[data-step="-1"]').disabled = d <= 0;
    pick.querySelector('[data-step="1"]').disabled = d >= days.length - 1;
  }
  try{ history.replaceState(null, "", "#" + (isExtra ? page : "day-" + page)); }catch(e){}
  document.documentElement.classList.toggle("hero-off", String(page) !== "0");
  const lbl = document.querySelector(".sb-menu-lbl");
  if(lbl) lbl.textContent = isExtra ? (btn.querySelector(".u-l")?.textContent || btn.textContent).trim() : tl("選單");
  const back = document.querySelector(".sb-back");
  if(back){ back.hidden = !isExtra; back.textContent = tl("‹ 回到 DAY {0}", String(Number(lastDayPage) + 1).padStart(2, "0")); }
  if(!isExtra) markNext(Number(page));
  el.querySelectorAll(".reveal:not(.revealed)").forEach(r=>r.classList.add("revealed"));
  if(dir === "next") el.classList.add("slide-next");
  else if(dir === "prev") el.classList.add("slide-prev");
  updateBottomNav(page, isExtra);

  if(page==="weather") loadWeather();
  else if(page==="quake") loadQuakes();
  else if(!isExtra){ buildDayMap(Number(page)); if(TRIP.sun) loadSunTimes(Number(page)); loadDayWeather(Number(page)); }

  if(jump){
    // land on the page's own heading, just under the fixed menu and the date bar
    const bars = document.querySelector(".sb-top")?.offsetHeight || 0;
    let y = -bars - 8;   // offsetTop ignores the page's entrance bounce transform
    for(let n = el; n; n = n.offsetParent) y += n.offsetTop;
    window.scrollTo({top: Math.max(0, y), behavior: REDUCED ? "auto" : "smooth"});
  }
}

// plays a brief exit animation on the current day page before switching,
// so day-to-day navigation reads as a clear directional slide rather than
// a plain cross-fade
function switchDayWithTransition(newPage, dir){
  const current = document.querySelector(".day-page.active");
  if(current && dir){
    current.classList.add(dir === "next" ? "exit-next" : "exit-prev");
    setTimeout(()=>{ activatePage(newPage, {dir}); }, 160);
  } else {
    activatePage(newPage, {dir});
  }
}
document.getElementById("dayNav").addEventListener("click",(e)=>{
  const btn = e.target.closest(".daytab");
  if(!btn) return;
  activatePage(btn.dataset.page);
});
document.getElementById("utilBar").addEventListener("click",(e)=>{
  const btn = e.target.closest(".util-btn");
  if(!btn || !btn.dataset.page) return;
  activatePage(btn.dataset.page === "days" ? lastDayPage : btn.dataset.page);
});

// ---- Packing list persistence ----
const PACK_KEY = TRIP.key + "-packing-v1";
function loadPackState(){
  try{ return JSON.parse(localStorage.getItem(PACK_KEY)) || {}; }catch(e){ return {}; }
}
function savePackState(state){
  try{ localStorage.setItem(PACK_KEY, JSON.stringify(state)); }catch(e){}
}
function refreshPackProgress(){
  const boxes = document.querySelectorAll("#page-packing input[type=checkbox]");
  const total = boxes.length;
  const checked = document.querySelectorAll("#page-packing input[type=checkbox]:checked").length;
  const fill = document.getElementById("packFill");
  const count = document.getElementById("packCount");
  if(fill) fill.style.width = (total? (checked/total*100) : 0) + "%";
  if(count) count.textContent = checked + " / " + total;
  if(total > 0 && checked === total){
    packCelebrate();
  } else {
    packUncelebrate();
  }
}

// small confetti burst celebrating a fully-packed list — only fires once per
// completion (guarded so re-checking an already-complete list doesn't replay it)
let packCelebrated = false;
// small toast that slides up from the bottom, e.g. after a successful copy
let toastTimer = null;
function undoToast(msg, undo){
  let el = document.getElementById("undoToast");
  if(!el){ el = document.createElement("div"); el.id = "undoToast"; el.className = "app-toast undo-toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.innerHTML = `<span>${msg}</span><button type="button">${tl("復原")}</button>`;
  el.classList.add("show");
  clearTimeout(el._t);
  el.querySelector("button").onclick = ()=>{ undo(); el.classList.remove("show"); };
  el._t = setTimeout(()=> el.classList.remove("show"), 7000);
}
function showToast(msg){
  let el = document.getElementById("appToast");
  if(!el){
    el = document.createElement("div");
    el.id = "appToast";
    el.className = "app-toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>{ el.classList.remove("show"); }, 1600);
}
function fireConfetti(originYPercent){
  const colors = TRIP.colors.confetti;
  const container = document.createElement("div");
  container.className = "pack-confetti";
  for(let i=0;i<28;i++){
    const bit = document.createElement("span");
    bit.style.left = (45 + Math.random()*10) + "%";
    bit.style.top = (originYPercent || 35) + "%";
    bit.style.background = colors[i % colors.length];
    bit.style.animationDelay = (Math.random()*0.15) + "s";
    bit.style.setProperty("--dx", (Math.random()*220-110) + "px");
    bit.style.setProperty("--rot", (Math.random()*520-260) + "deg");
    container.appendChild(bit);
  }
  document.body.appendChild(container);
  setTimeout(()=>{ container.remove(); }, 1600);
}
function packCelebrate(){
  if(packCelebrated) return;
  packCelebrated = true;
  fireConfetti(35);
}
function packUncelebrate(){ packCelebrated = false; }
(function initContactsGate(){
  const gate = document.getElementById("contactsGate");
  const content = document.getElementById("contactsContent");
  const input = document.getElementById("gateInput");
  const btn = document.getElementById("gateSubmit");
  const msg = document.getElementById("gateMsg");
  if(!TRIP.contactsGate || !gate || !content || !input || !btn) return;

  const ANSWER = TRIP.contactsGate.answer;

  function unlock(){
    gate.style.display = "none";
    content.style.display = "block";
    content.classList.add("fade-in");
  }

  function tryAnswer(){
    const val = input.value.trim();
    if(val === ANSWER){
      msg.textContent = "✓ " + tl("答對了！");
      msg.classList.add("ok");
      gate.classList.add("gate-success");
      fireConfetti(30);
      setTimeout(unlock, 650);
    } else {
      msg.textContent = tl("不對喔，再想想～");
      msg.classList.remove("ok");
    }
  }
  btn.addEventListener("click", tryAnswer);
  input.addEventListener("keydown", (e)=>{ if(e.key === "Enter") tryAnswer(); });
})();
(function initPacking(){
  const state = loadPackState();
  if(!state.__v2){
    document.querySelectorAll("#page-packing input[type=checkbox]").forEach(box=>{ if(state[box.dataset.old]) state[box.dataset.key] = true; });
    Object.keys(state).forEach(k=>{ if(/^p-\d+-\d+$/.test(k)) delete state[k]; });
    state.__v2 = 1;
    savePackState(state);
  }
  document.querySelectorAll("#page-packing input[type=checkbox]").forEach(box=>{
    const key = box.dataset.key;
    if(state[key]) box.checked = true;
    box.addEventListener("change", ()=>{
      const s = loadPackState();
      s[key] = box.checked;
      savePackState(s);
      const item = box.closest(".pack-item");
      item.classList.toggle("done", box.checked);
      if(box.checked){
        item.classList.remove("just-checked");
        void item.offsetWidth;
        item.classList.add("just-checked");
      }
      refreshPackProgress();
    });
    if(box.checked) box.closest(".pack-item").classList.add("done");
  });
  document.querySelectorAll("#page-packing .pack-link").forEach(a=>{
    a.addEventListener("click", e=>e.stopPropagation());
  });
  document.querySelectorAll(".addr-copy-mini").forEach(btn=>{
    btn.addEventListener("click", (e)=>{
      e.preventDefault();
      e.stopPropagation();
      const text = btn.dataset.val || "";
      const done = ()=>{
        btn.innerHTML = SB_ICON.check;
        btn.classList.add("copied");
        showToast(tl("已複製"));
        setTimeout(()=>{ btn.innerHTML = SB_ICON.copy; btn.classList.remove("copied"); }, 1400);
      };
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).then(done).catch(()=>{
          const ta = document.createElement("textarea");
          ta.value = text; document.body.appendChild(ta); ta.select();
          try{ document.execCommand("copy"); done(); }catch(err){}
          document.body.removeChild(ta);
        });
      } else {
        const ta = document.createElement("textarea");
        ta.value = text; document.body.appendChild(ta); ta.select();
        try{ document.execCommand("copy"); done(); }catch(err){}
        document.body.removeChild(ta);
      }
    });
  });
  refreshPackProgress();
  const resetBtn = document.getElementById("packReset");
  if(resetBtn) resetBtn.addEventListener("click", ()=>{
    const before = loadPackState();
    undoToast(tl("已清空行李清單"), ()=>{
      savePackState(before);
      document.querySelectorAll("#page-packing input[type=checkbox]").forEach(box=>{
        box.checked = !!before[box.dataset.key];
        box.closest(".pack-item").classList.toggle("done", box.checked);
      });
      refreshPackProgress();
    });
    savePackState({ __v2: 1 });
    document.querySelectorAll("#page-packing input[type=checkbox]").forEach(box=>{
      box.checked = false;
      box.closest(".pack-item").classList.remove("done");
    });
    refreshPackProgress();
  });
})();
function pageFromHash(){
  const m = location.hash.match(/day-(\d+)/);
  if(location.hash === "#packing") return "packing";
  if(location.hash === "#weather") return "weather";
  if(location.hash === "#quake") return "quake";
  if(location.hash === "#flights") return "flights";
  if(location.hash === "#driving") return "driving";
  if(location.hash === "#contacts") return "contacts";
  if(TRIP.food && location.hash === "#food") return "food";
  return m ? m[1] : 0;
}
// during the trip, open on today unless a link asks for a page
(function(){
  const t = todayIndex();
  if(t >= 0){
    document.documentElement.classList.add("trip-live");
    const tab = document.querySelector(`.daytab[data-page="${t}"] .num`);
    if(tab) tab.insertAdjacentHTML("beforeend", `<span class="today-dot">${tl("今天")}</span>`);
  }
  const asked = location.hash;
  activatePage(asked ? pageFromHash() : (t >= 0 ? String(t) : 0), {jump:false});
  if(t >= 0 && !asked){
    const line = document.querySelector(`#day-${t} .now-line`);
    if(line) requestAnimationFrame(()=> window.scrollTo({ top: Math.max(0, line.getBoundingClientRect().top + window.scrollY - 140), behavior: "auto" }));
  }
  if(t >= 0) setInterval(()=>{ if(document.getElementById("day-" + t)?.classList.contains("active")) markNext(t); }, 60000);
})();
window.addEventListener("hashchange", ()=> activatePage(pageFromHash()));

/* ---------- 即時更新：別人存了修改，只重畫有變的那幾天 ----------
   cloud.js 先把新資料放進 days / INFO / COORDS…，再呼叫這個。天數、日期或標題變了，或航班、住宿、行李清單這些頁有變，
   就回傳 false，讓 cloud.js 整頁重新載入（那些頁面牽涉到上面的日期列和其他功能，整頁重來比較穩）。 */
window.TRIP_REFRESH = function(){
  const nav = days.map((d)=> d.date + "|" + d.theme).join("\n");
  if(days.length !== builtDays.length || nav !== builtNav || otherPages() !== builtOther) return false;
  const t = todayIndex();
  let changed = 0;
  days.forEach((day, idx)=>{
    const html = buildPage(day, idx);
    if(html === builtDays[idx]) return;
    builtDays[idx] = html;
    const old = document.getElementById("day-" + idx);
    if(!old) return;
    const tpl = document.createElement("template");
    tpl.innerHTML = html.trim();
    const page = tpl.content.firstElementChild;
    page.className = old.className;   // 保留 active 等狀態
    // 原本展開的交通，重畫後照樣展開
    const opened = [...old.querySelectorAll(".move:not(.is-folded) .ms-title")].map((x)=> x.textContent);
    if(dayMaps[idx]){ dayMaps[idx].remove(); delete dayMaps[idx]; delete dayPins[idx]; }
    delete sunLoaded[idx];
    old.replaceWith(page);
    enhance(page);
    page.querySelectorAll(".row, .reveal").forEach((el)=> el.classList.add("revealed"));
    page.querySelectorAll(".move").forEach((mv)=>{ if(opened.includes(mv.querySelector(".ms-title")?.textContent)){ mv.dataset.touched = "1"; setMoveOpen(mv, true); } });
    if(idx === t) markNext(idx);
    if(page.classList.contains("active")){ buildDayMap(idx); if(TRIP.sun) loadSunTimes(idx); loadDayWeather(idx); }
    page.classList.add("just-updated");
    setTimeout(()=> page.classList.remove("just-updated"), 1600);
    changed++;
  });
  return true;
};

/* ---------- menu tools: print, calendar file, dark mode ---------- */
document.getElementById("utilBar").addEventListener("click", (e)=>{
  const b = e.target.closest("[data-act]");
  if(!b) return;
  if(b.dataset.act === "theme") toggleTripTheme();
  else if(b.dataset.act === "print") setTimeout(()=> window.print(), 50);
  else if(b.dataset.act === "ics") downloadICS();
  else if(b.dataset.act === "lang"){
    const order = ["zh-Hant", "ja", "en"];
    try{ localStorage.setItem("splitbill-lang", order[(order.indexOf(TRIP_LANG) + 1) % order.length]); }catch(err){}
    location.reload();
  }
});
// print shows every day: make sure nothing is still waiting to fade in
// and always prints in the light colours, whatever the screen uses
let themeBeforePrint = null;
window.addEventListener("beforeprint", ()=>{
  main.querySelectorAll(".reveal:not(.revealed)").forEach(r=>r.classList.add("revealed"));
  themeBeforePrint = document.documentElement.getAttribute("data-theme");
  document.documentElement.setAttribute("data-theme", "light");
});
window.addEventListener("afterprint", ()=>{ if(themeBeforePrint) document.documentElement.setAttribute("data-theme", themeBeforePrint); themeBeforePrint = null; });

// a calendar file: one all-day event per day (the plan in the notes), plus timed stops and flights
function downloadICS(){
  const pad = (n)=> String(n).padStart(2, "0");
  const ymd = (d)=> d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  const utc = (d)=> d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + "T" + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + "00Z";
  const txt = (v)=> String(v || "").replace(/<[^>]+>/g, "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
  const tz = TRIP.tz || "+09:00";   // local times in data.js are the destination's
  const at = (day, hm, off)=>{ const m = String(hm || "").match(/(\d{1,2}):(\d{2})/); if(!day || !m) return null; return new Date(`${day.getFullYear()}-${pad(day.getMonth()+1)}-${pad(day.getDate())}T${pad(m[1])}:${m[2]}:00${off}`); };
  const off = (s)=>{ const m = String(s || "").match(/UTC([+-])(\d{1,2})(?::?(\d{2}))?/); return m ? `${m[1]}${pad(m[2])}:${m[3] || "00"}` : tz; };
  const dateOf = (label)=>{ const dep = new Date(TRIP.departISO), m = String(label || "").match(/(\d+)\/(\d+)/); if(!m) return null; let y = dep.getFullYear(); if(Number(m[1]) < dep.getMonth() + 1) y += 1; return new Date(y, Number(m[1]) - 1, Number(m[2])); };
  const title = (document.querySelector("h1.title")?.textContent || TRIP.key).trim();
  const stamp = utc(new Date());
  const ev = [];
  const push = (uid, lines)=> ev.push(["BEGIN:VEVENT", `UID:${TRIP.key}-${uid}@trip`, `DTSTAMP:${stamp}`, ...lines, "END:VEVENT"]);
  days.forEach((d, i)=>{
    const day = tripDayDate(i); if(!day) return;
    const next = new Date(day); next.setDate(next.getDate() + 1);
    const plan = (d.items || []).map((it)=>
      it.type === "section" ? `【${it.label}】`
      : it.type === "transit" ? `${it.ft || ""} ${it.from} → ${it.tt || ""} ${it.to}${it.line ? "（" + it.line + "）" : ""}`
      : it.type === "activity" ? `${it.time ? it.time + " " : ""}${it.text}`
      : it.type === "note" ? it.text : "").filter(Boolean);
    push(`day${i}`, [`DTSTART;VALUE=DATE:${ymd(day)}`, `DTEND;VALUE=DATE:${ymd(next)}`, `SUMMARY:${txt(`DAY ${i + 1}｜${d.theme}`)}`,
      `DESCRIPTION:${txt([d.route, d.hotel ? "住宿：" + d.hotel : "", "", ...plan].filter((x, k)=> x || k === 2).join("\n"))}`, "TRANSP:TRANSPARENT"]);
    (d.items || []).forEach((it, k)=>{
      if(it.type !== "activity" || !it.time) return;
      const start = at(day, it.time, tz); if(!start) return;
      push(`day${i}-${k}`, [`DTSTART:${utc(start)}`, `DTEND:${utc(new Date(start.getTime() + 3600000))}`, `SUMMARY:${txt(it.text)}`, ...(it.map ? [`LOCATION:${txt(it.map)}`] : [])]);
    });
  });
  (typeof FLIGHTS !== "undefined" ? FLIGHTS : []).forEach((fd, i)=> (fd.entries || []).forEach((f, k)=>{
    const day = dateOf(fd.date); const dep = at(day, f.dep, off(f.depTz)); if(!dep) return;
    let arr = at(day, f.arr, off(f.arrTz)); if(arr && arr <= dep) arr = new Date(arr.getTime() + 86400000);
    push(`flight${i}-${k}`, [`DTSTART:${utc(dep)}`, `DTEND:${utc(arr || new Date(dep.getTime() + 7200000))}`, `SUMMARY:${txt(`✈ ${f.flight} ${f.from.split("・")[0]} → ${f.to.split("・")[0]}`)}`,
      `DESCRIPTION:${txt(`${f.airline}・${f.aircraft || ""}\n${f.from} → ${f.to}${f.link ? "\n" + f.link : ""}`)}`, `LOCATION:${txt(f.from)}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:航班", "TRIGGER:-PT3H", "END:VALARM"]);
  }));
  // lines longer than 75 bytes are folded (RFC 5545)
  const fold = (line)=>{ const out = []; let cur = "", bytes = 0; for(const ch of line){ const b = new TextEncoder().encode(ch).length; if(bytes + b > 73){ out.push(cur); cur = " "; bytes = 1; } cur += ch; bytes += b; } out.push(cur); return out.join("\r\n"); };
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//trip//schedule//ZH", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${txt(title)}`, ...ev.flat(), "END:VCALENDAR"].map(fold).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], {type: "text/calendar;charset=utf-8"}));
  a.download = `${TRIP.key}-trip.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=> URL.revokeObjectURL(a.href), 4000);
  showToast(tl("已下載行事曆檔（{0} 個事件），打開即可加入行事曆", ev.length));
}

/* ---------- offline: keep the pages, data and viewed map tiles on the phone ---------- */
if("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")){
  navigator.serviceWorker?.register("../sw.js", {scope: "../"}).catch(()=>{});
}
(function offlineBadge(){
  const b = document.createElement("div");
  b.className = "offline-badge"; b.hidden = navigator.onLine !== false; b.setAttribute("role", "status");
  b.textContent = tl("離線中：顯示上次存下的行程");
  document.body.appendChild(b);
  window.addEventListener("offline", ()=> b.hidden = false);
  window.addEventListener("online", ()=> b.hidden = true);
})();

// swipe left/right anywhere on the page to switch days (not just via the
// bottom nav) — ignored while touching a Leaflet map, so map panning still
// works normally, and ignored when the gesture is mostly vertical (scrolling)
(function initSwipeDays(){
  const target = document.getElementById("main");
  if(!target) return;
  let startX = 0, startY = 0, tracking = false;

  target.addEventListener("touchstart", (e)=>{
    if(e.target.closest(".leaflet-container")) { tracking = false; return; }
    if(e.touches.length !== 1) { tracking = false; return; }
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    tracking = true;
  }, { passive:true });

  target.addEventListener("touchend", (e)=>{
    if(!tracking) return;
    tracking = false;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if(Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return; // not a clear horizontal swipe

    const activeTab = document.querySelector(".daytab.active");
    if(!activeTab) return; // only switch days while on a day page, not an extra page
    const idx = Number(activeTab.dataset.page);
    if(dx < 0 && idx < days.length - 1) switchDayWithTransition(String(idx + 1), "next");      // swipe left → next day
    else if(dx > 0 && idx > 0) switchDayWithTransition(String(idx - 1), "prev");                // swipe right → previous day
    else if(dx < 0 || dx > 0) shakeBoundary();  // swiped further but already at the first/last day
  }, { passive:true });
})();

// shakes the current day page briefly to signal "you're at the first/last day"
function shakeBoundary(){
  const current = document.querySelector(".day-page.active");
  if(!current) return;
  current.classList.remove("shake-boundary");
  void current.offsetWidth;
  current.classList.add("shake-boundary");
}
