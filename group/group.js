/* group.js — 群組首頁（/group/）：登入以後看到的第一頁。
   登入、註冊、忘記密碼、選或建立群組都交給 Splitbill 共用的 auth.js（這支先載入，
   設好 window.SB_AUTH_PAGE，auth.js 登入完成後呼叫 onSignedIn）。
   這裡負責：切換群組、成員頭像、分帳餘額、旅遊行程（新增、封存、刪除），
   還有把上次看到的內容存在這台裝置，下次打開先顯示、再更新。
   顯示的文字一律用 textContent。 */
(function(){
  const $ = (id)=> document.getElementById(id);
  const T = (k, v)=> (typeof t === "function" ? t(k, v) : k);
  function h(tag, attrs, ...kids){
    const el = document.createElement(tag);
    if(attrs) Object.entries(attrs).forEach(([k, v])=>{
      if(v == null || v === false) return;
      if(k === "text") el.textContent = v; else if(k === "html") el.innerHTML = v; else el.setAttribute(k, v);
    });
    kids.flat().forEach((k)=>{ if(k != null && k !== false) el.append(k); });
    return el;
  }
  const ico = (name)=> h("span", { class: "sb-ico", style: "--ico:var(--ico-" + name + ")", "aria-hidden": "true" });

  /* ---------- 這台裝置上次看到的內容 ---------- */
  const TOKEN_KEY = "sb-ofevarwtqzvzrvhbanmf-auth-token";
  const CACHE_PREFIX = "group-home:";
  function tokenUid(){
    try{ const s = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null"); return s && s.user && s.user.id || null; }catch(e){ return null; }
  }
  function readCache(uid){
    try{ return uid ? JSON.parse(localStorage.getItem(CACHE_PREFIX + uid) || "null") : null; }catch(e){ return null; }
  }
  const snapshot = ()=> JSON.stringify([state.mine, state.active, state.people, state.trips, state.bal]);
  function writeCache(){
    if(!state.uid || state.partial) return;   // 不要把空的存起來
    try{ localStorage.setItem(CACHE_PREFIX + state.uid, JSON.stringify({ mine: state.mine, active: state.active, people: state.people, trips: state.trips, bal: state.bal, polls: state.polls, events: state.events, act: state.act, wish: state.wish, notice: state.notice })); }catch(e){}
  }
  function clearCaches(){
    try{ Object.keys(localStorage).forEach((k)=>{ if(k.startsWith(CACHE_PREFIX)) localStorage.removeItem(k); }); }catch(e){}
  }

  const state = { uid: null, mine: [], active: null, people: [], trips: [], bal: null, polls: [], events: [], act: [], wish: null, notice: null, live: false,
    of: null,         // 上面這些資料是哪個群組的
    partial: false,   // 主要的資料沒讀到，而且沒有舊的可以先留著：不存到這台裝置
    switching: false };
  let sb = null;

  /* ---------- 畫面 ---------- */
  function showHome(on){
    document.documentElement.classList.toggle("g-out", !on);
    $("home").setAttribute("aria-busy", on && !state.live ? "true" : "false");
  }
  function renderAll(){
    $("home").classList.remove("is-skel");
    renderSwitch();
    renderPeople();
    renderNotices();
    renderBalance();
    renderTrips();
    renderPolls();
    renderWish();
    renderActivity();
    // 下一個畫面再量（量寬度會逼瀏覽器先排一次版，跟剛畫好的東西一起排就好）
    cancelAnimationFrame(fitRaf);
    fitRaf = requestAnimationFrame(fitTitles);
  }
  let fitRaf = 0;

  /* 活動與投票：同一張清單，最多 4 列。
     先放等你回的（還沒投的投票、還沒報名的活動，快截止的在前）→ 等別人的投票、你要去的活動（近的在前）→ 剛揭曉的投票。
     活動只列還沒到、還開著報名的（已結算、取消、過了日子的在「全部活動」裡）。 */
  const todayISO = ()=>{ const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  function eventItem(e, meId){
    const G = window.GPoll, h = G.h;
    const regs = e.event_registrations || [];
    const going = regs.filter((r)=> r.status === "going").length;
    const mine = regs.find((r)=> r.member_id === meId);
    const full = e.capacity && going >= e.capacity;
    const expired = e.deadline && e.deadline < todayISO();
    const st = mine && mine.status === "going" ? "in" : !mine && !full && !expired ? "todo" : "other";
    // 還沒報名：日期和報名截止（最要緊）；已報名：日期和地點
    const meta = (st === "todo" ? [G.dayLabel(e.event_date), e.deadline ? T("evp.deadline", { d: G.dayLabel(e.deadline, false) }) : e.location || ""]
      : [st === "in" ? T("events.youreIn") : "", G.dayLabel(e.event_date), e.location || ""]).filter(Boolean).join(" · ");
    const side = st === "todo" ? h("span", { class: "p-go", text: T("evp.signUp") })
      : e.capacity ? G.ring(going, e.capacity)
      : h("span", { class: "g-ev-n", text: T("evp.people", { n: going }) });
    const el = h("li", { class: "p-row-li" },
      h("a", { class: "sbs-row sbs-nav p-row is-" + (st === "todo" ? "todo" : "wait"), href: "/group/events.html?open=" + encodeURIComponent(e.id), "aria-label": e.title + "，" + meta },
        h("span", { class: "sbs-ico", "data-c": "orange", "aria-hidden": "true" }, G.ico("calendar")),
        h("span", { class: "sbs-body" }, h("span", { class: "sbs-title", text: e.title }), h("span", { class: "sbs-hint", text: meta })),
        side));
    const at = Date.parse((st === "todo" && e.deadline ? e.deadline : e.event_date) + "T23:59:00");
    return { rank: st === "todo" ? 0 : 1, at, el, todo: st === "todo" };
  }
  function renderPolls(){
    const G = window.GPoll;
    const gq = state.active ? "&g=" + encodeURIComponent(state.active) : "";
    $("newPollBtn").href = "/group/poll.html?new=1" + gq;
    $("emptyPollBtn").href = "/group/poll.html?new=1" + gq;
    $("pollsAll").href = "/group/poll.html" + (state.active ? "?g=" + encodeURIComponent(state.active) : "");
    if(!G) return;
    const me = state.mine.find((m)=> m.group_id === state.active);
    const today = todayISO();
    const evs = (state.events || []).filter((e)=> e.status === "open" && e.event_date >= today).map((e)=> eventItem(e, me && me.id));
    const polls = (state.polls || []).map((p)=>{
      const st = G.state(p);
      const at = st === "done" ? -Date.parse(p.closed_at || p.created_at) : p.closes_at ? Date.parse(p.closes_at) : Infinity;
      return { rank: st === "todo" ? 0 : st === "wait" ? 1 : 2, at, el: G.row(p, "/group/poll.html?id=" + encodeURIComponent(p.id)), todo: st === "todo" };
    });
    const all = evs.concat(polls).sort((a, b)=> a.rank - b.rank || a.at - b.at);
    const shown = all.slice(0, 4);
    $("polls").replaceChildren(...shown.map((x)=> x.el));
    $("pollBox").hidden = !shown.length;
    $("pollEmpty").hidden = !!shown.length || !state.live;
    $("pollsAll").hidden = !(state.polls || []).length;
    $("pollsAll").textContent = T("poll.all");
  }

  /* 公告：還沒按「收到」的整則攤開（最多 2 則），看過的縮成一行；看過又沒置頂的，一週後就不放首頁。最多 3 則。
     沒有要看的時候只留一行，不佔位子 */
  function renderNotices(){
    const sec = $("noteSec"), line = $("noteLine"), d = state.notice, G = window.GPoll;
    if(!G || !d){ sec.hidden = line.hidden = true; return; }
    const g = state.active ? "g=" + encodeURIComponent(state.active) : "", url = (q)=> "/group/notice.html" + (q || g ? "?" + [q, g].filter(Boolean).join("&") : "");
    const on = G.notice.order(d.notices.filter((n)=> !G.notice.ended(n))), todo = on.filter((n)=> G.notice.todo(n, d.me));
    const big = todo.slice(0, 2), rows = todo.slice(2).concat(on.filter((n)=> !todo.includes(n) && (n.pinned || Date.now() - Date.parse(n.at) < 7 * 86400000))).slice(0, 3 - big.length);
    const any = big.length + rows.length > 0;
    sec.hidden = !any; line.hidden = any;
    line.href = url(d.notices.length ? "" : "new=1");
    $("noteLineT").textContent = d.notices.length ? T("notice.emptyOld", { n: d.notices.length }) : T("notice.empty");
    $("noteAdd").href = url("new=1");
    $("notesAll").href = url(); $("notesAll").hidden = d.notices.length <= big.length + rows.length;
    $("notesAll").textContent = T("notice.all", { n: d.notices.length });
    if(!any){ $("notes").replaceChildren(); return; }
    const who = (n)=> d.members.find((m)=> m.id === n.by), sub = (n)=> [n.pinned ? T("notice.pinned") : "", (who(n) || {}).name || "", ago(n.at)];
    const face = (m)=>{ const nm = (m || {}).name || "?", pic = m && /^https:\/\//.test(m.avatar || "") ? m.avatar : ""; return h("span", { class: "g-act-av", "data-c": tintOf(nm), "aria-hidden": "true" }, pic ? h("img", { src: pic, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : initials(nm)); };
    $("notes").replaceChildren(...big.map((n)=>{
      const got = h("button", { type: "button", class: "btn small n-got", text: T("notice.got") });
      got.addEventListener("click", ()=> gotNotice(n, got));
      return h("article", { class: "n-card is-new", "data-id": n.id },
        h("div", { class: "n-body is-clamped" }, G.linkText(n.body)),
        h("a", { class: "n-full", href: url("open=" + encodeURIComponent(n.id)), hidden: "", text: T("notice.full") }),
        h("div", { class: "n-foot" }, h("a", { class: "n-by", href: url("open=" + encodeURIComponent(n.id)) }, face(who(n)), h("span", { text: sub(n).filter(Boolean).join(" · ") })), got));
    }), ...(rows.length ? [h("div", { class: "sbs-list" }, h("ol", { class: "p-list" }, rows.map((n)=> h("li", { class: "p-row-li" },
      h("a", { class: "sbs-row sbs-nav p-row", href: url("open=" + encodeURIComponent(n.id)) },
        h("span", { class: "sbs-body" }, h("span", { class: "sbs-title", text: n.body.split("\n")[0] }), h("span", { class: "sbs-hint", text: sub(n).concat(G.notice.gotText(n)).filter(Boolean).join(" · ") })),
        h("span", { class: "g-go", "aria-hidden": "true", text: "›" }))))))] : []));
    // 太長的收在 5 行內，下面多一個「看全文」
    $("notes").querySelectorAll(".n-body").forEach((b)=>{ b.nextElementSibling.hidden = b.scrollHeight <= b.clientHeight + 2; });
  }
  async function gotNotice(n, btn){
    btn.disabled = true;
    await ready;
    const { data, error } = await sb.rpc("notice_update", { p_notice: n.id, p_action: "got" });
    if(error || (data !== "OK" && data !== "GONE")){ btn.disabled = false; if(typeof showToast === "function") showToast(T("poll.saveFailed")); return; }
    const d = state.notice;
    if(d && data === "GONE") d.notices = d.notices.filter((x)=> x.id !== n.id);
    else if(d) d.notices.forEach((x)=>{ if(x.id === n.id && !x.got.includes(d.me)) x.got.push(d.me); });
    writeCache();
    renderNotices();
    const next = $("notes").querySelector(".n-got, a") || $("noteLine"); next.focus({ preventScroll: true });
    bell();   // 這則的通知也一起算看過了
  }

  /* 想去清單：幾個地方、最多人想去的是哪個；超過一個才有「抽一個」 */
  function renderWish(){
    const w = state.wish, open = (w && w.wishes || []).filter((x)=> !x.done_at);
    const g = state.active ? "g=" + encodeURIComponent(state.active) : "";
    $("findBtn").href = "/group/search.html" + (g ? "?" + g : "");
    $("wishTile").href = "/group/wish.html" + (g ? "?" + g : "");
    $("wishDraw").href = "/group/wish.html?draw=1" + (g ? "&" + g : "");
    $("wishDraw").hidden = open.length < 2;
    const top = open.slice().sort((a, b)=> b.wants.length - a.wants.length)[0];
    $("wishMain").textContent = open.length ? T("wish.count", { n: open.length }) : T("wish.homeEmpty");
    $("wishSub").textContent = !open.length ? T("wish.homeEmptyHint") : top.wants.length > 1 ? T("wish.homeTop", { name: top.name, n: top.wants.length }) : T("wish.homeLatest", { name: open[0].name });
  }

  /* 最近動態：30 天內誰記帳、還款、開活動、報名、發起投票（group_activity；改行程太瑣碎，不列），先顯示 5 筆 */
  let actOpen = false;
  const WIDE = window.matchMedia("(min-width: 1180px)");
  if(WIDE.addEventListener) WIDE.addEventListener("change", ()=> renderActivity());
  const ago = (iso)=> window.GPoll.ago(iso);
  // 依日期分組：今天、昨天、12/10（四）；今天的照舊寫「幾分鐘前」，之前的寫幾點幾分
  function dayKey(d){ return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate(); }
  function actDay(iso){
    const d = new Date(iso), now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
    if(dayKey(d) === dayKey(now)) return T("act.today");
    if(dayKey(d) === dayKey(y)) return T("act.yesterday");
    return d.toLocaleDateString(document.documentElement.lang || "zh-Hant", { month: "numeric", day: "numeric", weekday: "short" });
  }
  function actTime(iso){
    const d = new Date(iso);
    if(dayKey(d) === dayKey(new Date())) return ago(iso);
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function actMoney(amount, code){
    const c = typeof CURRENCIES !== "undefined" ? CURRENCIES.find((x)=> x.code === code) : null;
    return (c ? c.symbol : (code || "") + " ") + (typeof sbAmt === "function" ? sbAmt(Number(amount) || 0, code) : String(amount));
  }
  function actLine(text, vars){
    // 名字和標題加粗：先把模板切開，再放進去（全部用 textContent）
    const out = [];
    String(text).split(/(\{\w+\})/).forEach((part)=>{
      const k = part.match(/^\{(\w+)\}$/);
      if(k && k[1] in vars) out.push(k[1] === "x" ? vars.x : h("b", { text: vars[k[1]] })); else if(part) out.push(part);
    });
    return out;
  }
  function renderActivity(){
    const list = state.act || [];
    const sec = $("actSec");
    if(!sec) return;
    sec.hidden = !state.live && !list.length;
    const people = new Map((state.people || []).map((p)=> [p.id, p]));
    const nameOf = (id)=>{ const p = people.get(id); return p ? (p.nickname || p.name || "?") : "?"; };
    const enc = encodeURIComponent;
    const few = WIDE.matches ? 8 : 5;   // 寬螢幕放在右邊側欄，位子多，先顯示 8 筆
    const rows = list.slice(0, actOpen ? 12 : few).map((a)=>{
      const who = nameOf(a.who);
      const p = people.get(a.who);
      const vars = { who, x: a.title || "", to: nameOf(a.to) };
      const key = { wish: "act.wish", expense: "act.expense", repay: "act.repay", event: "act.event", join: "act.join", poll: "act.poll" }[a.t];
      if(!key) return null;
      const href = a.t === "expense" ? "/splitbill/currency.html?c=" + enc(a.currency || "TWD") + "&openExpense=" + enc(a.id)
        : a.t === "repay" ? "/splitbill/currency.html?c=" + enc(a.currency || "TWD") + "&openRepayment=" + enc(a.id)
        : a.t === "event" || a.t === "join" ? "/group/events.html?open=" + enc(a.id)
        : a.t === "poll" ? "/group/poll.html?id=" + enc(a.id)
        : a.t === "wish" ? "/group/wish.html?g=" + enc(state.active || "") : null;
      const url = p && typeof p.avatar_url === "string" && /^https:\/\//.test(p.avatar_url) ? p.avatar_url : "";
      const av = h("span", { class: "g-act-av", "data-c": tintOf(who), "aria-hidden": "true" }, url ? h("img", { src: url, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : initials(who));
      const side = h("span", { class: "g-act-side" }, a.amount != null ? h("span", { class: "g-act-amt", text: actMoney(a.amount, a.currency) }) : null, h("time", { datetime: a.at, title: new Date(a.at).toLocaleString(document.documentElement.lang || "zh-Hant"), text: actTime(a.at) }));
      const body = [av, h("span", { class: "g-act-txt" }, ...actLine(T(key), vars)), side];
      const li = h("li", null, href ? h("a", { class: "g-act-row", href }, ...body) : h("div", { class: "g-act-row" }, ...body));
      li.dataset.day = actDay(a.at);
      return li;
    }).filter(Boolean);
    // 換日的地方插一個小標（今天／昨天／日期）
    for(let i = rows.length - 1; i >= 0; i--){
      if(i === 0 || rows[i].dataset.day !== rows[i - 1].dataset.day) rows.splice(i, 0, h("li", { class: "g-act-day", text: rows[i].dataset.day }));
    }
    $("actList").replaceChildren(...(rows.length ? rows : [h("li", { class: "g-empty is-quiet" },
      h("span", { class: "g-empty-ico", "aria-hidden": "true" }, ico("clock")),
      h("span", { class: "g-empty-txt" }, h("b", { text: T("act.empty") }), h("small", { text: T("empty.actText") })))]));
    const more = $("actMore");
    more.hidden = list.length <= few;
    more.textContent = actOpen ? T("act.less") : T("act.more");
    more.setAttribute("aria-expanded", actOpen ? "true" : "false");
  }
  document.addEventListener("click", (e)=>{ if(e.target.closest && e.target.closest("#actMore")){ actOpen = !actOpen; renderActivity(); } });

  // 標題不換行：放不下時先把字縮小（最小到原本的 62%），還是放不下才用「…」
  function fit(el){
    const base = parseFloat(getComputedStyle(el).fontSize) || 16;
    let size = base;
    while(el.scrollWidth > el.clientWidth + 1 && size > base * 0.62){ size -= 1; el.style.fontSize = size + "px"; }
  }
  // 先把每個標題的字級都還原，再一次量完；放得下的（大多數）就不用一個一個量
  function fitTitles(){
    const els = [...document.querySelectorAll(".g-name, .g-feat-title")].filter((el)=> el.isConnected);
    els.forEach((el)=>{ el.style.fontSize = ""; });
    els.filter((el)=> el.scrollWidth > el.clientWidth + 1).forEach(fit);
  }
  let fitTimer = 0;
  window.addEventListener("resize", ()=>{ clearTimeout(fitTimer); fitTimer = setTimeout(fitTitles, 120); });
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(fitTitles);

  const groupName = (m)=> (m && m.groups && m.groups.name) || T("group.unnamed");
  function renderSwitch(){
    const box = $("groupSwitch");
    const cur = state.mine.find((m)=> m.group_id === state.active) || state.mine[0];
    if(state.mine.length < 2){ box.replaceChildren(h("h1", { class: "g-name", text: groupName(cur) })); return; }
    // 自己畫的選單（不用瀏覽器原生的下拉）：每個群組一列，目前這個打勾，最下面可以建立或加入群組
    const btn = h("button", { type: "button", class: "g-pick", "aria-haspopup": "listbox", "aria-expanded": "false", "aria-label": T("group.switch") + "：" + groupName(cur) },
      h("h1", { class: "g-name", text: groupName(cur) }), h("span", { class: "g-chev", "aria-hidden": "true" }));
    const list = h("div", { class: "g-gmenu", role: "listbox", "aria-label": T("group.switch"), hidden: true },
      state.mine.map((m)=>{
        const on = m.group_id === state.active;
        const o = h("button", { type: "button", role: "option", class: "g-gopt" + (on ? " is-on" : ""), "aria-selected": String(on), "data-gid": m.group_id },
          h("span", { class: "g-gdot", "data-c": TINTS[[...groupName(m)].reduce((a, ch)=> a + ch.codePointAt(0), 0) % TINTS.length], text: initials(groupName(m)) }),
          h("span", { class: "g-gname", text: groupName(m) }),
          h("span", { class: "g-gcheck", "aria-hidden": "true" }));
        o.addEventListener("click", ()=>{ close(); if(!on) switchGroup(m.group_id, btn); });
        return o;
      }),
      h("a", { class: "g-gopt g-gadd", href: "/group/settings.html?tab=group" }, h("span", { class: "g-gdot g-gplus", "aria-hidden": "true", text: "+" }), h("span", { class: "g-gname", text: T("group.joinOrCreate") })));
    const close = ()=>{ list.hidden = true; btn.setAttribute("aria-expanded", "false"); };
    btn.addEventListener("click", (e)=>{
      e.stopPropagation();
      const open = list.hidden;
      list.hidden = !open; btn.setAttribute("aria-expanded", String(open));
      if(open) (list.querySelector(".is-on") || list.querySelector(".g-gopt"))?.focus();
    });
    list.addEventListener("keydown", (e)=>{
      const opts = [...list.querySelectorAll(".g-gopt")], i = opts.indexOf(document.activeElement);
      if(e.key === "ArrowDown" || e.key === "ArrowUp"){ e.preventDefault(); opts[(i + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length].focus(); }
      else if(e.key === "Escape"){ close(); btn.focus(); }
    });
    box.replaceChildren(btn, list);
  }

  // 頭像：有照片用照片；沒有的話中文名取前兩個字、英文名取兩個字母，顏色依名字固定
  const TINTS = ["indigo", "blue", "teal", "green", "orange", "pink"];
  function initials(nm){
    const ch = Array.from(nm.trim());
    if(/^[A-Za-z]/.test(nm.trim())){ const w = nm.trim().split(/\s+/); return (w.length > 1 ? w[0][0] + w[1][0] : nm.trim().slice(0, 2)).toUpperCase(); }
    return ch.slice(0, 2).join("");
  }
  function tintOf(nm){ let n = 0; for(const c of nm) n = (n * 31 + c.codePointAt(0)) >>> 0; return TINTS[n % TINTS.length]; }
  function renderPeople(){
    const ul = $("people");
    const real = state.people.filter((p)=> p.user_id);
    const list = real.length ? real : state.people;
    const shown = list.slice(0, 5), more = list.length - shown.length;
    ul.replaceChildren(...shown.map((p)=>{
      const nm = p.nickname || p.name || "?";
      const url = typeof p.avatar_url === "string" && /^https:\/\//.test(p.avatar_url) ? p.avatar_url : "";
      return h("li", { title: nm, "data-c": tintOf(nm) }, url ? h("img", { src: url, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : h("span", { "aria-hidden": "true", text: initials(nm) }));
    }), ...(more > 0 ? [h("li", { class: "more", "aria-hidden": "true", text: "+" + more })] : []));
    const names = list.map((p)=> p.nickname || p.name).filter(Boolean);
    $("peopleCount").textContent = list.length ? T("group.memberCount", { n: list.length }) : "";
    $("crew").setAttribute("aria-label", T("group.members") + "：" + names.join("、"));
    $("crew").hidden = !list.length;
  }

  let shownBal = null;   // 畫面上現在顯示的餘額（幣別 → 數字），用來判斷要不要滾動
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)");
  function roll(node, from, to, fmt, dec){
    if(REDUCED.matches) return;
    const dur = 700, k = Math.pow(10, dec);
    node.textContent = fmt(from);
    let t0 = 0;
    requestAnimationFrame(function step(now){
      if(!t0) t0 = now;
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      node.textContent = fmt(p < 1 ? Math.round((from + (to - from) * e) * k) / k : to);
      if(p < 1 && node.isConnected) requestAnimationFrame(step); else if(!node.isConnected) node.textContent = fmt(to);
    });
  }
  // 分帳餘額：跟 Splitbill 側欄同一個算法（member_balances，自己這一列，每個幣別一個數字）
  function renderBalance(){
    const el = $("balance");
    if(!state.bal){ el.textContent = T("group.splitbill"); return; }
    const cur = typeof CURRENCIES !== "undefined" ? CURRENCIES : [];
    const parts = state.bal.map((r)=>{
      const c = cur.find((x)=> x.code === r.currency);
      const v = Number(r.balance) || 0;
      if(Math.abs(v) < (c && c.decimals === 0 ? 0.5 : 0.005)) return null;
      const fmt = (x)=> (c ? c.symbol : r.currency + " ") + (typeof sbAmt === "function" ? sbAmt(x, r.currency) : x.toFixed(0));
      return { v, amt: fmt(Math.abs(v)), fmt, code: r.currency, dec: c && c.decimals === 0 ? 0 : 2 };
    }).filter(Boolean);
    if(!parts.length){ shownBal = new Map(); el.textContent = T("group.settled"); return; }
    const pos = parts.filter((p)=> p.v > 0), neg = parts.filter((p)=> p.v < 0);
    // 大字：每個幣別一個數字，前面寫「應收／應付」，應收綠色、應付紅色
    const last = shownBal;
    shownBal = new Map(parts.map((p)=> [p.code, p.v]));
    el.replaceChildren(...pos.concat(neg).map((p)=>{
      const n = h("span", { class: "g-amt-n", text: p.amt });
      // 金額變了（同一個幣別、同一邊）：數字從舊的值滾到新的值
      const from = last && last.get(p.code);
      if(from != null && from !== p.v && Math.sign(from) === Math.sign(p.v)) roll(n, Math.abs(from), Math.abs(p.v), p.fmt, p.dec);
      return h("span", { class: p.v > 0 ? "is-pos" : "is-neg" }, h("small", { text: p.v > 0 ? T("group.youGet") : T("group.youOwe") }), n);
    }));
  }

  /* 行程：進行中、即將出發（近的在前）、沒有日期、已結束（近的在前） */
  const DAY = 86400000;
  function parse(d){ if(!d) return null; const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd); }
  function status(tr){
    const s = parse(tr.start_date), e = parse(tr.end_date) || s;
    if(!s) return { rank: 2, text: "" };
    const now = new Date(); const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if(today < s){ const n = Math.round((s - today) / DAY); return { rank: 1, text: n === 1 ? T("group.tomorrow") : T("group.inDays", { n }), soon: n <= 30, left: n }; }
    if(today <= e) return { rank: 0, text: T("group.live", { n: Math.round((today - s) / DAY) + 1 }), live: true, day: Math.round((today - s) / DAY) + 1, total: Math.round((e - s) / DAY) + 1 };
    return { rank: 3, text: T("group.ended") };
  }
  function range(tr){
    const s = parse(tr.start_date), e = parse(tr.end_date);
    if(!s) return "";
    const f = (d, y)=> (y ? d.getFullYear() + "/" : "") + (d.getMonth() + 1) + "/" + d.getDate();
    const thisYear = new Date().getFullYear();
    const y = s.getFullYear() !== thisYear || (e && e.getFullYear() !== s.getFullYear());
    return !e || +e === +s ? f(s, y) : f(s, y) + " – " + f(e, e.getFullYear() !== s.getFullYear());
  }
  const SAFE_PATH = /^\/trip\/([a-z0-9_-]+\/schedule\.html|shared\/schedule\.html\?t=[a-z0-9-]+)$/;
  const isShared = (tr)=> /^\/trip\/shared\/schedule\.html\?t=/.test(tr.path || "");

  function renderTrips(){
    const ol = $("trips");
    if(state.trips === null){ ol.replaceChildren(h("li", { class: "g-none", text: T("group.tripsError") })); $("archived").hidden = true; return; }
    const sorted = state.trips.map((tr)=> ({ tr, s: status(tr) }))
      .sort((a, b)=> a.s.rank - b.s.rank || (a.s.rank === 3 ? (b.tr.start_date || "").localeCompare(a.tr.start_date || "") : (a.tr.start_date || "").localeCompare(b.tr.start_date || "")));
    const open = sorted.filter((x)=> !x.tr.archived_at), shelved = sorted.filter((x)=> x.tr.archived_at);
    // 最上面放大：正在玩的，或下一趟要出發的
    const feat = open.find((x)=> x.s.rank <= 1 && SAFE_PATH.test(x.tr.path || ""));
    renderFeatured(feat);
    const rest = open.filter((x)=> x !== feat);
    renderMemory(sorted);
    ol.replaceChildren(...(rest.length ? rest.map(tripRow) : feat ? [] : [tripsEmpty()]));
    $("tripBox").classList.toggle("is-empty", !rest.length && !!feat);
    // 唯一的一趟已經放在最上面：這區只留一個「＋ 新行程」，不留空標題
    document.querySelector(".g-trips").classList.toggle("is-solo", !rest.length && !!feat && !shelved.length);
    $("archived").hidden = !shelved.length;
    $("archivedTitle").textContent = T("group.archived", { n: shelved.length });
    $("archivedTrips").replaceChildren(...shelved.map(tripRow));
  }
  // 旅行回憶的卡片：剛回來的兩週內，或是往年的今天也在旅行
  const memoryHref = (tr)=> "/group/memory.html?t=" + encodeURIComponent(tr.slug);
  function renderMemory(list){
    const a = $("memCard"), now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let hit = null;
    for(const { tr, s } of list){
      if(s.rank !== 3) continue;
      const st = parse(tr.start_date), en = parse(tr.end_date) || st;
      if(today - en <= 14 * DAY){ hit = { tr, text: T("mem.justBack") }; break; }
      for(let y = 1; y <= 30 && !hit; y++){
        const back = new Date(today.getFullYear() - y, today.getMonth(), today.getDate());
        if(back < st) break;
        if(back <= en) hit = { tr, text: T(y === 1 ? "mem.lastYear" : "mem.yearsAgo", { n: y }) };
      }
    }
    a.hidden = !hit;
    if(!hit) return;
    a.href = memoryHref(hit.tr);
    a.replaceChildren(h("span", { class: "sbs-ico", "data-c": "pink", "aria-hidden": "true" }, ico("image")),
      h("span", { class: "sbs-body" }, h("span", { class: "sbs-title", text: hit.tr.title }), h("span", { class: "sbs-hint", text: hit.text })),
      h("span", { class: "g-go", "aria-hidden": "true", text: "›" }));
  }
  // 還沒有行程：一句說明＋「建立第一個行程」（打開上面的新行程表單）
  function tripsEmpty(){
    const btn = h("button", { type: "button", class: "g-empty-btn is-main" }, ico("plus"), h("span", { text: T("empty.tripBtn") }));
    btn.addEventListener("click", ()=> $("newTripBtn").click());
    return h("li", { class: "g-empty" },
      h("span", { class: "g-empty-ico", "data-c": "blue", "aria-hidden": "true" }, ico("plane")),
      h("span", { class: "g-empty-txt" }, h("b", { text: T("empty.tripTitle") }), h("small", { text: T("empty.tripText") })),
      h("span", { class: "g-empty-btns" }, btn));
  }
  function renderFeatured(x){
    const a = $("featured");
    if(!x){ a.hidden = true; a.replaceChildren(); return; }
    const { tr, s } = x;
    a.hidden = false;
    a.href = tr.path;
    a.className = "g-feat" + (s.live ? " is-live" : "");
    const side = s.live
      ? h("span", { class: "g-feat-side" },
          h("span", { class: "g-ring", style: "--p:" + Math.min(1, s.day / s.total).toFixed(3), "aria-hidden": "true" }, h("b", { text: String(s.day) }), h("small", { text: "/" + s.total })))
      : h("span", { class: "g-feat-side g-count", "aria-hidden": "true" },
          s.left === 1 ? h("small", { text: T("group.leavesTomorrow") }) : [h("b", { text: String(s.left) }), h("small", { text: T("group.daysLeft") })]);
    a.replaceChildren(
      h("span", { class: "g-feat-main" },
        h("span", { class: "g-feat-tag", text: s.live ? T("group.nowTrip") + " · " + T("group.featuredLive") : T("group.nextTrip") }),
        h("span", { class: "g-feat-title", text: tr.title }),
        // 右邊的大數字已經寫了「幾天後出發／第幾天」，這行只放日期，不重複
        h("span", { class: "g-feat-date", text: range(tr) || (s.live ? T("group.dayOf", { n: s.day, m: s.total }) : s.text) }),
        h("span", { class: "g-feat-open", text: T("group.openTrip") + " ›" })),
      side);
  }
  // 行程列左邊的小日曆：月份、日期，顏色看狀態
  function dateTile(tr, s){
    const d = parse(tr.start_date);
    const c = tr.archived_at || s.rank === 3 ? "gray" : s.live ? "green" : "blue";
    if(!d) return h("span", { class: "sbs-ico", "data-c": c, "aria-hidden": "true" }, ico("plane"));
    return h("span", { class: "g-date", "data-c": c, "aria-hidden": "true" }, h("small", { text: d.toLocaleDateString(document.documentElement.lang || "zh-Hant", { month: "short" }) }), h("b", { text: String(d.getDate()) }));
  }
  function tripRow({ tr, s }){
    const href = SAFE_PATH.test(tr.path || "") ? tr.path : "#";
    const meta = h("span", { class: "sbs-hint g-trip-meta" },
      range(tr) ? h("span", { text: range(tr) }) : null,
      s.text && !tr.archived_at ? h("span", { class: "g-badge" + (s.live ? " live" : s.soon ? " soon" : ""), text: s.text }) : null);
    const link = h("a", { class: "sbs-row sbs-nav g-trip", href },
      dateTile(tr, s),
      h("span", { class: "sbs-body" }, h("span", { class: "sbs-title", text: tr.title }), meta),
      h("span", { class: "sbs-ctl" }));
    const more = h("button", { type: "button", class: "g-more", "aria-label": T("group.tripMenu") + "：" + tr.title, "aria-expanded": "false", text: "⋯" });
    const menu = h("div", { class: "g-menu", hidden: "" },
      s.rank === 3 ? h("a", { class: "sbs-btn g-mem-go", href: memoryHref(tr), text: T("mem.title") }) : null,
      h("button", { type: "button", class: "sbs-btn", "data-act": "copy", text: T("group.copyTrip") }),
      h("button", { type: "button", class: "sbs-btn", "data-act": "archive", text: tr.archived_at ? T("group.unarchive") : T("group.archive") }),
      isShared(tr) ? h("button", { type: "button", class: "sbs-btn g-del", "data-act": "delete", text: T("group.delete") }) : null,
      h("span", { class: "g-menu-msg", role: "status" }));
    more.addEventListener("click", ()=>{
      const on = menu.hidden;
      document.querySelectorAll(".g-menu").forEach((m)=>{ m.hidden = true; m.previousElementSibling.setAttribute("aria-expanded", "false"); });
      menu.hidden = !on; more.setAttribute("aria-expanded", String(on));
      if(on) menu.querySelector("a, button").focus();
    });
    menu.addEventListener("click", (e)=>{
      const b = e.target.closest("button[data-act]");
      if(b) tripAction(tr, b, menu);
    });
    return h("li", { class: "g-trip-row" + (tr.archived_at ? " is-archived" : "") }, link, more, menu);
  }
  async function tripAction(tr, btn, menu){
    const msg = menu.querySelector(".g-menu-msg");
    msg.textContent = "";
    if(btn.dataset.act === "delete" && !btn.classList.contains("is-armed")){
      btn.classList.add("is-armed"); btn.textContent = T("group.deleteConfirm");
      setTimeout(()=>{ if(btn.isConnected){ btn.classList.remove("is-armed"); btn.textContent = T("group.delete"); } }, 4000);
      return;
    }
    menu.querySelectorAll("button").forEach((b)=> b.disabled = true);
    await ready;
    if(btn.dataset.act === "copy"){
      const { data, error } = await sb.rpc("get_trip", { p_slug: tr.slug });
      const src = Array.isArray(data) ? data[0] : data;
      menu.querySelectorAll("button").forEach((b)=> b.disabled = false);
      if(error || !src || !src.data || !Array.isArray(src.data.days) || !src.data.days.length || src.data.days.length > 60){ msg.textContent = T("group.copyFailed"); return; }
      menu.hidden = true; menu.previousElementSibling.setAttribute("aria-expanded", "false");
      openCopy(tr.title, src.data);
      return;
    }
    const { error } = btn.dataset.act === "delete"
      ? await sb.rpc("delete_trip", { p_slug: tr.slug })
      : await sb.rpc("archive_trip", { p_slug: tr.slug, p_archived: !tr.archived_at });
    if(error){
      menu.querySelectorAll("button").forEach((b)=> b.disabled = false);
      msg.textContent = T("group.actionFailed");
      return;
    }
    if(btn.dataset.act === "delete") state.trips = state.trips.filter((x)=> x.slug !== tr.slug);
    else tr.archived_at = tr.archived_at ? null : new Date().toISOString();
    writeCache();
    renderTrips();
  }

  /* ---------- 讀資料 ---------- */
  const readMine = (uid)=> sb.from("members").select("id, group_id, groups(name)").eq("user_id", uid).is("left_at", null);
  const readBalances = ()=> sb.rpc("member_balances", { p_since: null });
  // 一個群組首頁要的東西，一次全部同時問
  function readGroup(gid){
    return Promise.all([
      sb.from("members").select("id, name, nickname, avatar_url, user_id").eq("group_id", gid).is("left_at", null).is("merged_into", null),
      sb.from("trips").select("slug, title, path, start_date, end_date, archived_at").eq("group_id", gid),
      sb.rpc("group_polls", { p_group_id: gid, p_closed: false }),
      sb.from("events").select("id, title, event_date, location, capacity, deadline, status, event_registrations(member_id, status)")
        .eq("group_id", gid).eq("status", "open").gte("event_date", todayISO()).order("event_date", { ascending: true }).limit(20),
      sb.rpc("group_activity", { p_group_id: gid, p_limit: 12 }),
      Promise.resolve(readBalances()).catch(()=> ({ error: true })),
      sb.rpc("wish_list", { p_group_id: gid }),
      sb.rpc("notice_list", { p_group_id: gid })
    ]);
  }
  /* 讀完才放進 state。回傳 false＝等的時候已經換到別的群組，這份不能用。
     沒讀到的那幾樣：同一個群組就留著原本的（斷線時畫面不會變空），沒有舊的才顯示空的或讀取失敗 */
  async function loadGroup(gid, early){
    const [people, trips, polls, events, act, bal, wish, notice] = await (early || readGroup(gid));
    if(gid !== state.active) return false;
    const had = state.of === gid, list = (r)=> !r.error && Array.isArray(r.data);
    let missed = false, core = false;   // core：成員、行程、餘額其中一樣沒讀到
    const put = (key, good, value, empty)=>{ if(good) state[key] = value(); else { missed = true; if(key === "people" || key === "trips") core = true; if(!had) state[key] = empty; } };
    put("people", list(people), ()=> people.data, []);
    put("trips", list(trips), ()=> trips.data, null);
    put("polls", list(polls), ()=> polls.data, []);
    put("events", list(events), ()=> events.data, []);
    put("act", list(act), ()=> act.data, []);
    put("wish", !wish.error && wish.data && Array.isArray(wish.data.wishes), ()=> ({ wishes: wish.data.wishes }), null);
    put("notice", !notice.error && notice.data && Array.isArray(notice.data.notices), ()=> notice.data, null);
    if(!useBalances(gid, bal)){ missed = core = true; if(!had) state.bal = null; }
    state.partial = core && (!had || state.partial);
    state.missed = core;
    state.of = gid;
    return true;
  }
  function useBalances(gid, res){
    const me = state.mine.find((m)=> m.group_id === gid);
    if(gid !== state.active || !me || !res || res.error || !Array.isArray(res.data)) return false;
    state.bal = res.data.filter((r)=> r.member_id === me.id);
    return true;
  }
  async function loadBalance(gid){
    let res = null;
    try{ res = await readBalances(); }catch(e){}
    return useBalances(gid, res);
  }
  // auth.js 在確認「目前是哪個群組」的同時就呼叫這裡：照這台裝置上次的群組先把資料要回來。
  // 確認後群組一樣就直接用，不一樣就丟掉重抓（RLS 保證只拿得到自己群組的）。
  let early = null;
  function prefetch(user, client){
    sb = client;
    const c = readCache(user.id), gid = c && c.active || null;
    early = { uid: user.id, gid, mine: Promise.resolve(readMine(user.id)), group: gid ? readGroup(gid) : null };
    early.mine.catch(()=>{}); if(early.group) early.group.catch(()=>{});
    return gid;
  }

  /* ---------- 即時更新：有人記帳、還款、改行程、投票，這裡馬上跟著變 ----------
     用 Supabase Realtime 聽這個群組的 expenses、repayments、trips、polls；收到就重新讀一次（半秒內的合在一起）。
     手機把 App 放到背景時連線可能斷掉，所以切回來時也重新讀一次。 */
  let liveCh = null, liveTimer = 0, lastLive = 0;
  function liveGroup(gid){
    if(!sb || !sb.channel || !gid) return;
    if(liveCh){ sb.removeChannel(liveCh); liveCh = null; }
    const poke = ()=>{ clearTimeout(liveTimer); liveTimer = setTimeout(liveRefresh, 500); };
    const on = (table)=> ["postgres_changes", { event: "*", schema: "public", table, filter: "group_id=eq." + gid }, poke];
    liveCh = sb.channel("group-home-" + gid).on(...on("expenses")).on(...on("repayments")).on(...on("trips")).on(...on("polls")).on(...on("events")).on(...on("group_notices"))
      .on("postgres_changes", { event: "*", schema: "public", table: "event_registrations" }, poke).subscribe();   // 報名表沒有 group_id；看得到的只有自己群組的（RLS）
  }
  async function liveRefresh(){
    if(!state.live || !state.active || state.switching) return;
    // 正在用的東西（行程的「⋯」選單、新行程表單）先不要被重畫掉，等一下再讀
    if(document.querySelector(".g-menu:not([hidden])") || !$("newTrip").hidden || document.querySelector(".g-gmenu:not([hidden])")){ clearTimeout(liveTimer); liveTimer = setTimeout(liveRefresh, 3000); return; }
    lastLive = Date.now();
    const gid = state.active, before = $("balance").textContent;
    try{ if(!(await loadGroup(gid))) return; }catch(e){ return; }
    writeCache();
    renderAll();
    // 金額變了：閃一下，讓人知道剛更新
    const el = $("balance");
    if(el.textContent !== before){ el.classList.remove("g-flash"); void el.offsetWidth; el.classList.add("g-flash"); }
  }
  document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState === "visible" && Date.now() - lastLive > 20000) liveRefresh(); });
  // 投票的截止時間到了：重讀一次（揭曉）；沒到就只把「還有幾小時」重畫
  setInterval(()=>{
    if(!state.live || document.visibilityState !== "visible") return;
    if((state.polls || []).some((p)=> p.open && p.closes_at && Date.parse(p.closes_at) <= Date.now())) liveRefresh(); else renderPolls();
  }, 60000);

  // 打開後資料還沒確認完就換群組：等確認完再換（一下子而已），才不會被蓋回去
  let setReady; const ready = new Promise((r)=>{ setReady = r; });
  async function switchGroup(gid, btn){
    btn.disabled = true;
    $("home").classList.add("is-switching");
    // 換的時候不要同時更新舊群組：餘額是照資料庫裡「目前的群組」算的，會拿到另一個群組的
    state.switching = true;
    try{ await ready; if(gid !== state.active) await doSwitch(gid, btn); }
    finally{ state.switching = false; btn.disabled = false; $("home").classList.remove("is-switching"); }
  }
  async function doSwitch(gid, btn){
    const { error } = await sb.rpc("switch_active_group", { p_group_id: gid });
    if(error){ alert(T("group.switchFailed")); return; }
    state.active = gid;
    quickDrop();
    const me = state.mine.find((m)=> m.group_id === gid);
    if(me && window.myMember) window.myMember = Object.assign({}, window.myMember, { id: me.id, group_id: gid });
    $("home").setAttribute("aria-busy", "true");
    if(!(await loadGroup(gid))) return;
    $("home").setAttribute("aria-busy", "false");
    writeCache();
    renderAll();
    if(state.missed && typeof showToast === "function") showToast(T("group.offline"));
    liveGroup(gid);
    quickPrepare();
    bell();
  }
  // 通知鈴鐺：通知是跟著「這個群組裡的你」的，換群組就換一份
  function bell(){
    const me = state.mine.find((m)=> m.group_id === state.active);
    if(!me || typeof initNotificationBell !== "function") return;
    window.myMember = Object.assign({}, window.myMember || {}, { id: me.id, group_id: me.group_id });
    initNotificationBell(sb, window.myMember).catch(()=>{});
  }

  let pullOn = false;
  async function onSignedIn(user, ctx){
    sb = ctx.sb;
    window.currentUser = user;
    window.myMember = ctx.member;
    state.uid = user.id;
    // 掃邀請碼進來、已經有群組的人：直接到群組設定，邀請碼已經填好
    if(localStorage.getItem("splitbill-pending-invite-code")){ location.replace("/group/settings.html?tab=group"); return; }
    showHome(true);
    const before = state.cached ? snapshot() : null;
    try{
      const pre = early && early.uid === user.id ? early : null; early = null;
      const { data: mine, error } = await (pre ? pre.mine : readMine(user.id));
      if(error) throw error;
      state.mine = mine || [];
      state.active = ctx.member && ctx.member.group_id;
      if(!state.mine.some((m)=> m.group_id === state.active)) state.active = state.mine[0] && state.mine[0].group_id;
      await loadGroup(state.active, pre && pre.gid === state.active ? pre.group : null);
      state.live = true;
      writeCache();
      // 跟畫面上的一樣就不重畫：正在按的東西、開著的選單才不會突然不見
      if(before === snapshot()){ renderNotices(); renderPolls(); renderWish(); renderActivity(); } else renderAll();
      bell();
      paiMoments();
      // 手機上在最上面往下拉：重讀一次（餘額、活動、投票、行程、動態、通知）
      if(!pullOn && typeof sbEnablePullToRefresh === "function"){ pullOn = true; sbEnablePullToRefresh(async ()=>{ await liveRefresh(); bell(); }); }
      $("home").setAttribute("aria-busy", "false");
      if(state.missed && typeof showToast === "function") showToast(T("group.offline"));
      lastLive = Date.now();
      window.sbRefresh = async ()=>{ await liveRefresh(); bell(); };
      liveGroup(state.active);
      quickPrepare();
    }catch(e){
      state.live = true;
      $("home").setAttribute("aria-busy", "false");
      if(!state.mine.length) state.trips = null;
      renderAll();
      if(typeof showToast === "function") showToast(T("group.offline"));
    }
    setReady();
  }

  // 派派：正在玩的旅遊、還沒投的投票、還沒報名的活動、快出發的旅遊，挑一件講
  function paiMoments(){
    if(!window.sbPai || !window.sbPai.groupMoments) return;
    const G = window.GPoll, me = state.mine.find((m)=> m.group_id === state.active), today = todayISO();
    const todo = G ? (state.polls || []).filter((p)=> G.state(p) === "todo") : [];
    const ev = (state.events || []).filter((e)=> e.status === "open" && e.event_date >= today).find((e)=> eventItem(e, me && me.id).todo);
    const trip = (state.trips || []).filter((tr)=> !tr.archived_at).map((tr)=> ({ tr, s: status(tr) })).filter((x)=> x.s.rank <= 1)
      .sort((a, b)=> a.s.rank - b.s.rank || (a.tr.start_date || "").localeCompare(b.tr.start_date || ""))[0];
    window.sbPai.groupMoments({
      trip: trip ? { title: trip.tr.title, live: !!trip.s.live, day: trip.s.day, left: trip.s.left } : null,
      pollsTodo: todo.length, pollTitle: todo[0] && todo[0].title, eventTodo: ev ? { title: ev.title } : null
    });
  }

  window.SB_AUTH_PAGE = {
    shared: true,
    prefetch,
    onSignedIn,
    // 連不上、又問不到「我是誰」：這台裝置有上次的內容就留著看，沒有就讓 auth.js 顯示「目前連不上」
    onUnreachable(){
      if(!state.cached) return false;
      showHome(true);
      $("home").setAttribute("aria-busy", "false");
      setReady();
      return true;
    },
    onSignedOut(){ clearCaches(); if(window.sbNet) sbNet.clear(); showHome(false); if(window.loadTurnstile) window.loadTurnstile(); }
  };

  /* ---------- 新行程：每個日期一個空白天，再加一份基本待辦清單；建好直接開「行程設定」 ---------- */
  const WEEK = "日一二三四五六";
  function blankTrip(title, start, end){
    const days = [];
    const d = new Date(start + "T00:00:00"), last = new Date(end + "T00:00:00");
    for(; d <= last; d.setDate(d.getDate() + 1)) days.push({ date: (d.getMonth() + 1) + "/" + d.getDate() + "（" + WEEK[d.getDay()] + "）", theme: "待安排", route: "", hotel: "", items: [] });
    const ymd = (x)=> x.replace(/^(\d{4})-(\d\d)-(\d\d)$/, "$1年$2月$3日");
    const pending = "還沒訂票，訂好後補進這裡。";
    return {
      days, INFO: {}, COORDS: {}, CONTACTS: [], LODGING: [], WEATHER_CITIES: [],
      FLIGHTS: days.length > 1
        ? [{ date: days[0].date, note: "去程", entries: [], pending }, { date: days[days.length - 1].date, note: "回程", entries: [], pending }]
        : [{ date: days[0].date, note: "航班", entries: [], pending }],
      PACKING: [
        { cat: "證件與金錢", items: ["護照", "信用卡", "當地貨幣現金"] },
        { cat: "交通與通訊", items: ["上網 SIM 卡 / eSIM", "行動電源", "充電線"] },
        { cat: "衣物", items: ["走路鞋", "薄外套"] }
      ],
      TRIP: { title, dests: [], start, end, dateRange: ymd(start) + (end !== start ? "～" + ymd(end) : ""), departISO: start + "T08:00:00+08:00" }
    };
  }
  // 複製：每天的安排、景點、行李清單照搬，日期從新的出發日往後排；舊的航班、班次時間、優惠券和聯絡人不帶
  function copiedTrip(src, title, start){
    const d = JSON.parse(JSON.stringify(src)), first = parse(start);
    const at = (n)=> new Date(first.getFullYear(), first.getMonth(), first.getDate() + n);
    const iso = (x)=> x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
    const end = iso(at(d.days.length - 1)), blank = blankTrip(title, start, end);
    d.days.forEach((day, n)=>{
      day.date = blank.days[n].date;
      (day.items || []).forEach((it)=>{ if(it && it.mode === "air") Object.assign(it, { ft: "", tt: "", line: "", price: "", transfer: "" }); });
    });
    Object.values(d.INFO || {}).forEach((x)=>{ if(x) delete x.coupon; });
    d.TRIP = Object.assign({}, d.TRIP, { title, start, end, dateRange: blank.TRIP.dateRange, departISO: blank.TRIP.departISO });
    d.FLIGHTS = blank.FLIGHTS;
    d.CONTACTS = [];
    return { data: d, end };
  }
  let openCopy = ()=>{};
  function setupNewTrip(){
    let from = null;   // 正在複製哪一趟：{ title, data }
    const note = $("ntCopy");
    const setFrom = (x)=>{
      from = x; note.hidden = !x; $("ntEnd").disabled = !!x;
      note.textContent = x ? T("group.copyNote", { x: x.title, n: x.data.days.length }) : "";
    };
    const copyEnd = ()=>{ if(from) $("ntEnd").value = $("ntStart").value ? copiedTrip(from.data, "x", $("ntStart").value).end : ""; };
    const form = $("newTrip"), btn = $("newTripBtn"), err = $("ntErr");
    const toggle = (on)=>{ form.hidden = !on; btn.setAttribute("aria-expanded", String(on)); if(on) $("ntTitle").focus(); else { form.reset(); err.textContent = ""; setFrom(null); } };
    openCopy = (title, data)=>{
      toggle(false); setFrom({ title, data });
      form.hidden = false; btn.setAttribute("aria-expanded", "true");
      $("ntTitle").value = T("group.copyName", { x: title }).slice(0, 120);
      form.scrollIntoView({ block: "center" }); $("ntTitle").focus({ preventScroll: true }); $("ntTitle").select();
    };
    btn.addEventListener("click", ()=> toggle(form.hidden));
    $("ntCancel").addEventListener("click", ()=> toggle(false));
    form.addEventListener("input", ()=>{ err.textContent = ""; });
    $("ntStart").addEventListener("change", ()=>{ if(from){ copyEnd(); return; } if(!$("ntEnd").value || $("ntEnd").value < $("ntStart").value) $("ntEnd").value = $("ntStart").value; });
    form.addEventListener("submit", async (e)=>{
      e.preventDefault();
      copyEnd();
      const title = $("ntTitle").value.trim(), start = $("ntStart").value, end = $("ntEnd").value;
      if(!title){ err.textContent = T("group.ntNeedTitle"); $("ntTitle").focus(); return; }
      if(!start || !end){ err.textContent = T("group.ntNeedDates"); return; }
      if(end < start){ err.textContent = T("group.ntEndEarly"); return; }
      if((new Date(end) - new Date(start)) / DAY > 59){ err.textContent = T("group.ntTooLong"); return; }
      if(!sb || !state.active){ err.textContent = T("group.ntFailed"); return; }
      const go = $("ntGo"), label = go.textContent;
      go.disabled = true; go.textContent = T("group.creating");
      const { data: slug, error } = await sb.rpc("create_trip", { p_group_id: state.active, p_title: title, p_start: start, p_end: end, p_data: from ? copiedTrip(from.data, title, start).data : blankTrip(title, start, end) });
      go.disabled = false; go.textContent = label;
      if(error || !slug){ err.textContent = /too_many/.test(error && error.message || "") ? T("group.ntTooMany") : T("group.ntFailed"); return; }
      try{ sessionStorage.setItem("trip-edit-reopen", "settings"); }catch(x){}
      location.href = "/trip/shared/schedule.html?t=" + encodeURIComponent(slug) + "#day-0";
    });
  }

  /* ---------- 記一筆：在群組首頁上直接打開 Splitbill 的快速記帳視窗，不換頁 ----------
     群組首頁載好、閒下來後，先把快速記帳在背景載好（藏起來）；按下去只是把它顯示出來。
     換群組時丟掉重載，裡面的成員和幣別才會是新群組的。 */
  const quick = { layer: null, frame: null, loaded: false, pending: false };
  function quickFrame(){
    if(quick.frame) return;
    quick.layer = h("div", { class: "g-quick", role: "dialog", "aria-modal": "true", "aria-label": T("group.addExpense"), hidden: true },
      h("div", { class: "g-quick-wait", "aria-hidden": "true" }, h("span", { class: "spinner" })));
    quick.frame = h("iframe", { class: "g-quick-frame", title: T("group.addExpense"), tabindex: "-1", src: "/splitbill/summary.html?quick=1&embed=1&preload=1" });
    quick.layer.append(quick.frame);
    document.body.appendChild(quick.layer);
  }
  function quickDrop(){
    if(quick.layer) quick.layer.remove();
    Object.assign(quick, { layer: null, frame: null, loaded: false, pending: false });
    document.documentElement.classList.remove("g-quick-open");
  }
  function quickPrepare(){
    const go = ()=>{ if(state.live && !document.documentElement.classList.contains("g-out")) quickFrame(); };
    if("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 1500);
  }
  const quickOpen = ()=> quick.frame.contentWindow.postMessage({ sbQuickOpen: true }, location.origin);
  function quickHide(){
    if(!quick.layer) return;
    quick.layer.hidden = true; quick.layer.classList.remove("is-ready");
    quick.frame.setAttribute("tabindex", "-1");
    document.documentElement.classList.remove("g-quick-open");
    $("addExpense").focus();
  }
  function setupQuickAdd(){
    const link = $("addExpense");
    if(!link) return;
    link.addEventListener("click", (e)=>{
      if(e.metaKey || e.ctrlKey || e.shiftKey || !(state.live || state.cached)) return;
      e.preventDefault();
      quickFrame();
      if(!quick.layer.hidden) return;
      quick.layer.hidden = false;
      quick.frame.removeAttribute("tabindex");
      document.documentElement.classList.add("g-quick-open");
      if(quick.loaded) quickOpen(); else quick.pending = true;
    });
    window.addEventListener("message", async (e)=>{
      if(e.origin !== location.origin || !e.data || !e.data.sbQuick || !quick.layer) return;
      const what = e.data.sbQuick;
      if(what === "loaded"){ quick.loaded = true; if(quick.pending){ quick.pending = false; quickOpen(); } return; }
      if(what === "ready"){ quick.layer.classList.add("is-ready"); return; }
      quickHide();
      if(what === "saved" && sb && state.active){ if(await loadBalance(state.active)) writeCache(); renderAll(); }
    });
    document.addEventListener("keydown", (e)=>{ if(e.key === "Escape" && quick.layer && !quick.layer.hidden && !quick.layer.classList.contains("is-ready")){ quick.pending = false; quickHide(); } });
  }

  /* ---------- 第一次打開、這台裝置還沒有存過內容：先放灰色的版面輪廓，資料回來再換掉 ---------- */
  function skeleton(){
    const bar = (w)=> h("span", { class: "g-skel-bar", style: "width:" + w + "%" });
    const row = (w1, w2)=> h("li", { class: "g-skel-row", "aria-hidden": "true" }, h("span", { class: "g-skel-dot" }), h("span", { class: "g-skel-lines" }, bar(w1), bar(w2)));
    $("groupSwitch").replaceChildren(h("h1", { class: "g-name" }, h("span", { class: "g-skel-bar is-name", "aria-hidden": "true" })));
    $("balance").replaceChildren(h("span", { class: "g-skel-bar is-amt", "aria-hidden": "true" }));
    $("polls").replaceChildren(row(62, 40), row(48, 55), row(70, 35));
    $("pollBox").hidden = false;
    $("trips").replaceChildren(row(55, 38), row(44, 30));
    $("actList").replaceChildren(row(75, 0), row(60, 0), row(68, 0));
    $("actSec").hidden = false;
    $("people").replaceChildren(...[0, 1, 2, 3].map(()=> h("li", { class: "g-skel-av", "aria-hidden": "true" })));
    $("noteLine").hidden = false;
    $("home").classList.add("is-skel");
  }

  /* ---------- 開始 ---------- */
  function start(){
    setupNewTrip();
    setupQuickAdd();
    // 登出在「群組與帳號設定 › 帳號」最下面（首頁不放，免得電腦版孤零零一個紅字）
    document.addEventListener("click", (e)=>{
      if(!e.target.closest(".g-trip-row")) document.querySelectorAll(".g-menu").forEach((m)=>{ m.hidden = true; m.previousElementSibling.setAttribute("aria-expanded", "false"); });
    });
    // 點到別的地方就收起換群組的選單（只掛一次；選單每次重畫都是新的）
    document.addEventListener("click", (e)=>{
      const box = $("groupSwitch"), list = box.querySelector(".g-gmenu");
      if(!list || list.hidden || box.contains(e.target)) return;
      list.hidden = true;
      const btn = box.querySelector("[aria-expanded]");
      if(btn) btn.setAttribute("aria-expanded", "false");
    });
    document.addEventListener("splitbill-lang-changed", renderAll);
    // 先顯示這台裝置上次看到的內容
    if(!document.documentElement.classList.contains("g-out")){
      const c = readCache(tokenUid());
      if(c && c.mine && c.mine.length && !state.live){
        Object.assign(state, c, { uid: tokenUid(), cached: true, of: c.active });
        renderAll();
      } else skeleton();
    }
  }
  // 這支放在 body 最後、auth.js 之前：畫面元素都在了，auth.js 確認登入之前先把上次的內容畫好
  start();
})();

/* 「活動與投票」右邊的「＋」小選單：點外面或按 Esc 收起來 */
(function(){
  const close = (except)=> document.querySelectorAll("details.g-add[open]").forEach((d)=>{ if(d !== except) d.open = false; });
  document.addEventListener("click", (e)=> close(e.target.closest && e.target.closest("details.g-add")));
  document.addEventListener("keydown", (e)=>{
    if(e.key !== "Escape") return;
    const d = document.querySelector("details.g-add[open]");
    if(d){ d.open = false; d.querySelector("summary").focus(); }
  });
  // 年度回顧入口：跨年前後（12/15–1/15）才出現；網址加 ?preview=1 隨時看得到
  (function recapEntry(){
    const el = document.getElementById("recapEntry");
    if(!el || typeof recapYearFor !== "function") return;
    const preview = new URLSearchParams(location.search).get("preview") === "1";
    const year = recapYearFor(new Date()) || (preview ? new Date().getFullYear() : null);
    if(!year) return;
    const paint = ()=>{ document.getElementById("recapEntryTitle").textContent = (typeof t === "function" ? t("summary.recapCardTitle", { year }) : ""); };
    if(preview) el.href = "/group/recap.html?preview=1";
    paint();
    document.addEventListener("splitbill-lang-changed", paint);
    el.classList.remove("hidden");
  })();
})();
