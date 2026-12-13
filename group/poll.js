/* poll.js — 群組投票頁（/group/poll.html）。同一頁三種畫面：
     ?id=…        一個投票：投票、看結果、提醒還沒投的人、結束或刪除（發起人）
     ?new=1&g=…   發起投票（選項投票或挑日期）
     （都沒有）    這個群組的全部投票，含已結束的
   讀寫都走資料庫的 RPC（poll_detail、cast_vote、create_poll…）：盲投、匿名由資料庫把關，
   還沒揭曉時這裡根本拿不到別人的票。即時更新：聽 polls 這張表（有人投票時資料庫會碰一下 touched_at）。
   顯示的文字一律用 textContent。 */
(function(){
  const SB_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
  const SB_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const { h, ico, dayLabel, closesText, avatar } = window.GPoll;
  const T = (k, v)=> (typeof t === "function" ? t(k, v) : k);
  const $ = (id)=> document.getElementById(id);
  const main = $("main");
  const qs = new URLSearchParams(location.search);
  const UUID = /^[0-9a-f-]{36}$/i;
  const REDUCED = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  let sb = null;

  function setTitle(key){ $("pageTitle").textContent = T(key); document.title = T(key); }
  function say(text, bad){ const el = $("saved"); el.textContent = text || ""; el.classList.toggle("is-bad", !!bad); el.classList.toggle("is-on", !!text); }
  let sayTimer = 0;
  function sayBriefly(text){ say(text); clearTimeout(sayTimer); sayTimer = setTimeout(()=> say(""), 2200); }
  function fail(msgKey){
    main.setAttribute("aria-busy", "false"); main.inert = false; main.classList.remove("is-snap");
    main.replaceChildren(h("div", { class: "p-empty" }, h("p", { text: T(msgKey) }), h("a", { class: "btn secondary small", href: "/group/index.html", text: T("group.home") })));
  }

  /* ---------- 開始：確認登入，看要顯示哪一種畫面 ---------- */
  async function start(){
    if(!qs.get("id") && !qs.get("new") && window.GPoll.snap) window.GPoll.snap.show("polls", main);
    if(!window.supabase){ fail("poll.loadFailed"); return; }
    sb = window.supabase.createClient(SB_URL, SB_KEY);
    const { data } = await sb.auth.getSession();
    if(!data || !data.session){
      try{ localStorage.setItem("splitbill-post-login-redirect", "../group/poll.html" + location.search.replace(/[^?&=\w-]/g, "")); }catch(e){}
      location.replace("/group/index.html");
      return;
    }
    const id = qs.get("id");
    if(id && UUID.test(id)) return openPoll(id);
    let gid = qs.get("g");
    if(!gid || !UUID.test(gid)){ const r = await sb.rpc("my_group_id"); gid = r.data; }
    if(!gid){ fail("poll.noGroup"); return; }
    if(qs.get("new")) return newPoll(gid);
    return listPolls(gid);
  }

  /* =====================================================================
     一個投票
     ===================================================================== */
  const P = { id: null, d: null, mine: new Map(), dirty: false, saving: false, timer: 0, seenReveal: false, ch: null, armed: null };

  async function openPoll(id){
    P.id = id;
    setTitle("poll.title");
    try{ P.seenReveal = localStorage.getItem("poll-revealed:" + id) === "1"; }catch(e){}
    await load(true);
    listen();
    document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState === "visible" && !P.dirty) load(); });
    window.addEventListener("pagehide", ()=>{ if(P.dirty) save(); });
  }
  async function load(first){
    const { data, error } = await sb.rpc("poll_detail", { p_poll: P.id });
    if(error){ if(first) fail("poll.loadFailed"); return; }
    if(!data){ fail(first ? "poll.notFound" : "poll.deleted"); if(P.ch){ sb.removeChannel(P.ch); P.ch = null; } return; }
    const was = P.d;
    P.d = data;
    // 自己的票：沒有還沒存的修改時，以資料庫為準
    if(!P.dirty) P.mine = new Map((data.mine || []).map((x)=> [x.o, x.v]));
    $("back").href = "/group/index.html";
    render(was);
  }
  // 即時更新：有人投票、結束、刪除這個投票時重讀（半秒內的合在一起）
  function listen(){
    if(!sb.channel) return;
    let tm = 0;
    const poke = ()=>{ clearTimeout(tm); tm = setTimeout(()=>{ if(!P.dirty && !P.saving) load(); else poke(); }, 500); };
    P.ch = sb.channel("poll-" + P.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "polls", filter: "id=eq." + P.id }, poke)
      .subscribe();
    // 截止時間到了：重讀一次（揭曉）
    setInterval(()=>{ const d = P.d; if(d && d.open && d.closes_at && Date.parse(d.closes_at) <= Date.now()) load(); else if(d && d.open) renderStatusChip(); }, 30000);
  }

  // 統計：choice 每個選項幾票；date 每天幾人可以、幾人勉強
  function tallyMap(d){
    const m = new Map();
    (d.tally || []).forEach((x)=> m.set(x.o, x));
    return m;
  }
  const memberMap = (d)=> new Map((d.members || []).map((m)=> [m.id, m]));

  function render(prev){
    const d = P.d;
    main.setAttribute("aria-busy", "false");
    const revealNow = d.revealed && d.blind && !P.seenReveal && (d.voters || []).length > 0;
    // 重畫前記下：每個選項的票數條長度、投票進度條、每個選項上已經有的頭像（重畫後從舊的長到新的、新頭像彈進來）
    const was = prev ? snapshot() : null;
    const kids = [hero(d), d.revealed ? resultCard(d) : null, d.revealed && !d.open ? eventLink(d) : null, d.kind === "date" ? dateBoard(d) : choiceBoard(d), people(d), ownerActions(d)];
    main.replaceChildren(...kids.filter(Boolean));
    // 骰子剛擲出來（自己擲的，或別人擲了、即時更新進來）：結果卡轉一下再停
    if(prev && !prev.tiebreak && d.tiebreak && !REDUCED){ const r = main.querySelector(".p-result"); if(r) r.classList.add("is-dice-landed"); }
    main.classList.toggle("is-revealing", !!revealNow && !REDUCED);
    if(revealNow){
      P.seenReveal = true;
      try{ localStorage.setItem("poll-revealed:" + P.id, "1"); }catch(e){}
      if(!REDUCED) setTimeout(()=> main.classList.remove("is-revealing"), 2600);
    }
    // 票數變了：長條、進度條從舊的長度滑到新的長度；剛投的人頭像彈進來
    if(was && !REDUCED) settle(was);
  }
  function snapshot(){
    const bars = new Map(), faces = new Map();
    main.querySelectorAll(".p-opt[data-o]").forEach((o)=>{
      const bar = o.querySelector(".p-opt-bar");
      if(bar) bars.set(o.dataset.o, bar.style.getPropertyValue("--w"));
      faces.set(o.dataset.o, new Set([...o.querySelectorAll(".p-faces .p-av")].map((x)=> x.dataset.m)));
    });
    const pr = main.querySelector(".p-progress > span");
    return { bars, faces, prog: pr ? pr.style.getPropertyValue("--p") : null };
  }
  function settle(was){
    const moves = [];
    main.querySelectorAll(".p-opt[data-o]").forEach((o)=>{
      const id = o.dataset.o, bar = o.querySelector(".p-opt-bar");
      if(bar && was.bars.has(id)){
        const to = bar.style.getPropertyValue("--w"), from = was.bars.get(id);
        if(from !== to){ bar.style.setProperty("--w", from); moves.push(()=>{ bar.classList.add("is-live"); bar.style.setProperty("--w", to); }); }
      }
      const seen = was.faces.get(id);
      if(seen) o.querySelectorAll(".p-faces .p-av").forEach((x)=>{ if(x.dataset.m && !seen.has(x.dataset.m)) x.classList.add("is-new"); });
    });
    const pr = main.querySelector(".p-progress > span");
    if(pr && was.prog != null){
      const to = pr.style.getPropertyValue("--p");
      if(to !== was.prog){ pr.style.setProperty("--p", was.prog); moves.push(()=> pr.style.setProperty("--p", to)); }
    }
    if(moves.length){ void main.offsetWidth; requestAnimationFrame(()=> moves.forEach((f)=> f())); }
  }

  // 最上面：種類、盲投、匿名、還有多久截止；標題、說明、誰發起的
  function hero(d){
    const by = memberMap(d).get(d.created_by);
    const created = new Date(d.created_at);
    return h("section", { class: "p-hero" },
      h("div", { class: "p-chips", id: "chips" }, chips(d)),
      h("h2", { class: "p-q", text: d.title }),
      d.note ? h("p", { class: "p-note", text: d.note }) : null,
      h("p", { class: "p-by" }, by ? avatar(by, "sm") : null,
        h("span", { text: T("poll.byWhoOn", { name: by ? by.name : T("poll.someone"), d: (created.getMonth() + 1) + "/" + created.getDate() }) })));
  }
  function chips(d){
    const kind = d.kind === "date" ? T("poll.kindDate") : d.kind === "place" ? T("poll.kindPlace") : d.multi ? T("poll.kindMulti") : T("poll.kindSingle");
    return [
      h("span", { class: "p-chip" }, ico(d.kind === "date" ? "calendar" : d.kind === "place" ? "pin" : "list"), kind),
      d.blind ? h("span", { class: "p-chip is-blind" }, ico("eyeoff"), T("poll.blind")) : null,
      d.anonymous ? h("span", { class: "p-chip" }, ico("lock"), T("poll.anonymous")) : null,
      statusChip(d)
    ];
  }
  function statusChip(d){
    if(!d.open) return h("span", { class: "p-chip is-done" }, ico("check"), T("poll.closed"));
    if(d.closes_at) return h("span", { class: "p-chip is-time" }, ico("clock"), closesText(d.closes_at));
    return null;
  }
  function renderStatusChip(){ const el = $("chips"); if(el && P.d) el.replaceChildren(...chips(P.d).filter(Boolean)); }

  /* ---------- 結果：揭曉後最上面一張 ---------- */
  function resultCard(d){
    const n = (d.eligible || []).length;
    if(!(d.voters || []).length) return d.open ? null : h("section", { class: "p-result is-empty" }, h("p", { text: T("poll.noVotes") }));
    if(d.kind === "date"){
      const best = bestDays(d);
      if(!best) return null;
      const range = best.from === best.to ? dayLabel(best.from) : dayLabel(best.from) + " – " + dayLabel(best.to);
      return h("section", { class: "p-result" + (d.open ? " is-live" : "") },
        h("span", { class: "p-trophy", "aria-hidden": "true" }, ico(d.open ? "sparkle" : "check")),
        h("div", null,
          h("p", { class: "p-result-k", text: d.open ? T("poll.bestSoFar") : T("poll.bestDays") }),
          h("p", { class: "p-result-v", text: range }),
          h("p", { class: "p-result-s", text: T("poll.canCount", { n: best.avail, m: n }) + (best.maybe ? T("poll.withMaybe") : "") })));
    }
    const tm = tallyMap(d);
    const opts = d.options.map((o)=> ({ o, n: (tm.get(o.id) || {}).yes || 0 })).sort((a, b)=> b.n - a.n);
    if(!opts[0] || !opts[0].n) return null;
    const ties = opts.filter((x)=> x.n === opts[0].n);
    // 平手、已經擲過骰子：骰子選出的那個就是結果
    const dice = !d.open && d.tiebreak && ties.find((x)=> x.o.id === d.tiebreak);
    if(dice) return h("section", { class: "p-result is-dice" },
      h("span", { class: "p-trophy", "aria-hidden": "true" }, ico("sparkle")),
      h("div", null,
        h("p", { class: "p-result-k", text: T("poll.diceTitle") }),
        h("p", { class: "p-result-v", text: dice.o.label }),
        h("p", { class: "p-result-s", text: T("poll.diceFrom", { list: ties.map((x)=> x.o.label).join("、"), n: opts[0].n }) })));
    const tie = ties.length > 1;
    const canRoll = tie && !d.open && d.created_by === d.me;
    let rollBtn = null;
    if(canRoll){
      rollBtn = h("button", { type: "button", class: "btn p-dice-btn" }, ico("sparkle"), T("poll.diceRoll"));
      rollBtn.addEventListener("click", ()=> rollDice(rollBtn, ties.map((x)=> x.o.id)));
    }
    return h("section", { class: "p-result" + (d.open ? " is-live" : "") + (tie ? " is-tie" : "") },
      h("span", { class: "p-trophy", "aria-hidden": "true" }, ico(d.open ? "sparkle" : tie ? "users" : "check")),
      h("div", null,
        h("p", { class: "p-result-k", text: d.open ? T("poll.leadingNow") : tie ? T("poll.tieTitle") : T("poll.winner") }),
        h("p", { class: "p-result-v", text: ties.map((x)=> x.o.label).join("、") }),
        h("p", { class: "p-result-s", text: T("poll.votesOf", { n: opts[0].n, m: n }) }),
        tie && !d.open ? (rollBtn || h("p", { class: "p-result-s", text: T("poll.diceWait") })) : null));
  }
  // 擲骰子：選項在並列的那幾個之間跳來跳去，資料庫挑好之後停在那一個
  async function rollDice(btn, ids){
    btn.disabled = true;
    const boxes = ids.map((id)=> main.querySelector('.p-opt[data-o="' + CSS.escape(id) + '"]')).filter(Boolean);
    let i = 0, spin = 0;
    if(!REDUCED && boxes.length) spin = setInterval(()=>{ boxes.forEach((b, k)=> b.classList.toggle("is-dice", k === i % boxes.length)); i++; }, 110);
    const wait = new Promise((r)=> setTimeout(r, REDUCED ? 0 : 1300));
    const [{ data, error }] = await Promise.all([sb.rpc("roll_tiebreak", { p_poll: P.id }), wait]);
    clearInterval(spin); boxes.forEach((b)=> b.classList.remove("is-dice"));
    if(error || (data !== "OK" && data !== "DONE")){ btn.disabled = false; sayBriefly(T("poll.saveFailed")); return; }
    await load();
  }
  // 投票結束、有結果：用這個結果開活動（日期 → 活動日期、地點 → 活動地點、選項 → 活動名稱）；開過了就連過去
  function winnerOf(d){
    if(d.kind === "date"){ const b = bestDays(d); return b ? { date: b.from } : null; }
    const tm = tallyMap(d);
    const opts = d.options.map((o)=> ({ o, n: (tm.get(o.id) || {}).yes || 0 })).sort((a, b)=> b.n - a.n);
    if(!opts[0] || !opts[0].n) return null;
    const ties = opts.filter((x)=> x.n === opts[0].n);
    const w = ties.length === 1 ? ties[0].o : d.tiebreak ? (ties.find((x)=> x.o.id === d.tiebreak) || {}).o : null;
    if(!w) return null;
    return d.kind === "place" ? { location: w.label } : { title: w.label };
  }
  function eventLink(d){
    if(d.event_id) return h("a", { class: "sbs-row sbs-nav p-evlink is-done", href: "/group/events.html?open=" + encodeURIComponent(d.event_id) },
      h("span", { class: "sbs-ico", "data-c": "orange", "aria-hidden": "true" }, ico("calendar")),
      h("span", { class: "sbs-body" }, h("span", { class: "sbs-title", text: T("poll.eventMade") }), h("span", { class: "sbs-hint", text: T("poll.eventMadeHint") })),
      h("span", { class: "g-go", "aria-hidden": "true", text: "›" }));
    const w = winnerOf(d);
    if(!w) return null;
    const q = new URLSearchParams({ new: "1", poll: d.id });
    const plain = d.title.replace(/[？?]\s*$/, "");
    q.set("title", w.title || plain);
    if(w.date) q.set("date", w.date);
    if(w.location) q.set("location", w.location);
    return h("a", { class: "sbs-row sbs-nav p-evlink", href: "/group/events.html?" + q.toString() },
      h("span", { class: "sbs-ico", "data-c": "orange", "aria-hidden": "true" }, ico("plus")),
      h("span", { class: "sbs-body" }, h("span", { class: "sbs-title", text: T("poll.makeEvent") }), h("span", { class: "sbs-hint", text: T("poll.makeEventHint") })),
      h("span", { class: "g-go", "aria-hidden": "true", text: "›" }));
  }
  // 挑日期：最多人可以（可以＋勉強）的那幾天，連續的算一段，取最長的一段；一樣長看「可以」的人多
  function bestDays(d){
    const tm = tallyMap(d);
    const days = d.options.filter((o)=> o.day).map((o)=> ({ day: o.day, yes: (tm.get(o.id) || {}).yes || 0, maybe: (tm.get(o.id) || {}).maybe || 0 }))
      .sort((a, b)=> a.day.localeCompare(b.day));
    const max = Math.max(0, ...days.map((x)=> x.yes + x.maybe));
    if(!max) return null;
    const next = (iso)=>{ const [y, m, dd] = iso.split("-").map(Number); const x = new Date(Date.UTC(y, m - 1, dd + 1)); return x.toISOString().slice(0, 10); };
    let best = null, cur = null;
    days.forEach((x)=>{
      if(x.yes + x.maybe !== max){ cur = null; return; }
      if(cur && next(cur.to) === x.day){ cur.to = x.day; cur.len++; cur.yes += x.yes; cur.maybe = cur.maybe || x.maybe > 0; }
      else cur = { from: x.day, to: x.day, len: 1, yes: x.yes, maybe: x.maybe > 0 };
      if(!best || cur.len > best.len || (cur.len === best.len && cur.yes > best.yes)) best = Object.assign({}, cur);
    });
    return best && Object.assign(best, { avail: max });
  }

  /* ---------- 選項投票 ---------- */
  function choiceBoard(d){
    const tm = tallyMap(d), mm = memberMap(d), n = Math.max(1, (d.eligible || []).length);
    const ballots = new Map();
    (d.ballots || []).forEach((b)=>{ if(!ballots.has(b.o)) ballots.set(b.o, []); ballots.get(b.o).push(b.m); });
    const max = Math.max(0, ...d.options.map((o)=> (tm.get(o.id) || {}).yes || 0));
    const canVote = d.open && (d.eligible || []).includes(d.me);
    const list = h("div", { class: "p-opts", role: "group", "aria-label": d.title });
    d.options.forEach((o, i)=>{
      const on = P.mine.has(o.id);
      const count = (tm.get(o.id) || {}).yes || 0;
      const who = (ballots.get(o.id) || []).map((m)=> mm.get(m)).filter(Boolean);
      const lead = d.revealed && count > 0 && (d.tiebreak && !d.open ? o.id === d.tiebreak : count === max);
      const b = h("button", { type: "button", class: "p-opt" + (on ? " is-on" : "") + (lead ? " is-lead" : ""), "aria-pressed": String(on), "data-o": o.id,
          style: "--i:" + i, disabled: canVote ? null : "" },
        d.revealed ? h("span", { class: "p-opt-bar", style: "--w:" + (count / n).toFixed(3), "aria-hidden": "true" }) : null,
        h("span", { class: "p-mark" + (d.multi ? " is-box" : ""), "aria-hidden": "true" }),
        h("span", { class: "p-opt-main" },
          h("span", { class: "p-opt-label", text: o.label }),
          who.length ? h("span", { class: "p-faces", "aria-label": who.map((m)=> m.name).join("、") }, who.slice(0, 6).map((m)=> avatar(m, "xs")), who.length > 6 ? h("span", { class: "p-more", text: "+" + (who.length - 6) }) : null) : null),
        d.revealed ? h("span", { class: "p-count", text: T("poll.nVotes", { n: count }) }) : null);
      b.addEventListener("click", ()=> pickChoice(o.id));
      // 地點投票：旁邊一顆小地圖鈕（按鈕裡不能再放連結，所以放在旁邊）
      if(d.kind === "place") list.append(h("div", { class: "p-opt-wrap" }, b,
        h("a", { class: "p-map", href: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(o.label), target: "_blank", rel: "noopener", "aria-label": T("poll.openMap", { o: o.label }), title: T("poll.openMap", { o: o.label }) }, ico("pin"))));
      else list.append(b);
    });
    const head = h("div", { class: "p-board-head" },
      h("p", { class: "p-hint", text: !d.open ? T("poll.closedHint") : !canVote ? T("poll.cantVote") : d.multi ? T("poll.pickMany") : T("poll.pickOne") }),
      d.blind && !d.revealed ? h("p", { class: "p-hint is-blind" }, ico("eyeoff"), T("poll.blindHint")) : null);
    return h("section", { class: "p-board" }, head, list, d.open && (d.allow_add || d.created_by === d.me) && d.options.length < 20 ? addOption() : null);
  }
  function pickChoice(o){
    const d = P.d;
    if(d.multi){ if(P.mine.has(o)) P.mine.delete(o); else P.mine.set(o, 1); }
    else if(P.mine.has(o)) P.mine.clear();
    else { P.mine.clear(); P.mine.set(o, 1); }
    main.querySelectorAll(".p-opt").forEach((b)=>{ const on = P.mine.has(b.dataset.o); b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", String(on)); });
    queueSave(d.multi ? 500 : 0);
  }
  function addOption(){
    const input = h("input", { type: "text", maxlength: "80", placeholder: T("poll.addOptionPh"), "aria-label": T("poll.addOption"), enterkeyhint: "done" });
    const go = h("button", { type: "submit", class: "btn small", text: T("poll.add") });
    const err = h("p", { class: "g-err", role: "alert" });
    const form = h("form", { class: "p-add", novalidate: "" }, h("span", { class: "p-add-plus", "aria-hidden": "true" }, ico("plus")), input, go, err);
    input.addEventListener("input", ()=>{ err.textContent = ""; });
    form.addEventListener("submit", async (e)=>{
      e.preventDefault();
      const v = input.value.trim();
      if(!v){ err.textContent = T("poll.needOption"); input.focus(); return; }
      if(P.d.options.some((o)=> (o.label || "").toLowerCase() === v.toLowerCase())){ err.textContent = T("poll.dupOption"); return; }
      go.disabled = true;
      const { error } = await sb.rpc("add_poll_option", { p_poll: P.id, p_label: v });
      go.disabled = false;
      if(error){ err.textContent = /dup/.test(error.message) ? T("poll.dupOption") : /too_many/.test(error.message) ? T("poll.tooManyOptions") : T("poll.saveFailed"); return; }
      await load();
      main.querySelector(".p-add input")?.focus();
    });
    return form;
  }

  /* ---------- 挑日期：月曆，點一下 可以 → 勉強 → 不行 → 沒填 ---------- */
  const NEXT = { undefined: 2, 2: 1, 1: 0, 0: undefined };
  function dateBoard(d){
    const tm = tallyMap(d), n = Math.max(1, (d.eligible || []).length);
    const canVote = d.open && (d.eligible || []).includes(d.me);
    const byDay = new Map(d.options.filter((o)=> o.day).map((o)=> [o.day, o]));
    const days = [...byDay.keys()].sort();
    const months = [];
    days.forEach((iso)=>{ const k = iso.slice(0, 7); if(!months.includes(k)) months.push(k); });
    const best = d.revealed ? bestDays(d) : null;
    const inBest = (iso)=> best && iso >= best.from && iso <= best.to;
    const week = T("poll.week").split(",");
    const cal = months.map((ym)=>{
      const [y, m] = ym.split("-").map(Number);
      const first = new Date(y, m - 1, 1).getDay(), last = new Date(y, m, 0).getDate();
      const cells = [];
      // 只畫有日子可以選的那幾週（整個月大多是灰的就太佔位置）
      const picks = days.filter((x)=> x.startsWith(ym)).map((x)=> Number(x.slice(8)));
      const wk = (dd)=> Math.floor((first + dd - 1) / 7);
      const w0 = wk(Math.min(...picks)), w1 = wk(Math.max(...picks));
      const startDay = Math.max(1, w0 * 7 - first + 1), endDay = Math.min(last, (w1 + 1) * 7 - first);
      for(let i = 0; i < (startDay === 1 ? first : 0); i++) cells.push(h("span", { class: "p-day is-pad", "aria-hidden": "true" }));
      for(let dd = startDay; dd <= endDay; dd++){
        const iso = ym + "-" + String(dd).padStart(2, "0"), o = byDay.get(iso);
        if(!o){ cells.push(h("span", { class: "p-day is-off", "aria-hidden": "true", text: String(dd) })); continue; }
        const t = tm.get(o.id) || {}, v = P.mine.get(o.id), avail = (t.yes || 0) + (t.maybe || 0);
        const btn = h("button", { type: "button", class: "p-day" + (v === 2 ? " v-yes" : v === 1 ? " v-maybe" : v === 0 ? " v-no" : "") + (inBest(iso) ? " is-best" : ""),
            "data-o": o.id, disabled: canVote ? null : "", style: d.revealed ? "--heat:" + (avail / n).toFixed(3) : null,
            "aria-label": dayLabel(iso) + "：" + markText(v) + (d.revealed ? "，" + T("poll.canCount", { n: avail, m: n }) : "") },
          h("span", { class: "p-dnum", text: String(dd) }),
          d.revealed && avail ? h("span", { class: "p-dheat", text: String(avail) }) : null);
        btn.addEventListener("click", ()=> cycleDay(btn));
        cells.push(btn);
      }
      return h("div", { class: "p-month" },
        h("p", { class: "p-month-t", text: new Date(y, m - 1, 1).toLocaleDateString(document.documentElement.lang || "zh-Hant", { year: "numeric", month: "long" }) }),
        h("div", { class: "p-week", "aria-hidden": "true" }, week.map((w)=> h("span", { text: w }))),
        h("div", { class: "p-days" }, cells));
    });
    const legend = h("div", { class: "p-legend", "aria-hidden": "true" },
      h("span", { class: "v-yes" }, T("poll.markYes")), h("span", { class: "v-maybe" }, T("poll.markMaybe")), h("span", { class: "v-no" }, T("poll.markNo")),
      d.revealed ? h("span", { class: "is-heat" }, T("poll.heatLegend")) : null);
    const quick = canVote ? h("div", { class: "p-quick" },
      h("button", { type: "button", class: "sbs-btn", text: T("poll.allYes") }),
      h("button", { type: "button", class: "sbs-btn", text: T("poll.clearMine") })) : null;
    if(quick){
      const [all, clear] = quick.querySelectorAll("button");
      all.addEventListener("click", ()=>{ d.options.forEach((o)=> P.mine.set(o.id, 2)); repaintDays(); queueSave(600); });
      clear.addEventListener("click", ()=>{ P.mine.clear(); repaintDays(); queueSave(600); });
    }
    return h("section", { class: "p-board p-dates" },
      h("div", { class: "p-board-head" },
        h("p", { class: "p-hint", text: !d.open ? T("poll.closedHint") : !canVote ? T("poll.cantVote") : T("poll.dateHint") }),
        d.blind && !d.revealed ? h("p", { class: "p-hint is-blind" }, ico("eyeoff"), T("poll.blindHint")) : null),
      legend, h("div", { class: "p-cal" }, cal), quick);
  }
  function markText(v){ return v === 2 ? T("poll.markYes") : v === 1 ? T("poll.markMaybe") : v === 0 ? T("poll.markNo") : T("poll.markNone"); }
  function cycleDay(btn){
    const o = btn.dataset.o, v = NEXT[P.mine.get(o)];
    if(v === undefined) P.mine.delete(o); else P.mine.set(o, v);
    paintDay(btn);
    if(!REDUCED){ btn.classList.remove("is-tap"); void btn.offsetWidth; btn.classList.add("is-tap"); }
    queueSave(900);
  }
  function paintDay(btn){
    const v = P.mine.get(btn.dataset.o);
    btn.classList.toggle("v-yes", v === 2); btn.classList.toggle("v-maybe", v === 1); btn.classList.toggle("v-no", v === 0);
    btn.setAttribute("aria-label", btn.getAttribute("aria-label").replace(/：[^，]*/, "：" + markText(v)));
  }
  function repaintDays(){ main.querySelectorAll(".p-day[data-o]").forEach(paintDay); }

  /* ---------- 存票：改完停一下才存，連點不會一直送 ---------- */
  function queueSave(wait){
    P.dirty = true;
    say(T("poll.saving"));
    clearTimeout(P.timer);
    P.timer = setTimeout(save, wait);
  }
  async function save(){
    clearTimeout(P.timer);
    if(P.saving){ P.timer = setTimeout(save, 300); return; }
    P.saving = true; P.dirty = false;
    const votes = [...P.mine].map(([o, v])=> ({ o, v }));
    let res;
    try{ res = await sb.rpc("cast_vote", { p_poll: P.id, p_votes: votes }); }catch(e){ res = { error: e }; }
    P.saving = false;
    if(res.error){ P.dirty = true; say(T("poll.saveFailed"), true); return; }
    if(res.data === "CLOSED"){ say(""); if(window.showToast) showToast(T("poll.closedNow")); P.dirty = false; return load(); }
    if(res.data !== "OK"){ say(T("poll.saveFailed"), true); return load(); }
    if(P.dirty) return; // 存的時候又改了：等下一次
    sayBriefly(votes.length ? T("poll.saved") : T("poll.withdrawn"));
    load();
  }

  /* ---------- 誰投了、誰還沒投；提醒還沒投的人 ---------- */
  function people(d){
    const mm = memberMap(d), voted = new Set(d.voters || []);
    const el = (d.eligible || []).map((id)=> mm.get(id)).filter(Boolean);
    const done = el.filter((m)=> voted.has(m.id)), wait = el.filter((m)=> !voted.has(m.id));
    const box = h("section", { class: "p-people" },
      h("div", { class: "p-people-head" },
        h("p", { class: "p-people-t", text: T("poll.votedOf", { n: done.length, m: el.length }) }),
        GPollBar(done.length, el.length)),
      done.length ? h("div", { class: "p-people-row" }, h("span", { class: "p-people-k", text: T("poll.votedLabel") }), h("span", { class: "p-faces lg" }, done.map((m)=> avatar(m, "is-in")))) : null,
      wait.length ? h("div", { class: "p-people-row" }, h("span", { class: "p-people-k", text: T("poll.waitLabel") }), h("span", { class: "p-faces lg" }, wait.map((m)=> avatar(m, "is-wait")))) : null);
    if(d.open && wait.some((m)=> m.id !== d.me)){
      const recent = d.reminded_at && Date.now() - Date.parse(d.reminded_at) < 6 * 3600e3;
      const btn = h("button", { type: "button", class: "sbs-btn p-remind", disabled: recent ? "" : null }, ico("bell"), recent ? T("poll.remindedRecently") : T("poll.remind"));
      btn.addEventListener("click", async ()=>{
        btn.disabled = true;
        const { data, error } = await sb.rpc("remind_poll", { p_poll: P.id });
        if(error || data == null || data < -1){ btn.disabled = false; sayBriefly(T("poll.saveFailed")); return; }
        btn.replaceChildren(ico("check"), data === -1 ? T("poll.remindedRecently") : T("poll.reminded", { n: data }));
      });
      box.append(btn);
    }
    return box;
  }
  function GPollBar(n, m){
    return h("span", { class: "p-progress", "aria-hidden": "true" }, h("span", { style: "--p:" + (m ? n / m : 0).toFixed(3) }));
  }

  /* ---------- 發起人：結束投票、刪除 ---------- */
  function ownerActions(d){
    if(d.created_by !== d.me) return null;
    const box = h("div", { class: "p-owner" });
    if(d.open){
      const end = h("button", { type: "button", class: "sbs-btn", text: T("poll.end") });
      end.addEventListener("click", ()=> arm(end, T("poll.endConfirm"), async ()=>{
        const { data } = await sb.rpc("close_poll", { p_poll: P.id });
        if(data !== "OK"){ sayBriefly(T("poll.saveFailed")); return; }
        await load();
      }));
      box.append(end);
    }
    const del = h("button", { type: "button", class: "sbs-btn p-del", text: T("poll.delete") });
    del.addEventListener("click", ()=> arm(del, T("poll.deleteConfirm"), async ()=>{
      const { data } = await sb.rpc("delete_poll", { p_poll: P.id });
      if(data !== "OK"){ sayBriefly(T("poll.saveFailed")); return; }
      location.replace("/group/index.html");
    }));
    box.append(del);
    return box;
  }
  // 危險的按鈕：按第一次變成「確定要…？」，4 秒內再按一次才做
  function arm(btn, text, go){
    if(btn.classList.contains("is-armed")){ btn.disabled = true; go().finally(()=>{ if(btn.isConnected) btn.disabled = false; }); return; }
    const label = btn.textContent;
    btn.classList.add("is-armed"); btn.textContent = text;
    setTimeout(()=>{ if(btn.isConnected){ btn.classList.remove("is-armed"); btn.textContent = label; } }, 4000);
  }

  /* =====================================================================
     發起投票
     ===================================================================== */
  const SUGGEST = { choice: "poll.suggestChoice", date: "poll.suggestDate", place: "poll.suggestPlace" };
  function newPoll(gid){
    setTitle("poll.newTitle");
    $("back").href = "/group/index.html";
    main.setAttribute("aria-busy", "false");
    const S = { kind: ["date", "place"].includes(qs.get("kind")) ? qs.get("kind") : "choice", close: "none" };
    const err = h("p", { class: "g-err p-form-err", role: "alert" });

    // 種類：兩張大卡
    const kinds = h("div", { class: "p-kinds", role: "radiogroup", "aria-label": T("poll.kindLabel") },
      [["choice", "list", "poll.kindChoice", "poll.kindChoiceHint"], ["date", "calendar", "poll.kindDate", "poll.kindDateHint"], ["place", "pin", "poll.kindPlace", "poll.kindPlaceHint"]].map(([k, ic, name, hint])=>
        h("button", { type: "button", role: "radio", class: "p-kind", "data-k": k, "aria-checked": String(S.kind === k) },
          h("span", { class: "p-kind-ico", "aria-hidden": "true" }, ico(ic)), h("span", { class: "p-kind-name", text: T(name) }), h("span", { class: "p-kind-hint", text: T(hint) }))));
    // 問題
    const title = h("input", { id: "pTitle", type: "text", maxlength: "120", autocomplete: "off", required: "" });
    const sugg = h("div", { class: "p-sugg" });
    // 選項
    const optList = h("ol", { class: "p-optin" });
    const addOpt = h("button", { type: "button", class: "p-addopt" }, ico("plus"), T("poll.addAnother"));
    const optBox = h("div", { class: "p-field" }, h("label", { text: T("poll.options") }), optList, addOpt);
    // 日期
    const today = new Date(); const iso = (x)=> x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
    const from = h("input", { id: "pFrom", type: "date", min: iso(today) }), to = h("input", { id: "pTo", type: "date", min: iso(today) });
    const weekend = h("input", { type: "checkbox", id: "pWeekend" });
    const dayCount = h("p", { class: "p-sub", "aria-live": "polite" });
    const dateBox = h("div", { class: "p-field p-daterange" },
      h("div", { class: "p-two" },
        h("div", null, h("label", { for: "pFrom", text: T("poll.from") }), from),
        h("div", null, h("label", { for: "pTo", text: T("poll.to") }), to)),
      h("label", { class: "p-check" }, weekend, h("span", { text: T("poll.weekendsOnly") })),
      dayCount);
    // 說明
    const note = h("textarea", { id: "pNote", rows: "2", maxlength: "500", placeholder: T("poll.notePh") });
    // 設定
    const sw = (id, name, hint)=> h("label", { class: "p-switch", for: id },
      h("span", { class: "p-switch-t" }, h("span", { class: "p-switch-name", text: T(name) }), h("span", { class: "p-switch-hint", text: T(hint) })),
      h("input", { type: "checkbox", id, role: "switch" }));
    const multi = sw("pMulti", "poll.optMulti", "poll.optMultiHint"), allowAdd = sw("pAdd", "poll.optAdd", "poll.optAddHint");
    const blind = sw("pBlind", "poll.optBlind", "poll.optBlindHint"), anon = sw("pAnon", "poll.optAnon", "poll.optAnonHint");
    // 截止
    const CLOSE = [["none", "poll.closeNone"], ["tonight", "poll.closeTonight"], ["1d", "poll.close1d"], ["3d", "poll.close3d"], ["7d", "poll.close7d"]];
    const closeAt = (k)=>{
      const n = new Date();
      if(k === "tonight"){ const x = new Date(n); x.setHours(23, 59, 0, 0); return x - n > 30 * 60e3 ? x : null; }
      if(k === "1d") return new Date(+n + 86400e3);
      if(k === "3d") return new Date(+n + 3 * 86400e3);
      if(k === "7d") return new Date(+n + 7 * 86400e3);
      return null;
    };
    const closeChips = h("div", { class: "p-closes", role: "radiogroup", "aria-label": T("poll.closeLabel") },
      CLOSE.filter(([k])=> k !== "tonight" || closeAt("tonight")).map(([k, name])=> h("button", { type: "button", role: "radio", class: "p-close", "data-k": k, "aria-checked": String(S.close === k), text: T(name) })));
    const closeHint = h("p", { class: "p-sub", "aria-live": "polite" });
    const go = h("button", { type: "submit", class: "btn p-submit", text: T("poll.create") });

    const form = h("form", { class: "p-form", novalidate: "" },
      h("div", { class: "p-field" }, h("label", { text: T("poll.kindLabel") }), kinds),
      h("div", { class: "p-field" }, h("label", { for: "pTitle", text: T("poll.question") }), title, sugg),
      optBox, dateBox,
      h("div", { class: "p-field" }, h("label", { for: "pNote", text: T("poll.note") }), note),
      h("div", { class: "p-field" }, h("label", { text: T("poll.settings") }), h("div", { class: "sbs-list p-switches" }, multi, allowAdd, blind, anon)),
      h("div", { class: "p-field" }, h("label", { text: T("poll.closeLabel") }), closeChips, closeHint),
      err, go);
    main.replaceChildren(form);

    function optRow(value){
      const input = h("input", { type: "text", maxlength: "80", value: value || "", placeholder: T("poll.optionPh", { n: optList.children.length + 1 }), "aria-label": T("poll.optionN", { n: optList.children.length + 1 }), enterkeyhint: "next" });
      const rm = h("button", { type: "button", class: "p-rm", "aria-label": T("poll.removeOption") }, ico("x"));
      const li = h("li", null, input, rm);
      rm.addEventListener("click", ()=>{ if(optList.children.length > 2){ li.remove(); renumber(); } else { input.value = ""; input.focus(); } });
      input.addEventListener("keydown", (e)=>{
        if(e.key !== "Enter" || e.isComposing) return;
        e.preventDefault();
        const next = li.nextElementSibling;
        if(next) next.querySelector("input").focus();
        else if(optList.children.length < 20 && input.value.trim()){ optList.append(optRow()); renumber(); optList.lastElementChild.querySelector("input").focus(); }
      });
      return li;
    }
    function renumber(){
      [...optList.children].forEach((li, i)=>{ const inp = li.querySelector("input"); inp.placeholder = T(S.kind === "place" ? "poll.placePh" : "poll.optionPh", { n: i + 1 }); inp.setAttribute("aria-label", T("poll.optionN", { n: i + 1 })); });
      addOpt.hidden = optList.children.length >= 20;
    }
    optList.append(optRow(), optRow());
    renumber();
    addOpt.addEventListener("click", ()=>{ optList.append(optRow()); renumber(); optList.lastElementChild.querySelector("input").focus(); });

    function dateList(){
      if(!from.value || !to.value || to.value < from.value) return [];
      const out = [];
      const d = new Date(from.value + "T00:00:00"), last = new Date(to.value + "T00:00:00");
      for(; d <= last && out.length < 400; d.setDate(d.getDate() + 1)){
        if(weekend.checked && ![0, 5, 6].includes(d.getDay())) continue;
        out.push(iso(d));
      }
      return out;
    }
    function showDays(){
      const n = dateList().length;
      dayCount.textContent = !from.value || !to.value ? "" : to.value < from.value ? T("poll.toEarly") : n > 62 ? T("poll.tooManyDays") : T("poll.dayCount", { n });
      dayCount.classList.toggle("is-bad", !!to.value && (to.value < from.value || n > 62 || n === 0));
    }
    from.addEventListener("change", ()=>{ if(!to.value || to.value < from.value) to.value = from.value; showDays(); });
    to.addEventListener("change", showDays); weekend.addEventListener("change", showDays);

    function paintKind(){
      kinds.querySelectorAll(".p-kind").forEach((b)=> b.setAttribute("aria-checked", String(b.dataset.k === S.kind)));
      optBox.hidden = S.kind === "date"; dateBox.hidden = S.kind !== "date";
      multi.hidden = allowAdd.hidden = S.kind === "date";
      title.placeholder = T(S.kind === "date" ? "poll.questionPhDate" : S.kind === "place" ? "poll.questionPhPlace" : "poll.questionPh");
      optList.querySelectorAll("input").forEach((inp, i)=>{ inp.placeholder = T(S.kind === "place" ? "poll.placePh" : "poll.optionPh", { n: i + 1 }); });
      sugg.replaceChildren(...T(SUGGEST[S.kind]).split(",").map((s)=>{ const b = h("button", { type: "button", class: "p-sugg-b", text: s }); b.addEventListener("click", ()=>{ title.value = s; title.focus(); err.textContent = ""; }); return b; }));
    }
    kinds.addEventListener("click", (e)=>{ const b = e.target.closest(".p-kind"); if(!b) return; S.kind = b.dataset.k; paintKind(); err.textContent = ""; });
    kinds.addEventListener("keydown", (e)=>{
      if(!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault(); const order = ["choice", "date", "place"], step = ["ArrowLeft", "ArrowUp"].includes(e.key) ? 2 : 1; S.kind = order[(order.indexOf(S.kind) + step) % 3]; paintKind(); kinds.querySelector(`[data-k="${S.kind}"]`).focus();
    });
    function paintClose(){
      closeChips.querySelectorAll(".p-close").forEach((b)=> b.setAttribute("aria-checked", String(b.dataset.k === S.close)));
      const at = closeAt(S.close);
      const blindOn = blind.querySelector("input").checked;
      closeHint.textContent = at ? T("poll.closeWhen", { d: (at.getMonth() + 1) + "/" + at.getDate() + " " + String(at.getHours()).padStart(2, "0") + ":" + String(at.getMinutes()).padStart(2, "0") })
        : blindOn ? T("poll.closeNoneBlind") : T("poll.closeNoneHint");
    }
    closeChips.addEventListener("click", (e)=>{ const b = e.target.closest(".p-close"); if(!b) return; S.close = b.dataset.k; paintClose(); });
    blind.querySelector("input").addEventListener("change", paintClose);
    paintKind(); paintClose();
    // 從活動表單「日期／地點還沒定？」來的：問題先填好
    if(qs.get("title")) title.value = qs.get("title").slice(0, 120);
    form.addEventListener("input", ()=>{ err.textContent = ""; });

    form.addEventListener("submit", async (e)=>{
      e.preventDefault();
      const q = title.value.trim();
      if(!q){ err.textContent = T("poll.needTitle"); title.focus(); return; }
      let options;
      if(S.kind !== "date"){
        options = [...optList.querySelectorAll("input")].map((i)=> i.value.trim()).filter(Boolean);
        if(options.length < 2){ err.textContent = T("poll.needTwo"); (optList.querySelector("input:placeholder-shown") || optList.querySelector("input")).focus(); return; }
        if(new Set(options.map((s)=> s.toLowerCase())).size < options.length){ err.textContent = T("poll.dupOption"); return; }
      } else {
        options = dateList();
        if(!from.value || !to.value){ err.textContent = T("poll.needDates"); (from.value ? to : from).focus(); return; }
        if(!options.length){ err.textContent = T("poll.noDays"); return; }
        if(options.length > 62){ err.textContent = T("poll.tooManyDays"); return; }
      }
      const at = closeAt(S.close);
      const label = go.textContent;
      go.disabled = true; go.textContent = T("poll.creating");
      const { data: id, error } = await sb.rpc("create_poll", {
        p_group_id: gid, p_kind: S.kind, p_title: q, p_note: note.value.trim() || null,
        p_multi: S.kind !== "date" && multi.querySelector("input").checked, p_blind: blind.querySelector("input").checked,
        p_anonymous: anon.querySelector("input").checked, p_allow_add: S.kind !== "date" && allowAdd.querySelector("input").checked,
        p_closes_at: at ? at.toISOString() : null, p_options: options });
      go.disabled = false; go.textContent = label;
      if(error || !id){
        const m = (error && error.message) || "";
        err.textContent = /too_many/.test(m) ? T("poll.tooManyOpen") : /dup/.test(m) ? T("poll.dupOption") : /not_member/.test(m) ? T("poll.noGroup") : T("poll.createFailed");
        return;
      }
      location.replace("/group/poll.html?id=" + encodeURIComponent(id));
    });
    title.focus();
  }

  /* =====================================================================
     全部投票
     ===================================================================== */
  async function listPolls(gid){
    setTitle("evp.title");
    const { data, error } = await sb.rpc("group_polls", { p_group_id: gid, p_closed: true });
    main.setAttribute("aria-busy", "false");
    if(error || !data){ fail("poll.loadFailed"); return; }
    const sorted = window.GPoll.sort(data);
    const open = sorted.filter((p)=> p.open), done = sorted.filter((p)=> !p.open);
    const href = (p)=> "/group/poll.html?id=" + encodeURIComponent(p.id);
    // 已結束的只先列最近 3 個（最新結束的在上面），其餘按「顯示全部」才展開
    const section = (key, list, few)=>{
      if(!list.length) return null;
      const cut = few && list.length > few + 1 ? few : list.length;
      const ol = h("ol", { class: "p-list" }, list.slice(0, cut).map((p)=> window.GPoll.row(p, href(p))));
      const more = cut < list.length ? h("button", { type: "button", class: "p-more", "aria-expanded": "false", text: T("poll.showAllDone", { n: list.length }) }) : null;
      if(more) more.addEventListener("click", ()=>{
        const first = list.slice(cut).map((p)=> window.GPoll.row(p, href(p)));
        ol.append(...first);
        more.remove();
        const link = first[0] && first[0].querySelector("a, button");
        if(link) link.focus();
      });
      return h("section", null, h("h2", { class: "sbs-label", text: T(key, { n: list.length }) }), h("div", { class: "sbs-list" }, ol), more);
    };
    // 「發起投票」放在清單上面，跟「活動」分頁的「開活動」同一個位置
    const newBtn = h("div", { class: "sbf-toolbar" }, h("a", { class: "sbf-primary", href: "/group/poll.html?new=1&g=" + encodeURIComponent(gid) }, ico("plus"), h("span", { text: T("poll.newShort") })));
    const tabs = $("pTabs");
    if(tabs){ tabs.hidden = false; }
    main.replaceChildren(...[
      tabs ? null : window.GPoll.tabs("poll", gid),
      newBtn,
      !sorted.length ? h("div", { class: "p-empty" }, h("p", { class: "p-empty-t", text: T("poll.emptyTitle") }), h("p", { text: T("poll.emptyText") })) : null,
      section("poll.openN", open), section("poll.doneN", done, 3)].filter(Boolean));
    window.GPoll.snap.save("polls", gid, main);
  }

  document.addEventListener("splitbill-lang-changed", ()=>{ if(P.d) render(); });
  start().catch(()=> fail("poll.loadFailed"));
})();
