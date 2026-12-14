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
  const P = { id: null, d: null, img: new Map(), here: null, deckDone: false, mapKey: "", mapSec: null, mine: new Map(), dirty: false, saving: false, timer: 0, seenReveal: false, ch: null, armed: null };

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
    await signImages(data.options);
    render(was);
  }
  // 選項的圖片放在私人 bucket：拿一小時有效的網址（拿過的記著）
  async function signImages(opts){
    const need = (opts || []).map((o)=> o.image).filter((x)=> x && !P.img.has(x));
    if(!need.length || !sb.storage) return;
    try{
      const { data } = await sb.storage.from("poll-images").createSignedUrls(need, 3600);
      (data || []).forEach((x)=>{ if(x && x.signedUrl) P.img.set(x.path, x.signedUrl); });
    }catch(e){}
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
    const deck = d.swipe ? swipeDeck(d) : null;
    const kids = [hero(d), d.revealed ? resultCard(d) : null, d.revealed && !d.open ? eventLink(d) : null,
      d.kind === "place" ? placeMap(d) : null, d.bracket ? bracketPanel(d) : null,
      d.kind === "date" ? dateBoard(d) : deck || choiceBoard(d), people(d), ownerActions(d)];
    // 重畫（投票存好、別人投了）：不要再跑一次整頁的淡入，圖片沿用已經載好的那張，不然每點一下整頁都會閃
    if(prev){
      main.classList.add("is-still");
      const imgs = new Map([...main.querySelectorAll("img[src]")].map((x)=> [x.getAttribute("src"), x]));
      kids.filter(Boolean).forEach((k)=> k.querySelectorAll("img[src]").forEach((x)=>{ const old = imgs.get(x.getAttribute("src")); if(old){ imgs.delete(x.getAttribute("src")); old.className = x.className; x.replaceWith(old); } }));
    }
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
    const kind = d.kind === "date" ? T("poll.kindDate") : d.kind === "place" ? T("poll.kindPlace") : d.multi ? T("poll.kindMulti") : d.ranked || d.swipe || d.bracket ? T("poll.kindChoice") : T("poll.kindSingle");
    return [
      h("span", { class: "p-chip" }, ico(d.kind === "date" ? "calendar" : d.kind === "place" ? "pin" : "list"), kind),
      d.ranked ? h("span", { class: "p-chip" }, ico("trend"), T("poll.rankedChip")) : null,
      d.swipe ? h("span", { class: "p-chip" }, ico("swap"), T("poll.swipeChip")) : null,
      d.bracket ? h("span", { class: "p-chip" }, ico("zap"), T("poll.bracketChip")) : null,
      d.veto ? h("span", { class: "p-chip" }, ico("ban"), T("poll.vetoChip")) : null,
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
    const opts = rankedOpts(d);
    if(!opts[0] || !opts[0].n) return null;
    const ties = opts.filter((x)=> x.n === opts[0].n && x.f === opts[0].f);
    // 平手、已經擲過骰子：骰子選出的那個就是結果
    const dice = !d.open && d.tiebreak && ties.find((x)=> x.o.id === d.tiebreak);
    if(dice) return h("section", { class: "p-result is-dice" },
      h("span", { class: "p-trophy", "aria-hidden": "true" }, ico("sparkle")),
      h("div", null,
        h("p", { class: "p-result-k", text: T("poll.diceTitle") }),
        h("p", { class: "p-result-v", text: dice.o.label }),
        h("p", { class: "p-result-s", text: T(d.ranked ? "poll.diceFromPts" : "poll.diceFrom", { list: ties.map((x)=> x.o.label).join("、"), n: opts[0].n }) })));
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
        h("p", { class: "p-result-s", text: isPts(d) ? T("poll.pointsOf", { n: opts[0].n, f: opts[0].f }) : T("poll.votesOf", { n: opts[0].n, m: n }) }),
        tie && !d.open ? (rollBtn || h("p", { class: "p-result-s", text: T("poll.diceWait") })) : null));
  }
  // 選項依結果排：一般投票看票數；排序投票看總分，同分再看幾個人排第 1（f）
  const isPts = (d)=> !!(d.ranked || d.bracket);
  // 被否決的選項出局：不算進結果
  const isOut = (d, id)=> !!((tallyMap(d).get(id) || {}).out);
  function rankedOpts(d){
    const tm = tallyMap(d);
    return d.options.filter((o)=> !(tm.get(o.id) || {}).out).map((o)=> ({ o, n: (tm.get(o.id) || {}).yes || 0, f: isPts(d) ? (tm.get(o.id) || {}).maybe || 0 : 0 }))
      .sort((a, b)=> b.n - a.n || b.f - a.f);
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
    const opts = rankedOpts(d);
    if(!opts[0] || !opts[0].n) return null;
    const ties = opts.filter((x)=> x.n === opts[0].n && x.f === opts[0].f);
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
    const max = Math.max(0, ...d.options.filter((o)=> !(tm.get(o.id) || {}).out).map((o)=> (tm.get(o.id) || {}).yes || 0));
    const maxF = Math.max(0, ...d.options.filter((o)=> !(tm.get(o.id) || {}).out && ((tm.get(o.id) || {}).yes || 0) === max).map((o)=> (tm.get(o.id) || {}).maybe || 0));
    const canVote = d.open && (d.eligible || []).includes(d.me);
    const list = h("div", { class: "p-opts", role: "group", "aria-label": d.title });
    const pinNo = new Map(d.options.filter((o)=> o.lat != null).map((o, k)=> [o.id, k + 1]));
    d.options.forEach((o, i)=>{
      const mv = P.mine.get(o.id);
      const on = d.swipe ? mv === 1 : P.mine.has(o.id);
      const out = d.revealed && !!(tm.get(o.id) || {}).out, myVeto = d.my_veto === o.id;
      const count = (tm.get(o.id) || {}).yes || 0;
      const vetoN = (d.vetoes || []).filter((x)=> x.o === o.id).length;
      const img = o.image && P.img.get(o.image);
      const dist = P.here && o.lat != null ? km(P.here, [o.lat, o.lng]) : null;
      const sub = [o.address, dist != null ? (dist < 1 ? T("poll.mAway", { n: Math.round(dist * 1000) }) : T("poll.kmAway", { n: dist.toFixed(1) })) : null].filter(Boolean).join(" · ");
      const who = (ballots.get(o.id) || []).map((m)=> mm.get(m)).filter(Boolean);
      const lead = !out && d.revealed && count > 0 && (d.tiebreak && !d.open ? o.id === d.tiebreak : count === max && (!isPts(d) || ((tm.get(o.id) || {}).maybe || 0) === maxF));
      const rank = isPts(d) ? P.mine.get(o.id) || 0 : 0;
      const b = h("button", { type: "button", class: "p-opt" + (on ? " is-on" : "") + (lead ? " is-lead" : "") + (out || myVeto ? " is-out" : "") + (d.swipe && mv === 0 ? " is-no" : "") + (img ? " has-img" : ""),
          "aria-pressed": String(on), "data-o": o.id, style: "--i:" + i, disabled: canVote ? null : "" },
        d.revealed && !out ? h("span", { class: "p-opt-bar", style: "--w:" + (isPts(d) ? (max ? count / max : 0) : count / n).toFixed(3), "aria-hidden": "true" }) : null,
        isPts(d) ? h("span", { class: "p-mark is-rank", "aria-hidden": "true", text: rank ? String(rank) : "" })
          : d.swipe ? h("span", { class: "p-mark is-swipe" + (mv === 0 ? " is-no" : ""), "aria-hidden": "true" })
          : h("span", { class: "p-mark" + (d.multi ? " is-box" : ""), "aria-hidden": "true" }),
        h("span", { class: "p-opt-main" },
          img ? h("img", { class: "p-opt-img", src: img, alt: "", loading: "lazy", decoding: "async" }) : null,
          h("span", { class: "p-opt-label" }, pinNo.has(o.id) ? h("span", { class: "p-pin-n", "aria-hidden": "true", text: String(pinNo.get(o.id)) }) : null, o.label),
          sub ? h("span", { class: "p-opt-sub", text: sub }) : null,
          who.length ? h("span", { class: "p-faces", "aria-label": who.map((m)=> m.name).join("、") }, who.slice(0, 6).map((m)=> avatar(m, "xs")), who.length > 6 ? h("span", { class: "p-more", text: "+" + (who.length - 6) }) : null) : null),
        out ? h("span", { class: "p-count is-out" }, ico("ban"), T("poll.vetoOut") + (vetoN > 1 ? " ×" + vetoN : ""))
          : d.revealed ? h("span", { class: "p-count", text: T(isPts(d) ? "poll.nPoints" : "poll.nVotes", { n: count }) }) : null);
      if(rank) b.setAttribute("aria-label", o.label + "，" + T("poll.rankN", { n: rank }));
      b.addEventListener("click", ()=> pickChoice(o.id));
      // 旁邊的小按鈕（按鈕裡不能再放按鈕）：地點的地圖／導航、否決票
      const side = [];
      if(d.kind === "place"){
        const q = o.lat != null ? o.lat + "," + o.lng : o.label;
        side.push(h("a", { class: "p-map", href: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q), target: "_blank", rel: "noopener", "aria-label": T("poll.openMap", { o: o.label }), title: T("poll.openMap", { o: o.label }) }, ico("pin")));
      }
      if(d.veto && d.open && canVote && !out){
        const vb = h("button", { type: "button", class: "p-map p-veto" + (myVeto ? " is-on" : ""), "aria-pressed": String(myVeto),
          "aria-label": myVeto ? T("poll.vetoUndo") : T("poll.vetoOf", { o: o.label }), title: myVeto ? T("poll.vetoUndo") : T("poll.vetoOf", { o: o.label }) }, ico("ban"));
        vb.addEventListener("click", ()=> toggleVeto(o.id));
        side.push(vb);
      }
      if(side.length) list.append(h("div", { class: "p-opt-wrap" }, b, ...side));
      else list.append(b);
    });
    const head = h("div", { class: "p-board-head" },
      h("p", { class: "p-hint", text: !d.open ? T("poll.closedHint") : !canVote ? T("poll.cantVote") : d.ranked ? T("poll.pickRank", { n: Math.min(3, d.options.length) }) : d.bracket ? T("poll.bracketBoard") : d.swipe ? T("poll.pickSwipe") : d.multi ? T("poll.pickMany") : T("poll.pickOne") }),
      d.veto && d.open && canVote ? h("p", { class: "p-hint" }, ico("ban"), T(d.my_veto ? "poll.vetoUsed" : "poll.vetoHint")) : null,
      d.blind && !d.revealed ? h("p", { class: "p-hint is-blind" }, ico("eyeoff"), T("poll.blindHint")) : null);
    return h("section", { class: "p-board" }, head, list, d.open && d.allow_add && d.kind !== "date" && d.options.length < 20 ? addOption() : null);
  }
  // 剛選上的那個打勾彈一下（只有使用者點的那個，重畫時不彈）
  function pop(b, on){
    const mk = b.querySelector(".p-mark");
    if(!mk || REDUCED || !on || b.classList.contains("is-on")) return;
    mk.classList.remove("is-pop"); void mk.offsetWidth; mk.classList.add("is-pop");
  }
  function pickChoice(o){
    const d = P.d;
    if(d.my_veto === o){ sayBriefly(T("poll.vetoYours")); return; }
    if(d.bracket){ startBracket(); return; }
    if(d.swipe){
      // 點一下輪流：可以 → 不行 → 沒選
      const v = P.mine.get(o);
      if(v === undefined) P.mine.set(o, 1); else if(v === 1) P.mine.set(o, 0); else P.mine.delete(o);
      main.querySelectorAll(".p-opt").forEach((b)=>{
        const x = P.mine.get(b.dataset.o), mk = b.querySelector(".p-mark");
        pop(b, x === 1);
        b.classList.toggle("is-on", x === 1); b.classList.toggle("is-no", x === 0); b.setAttribute("aria-pressed", String(x === 1));
        if(mk) mk.classList.toggle("is-no", x === 0);
      });
      queueSave(600);
      return;
    }
    if(d.ranked){
      // 依序點：第一個點的是第 1 名；再點一次拿掉，後面的名次往前補
      const cap = Math.min(3, d.options.length);
      if(P.mine.has(o)){
        const r = P.mine.get(o); P.mine.delete(o);
        P.mine.forEach((v, k)=>{ if(v > r) P.mine.set(k, v - 1); });
      } else if(P.mine.size < cap) P.mine.set(o, P.mine.size + 1);
      else { sayBriefly(T("poll.rankFull", { n: cap })); return; }
      main.querySelectorAll(".p-opt").forEach((b)=>{
        const r = P.mine.get(b.dataset.o) || 0, mk = b.querySelector(".p-mark");
        pop(b, !!r);
        b.classList.toggle("is-on", !!r); b.setAttribute("aria-pressed", String(!!r));
        if(mk) mk.textContent = r ? String(r) : "";
        const lab = (b.querySelector(".p-opt-label") || {}).textContent || "";
        if(r) b.setAttribute("aria-label", lab + "，" + T("poll.rankN", { n: r })); else b.removeAttribute("aria-label");
      });
      queueSave(700);
      return;
    }
    if(d.multi){ if(P.mine.has(o)) P.mine.delete(o); else P.mine.set(o, 1); }
    else if(P.mine.has(o)) P.mine.clear();
    else { P.mine.clear(); P.mine.set(o, 1); }
    main.querySelectorAll(".p-opt").forEach((b)=>{ const on = P.mine.has(b.dataset.o); pop(b, on); b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", String(on)); });
    queueSave(d.multi ? 500 : 0);
  }
  // 兩點距離（公里）
  function km(a, b){
    const R = 6371, rad = Math.PI / 180, dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  // 否決票：每人一張，再按一次收回；換一個就是把票移過去
  async function toggleVeto(o){
    if(P.dirty) await save();
    const same = P.d.my_veto === o;
    let res;
    try{ res = await sb.rpc("cast_veto", { p_poll: P.id, p_option: same ? null : o }); }catch(e){ res = { error: e }; }
    if(res.error || res.data !== "OK"){ sayBriefly(T(res.data === "CLOSED" ? "poll.closedNow" : "poll.saveFailed")); return load(); }
    sayBriefly(T(same ? "poll.vetoUndone" : "poll.vetoSaved"));
    P.dirty = false;
    await load();
  }

  /* ---------- 地點：地圖上標出每個候選地點（編號跟清單一樣），可以算離我多遠 ---------- */
  let leafletP = null;
  function leaflet(){
    if(window.L) return Promise.resolve();
    return leafletP || (leafletP = new Promise((ok, no)=>{
      const c = document.createElement("link"); c.rel = "stylesheet"; c.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"; document.head.append(c);
      const sc = document.createElement("script"); sc.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"; sc.onload = ok; sc.onerror = ()=>{ leafletP = null; no(); }; document.head.append(sc);
    }));
  }
  function placeMap(d){
    const pts = d.options.filter((o)=> o.lat != null);
    if(!pts.length) return null;
    // 即時更新時地圖不重畫：點、位置都沒變就用原本那張
    const key = pts.map((o)=> o.id + o.lat + o.lng).join() + (P.here || "");
    if(P.mapSec && P.mapKey === key){ requestAnimationFrame(()=> P.map && P.map.invalidateSize()); return P.mapSec; }
    const el = h("div", { class: "p-pmap", role: "img", "aria-label": T("poll.mapLabel") });
    const near = h("button", { type: "button", class: "sbs-btn p-near" }, ico("pin"), T(P.here ? "poll.nearAgain" : "poll.nearMe"));
    near.addEventListener("click", ()=>{
      if(!navigator.geolocation){ sayBriefly(T("poll.noLocation")); return; }
      near.disabled = true;
      navigator.geolocation.getCurrentPosition((pos)=>{ P.here = [pos.coords.latitude, pos.coords.longitude]; render(P.d); },
        ()=>{ near.disabled = false; sayBriefly(T("poll.noLocation")); }, { timeout: 10000, maximumAge: 300000 });
    });
    const sec = h("section", { class: "p-pmap-wrap" }, el,
      h("div", { class: "p-pmap-foot" }, near, h("span", { class: "p-pmap-credit", text: "© OpenStreetMap" })));
    P.mapSec = sec; P.mapKey = key;
    requestAnimationFrame(()=> leaflet().then(()=>{
      if(!el.isConnected) return;
      const m = P.map = L.map(el, { zoomControl: false, attributionControl: false, scrollWheelZoom: false });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { subdomains: "abc", maxZoom: 19 }).addTo(m);
      pts.forEach((o, k)=>{
        const icon = L.divIcon({ className: "p-pin", html: "<span>" + (k + 1) + "</span>", iconSize: [30, 36], iconAnchor: [15, 34] });
        L.marker([o.lat, o.lng], { icon, title: o.label, alt: o.label }).addTo(m).on("click", ()=>{
          const b = main.querySelector('.p-opt[data-o="' + CSS.escape(o.id) + '"]');
          if(!b) return;
          b.scrollIntoView({ block: "center", behavior: REDUCED ? "auto" : "smooth" });
          b.classList.add("is-flash"); setTimeout(()=> b.classList.remove("is-flash"), 1400);
        });
      });
      if(P.here) L.circleMarker(P.here, { radius: 7, color: "#fff", weight: 2, fillColor: "#2563eb", fillOpacity: 1 }).addTo(m);
      const all = pts.map((o)=> [o.lat, o.lng]).concat(P.here ? [P.here] : []);
      if(all.length === 1) m.setView(all[0], 15); else m.fitBounds(all, { padding: [36, 36], maxZoom: 16 });
    }).catch(()=> el.replaceChildren(h("p", { class: "p-hint p-pmap-err", text: T("poll.mapFailed") }))));
    return sec;
  }

  /* ---------- 滑卡：選項一張張出現，右滑可以、左滑不行 ---------- */
  function swipeDeck(d){
    const canVote = d.open && (d.eligible || []).includes(d.me);
    if(!canVote || P.deckDone) return null;
    const all = d.options.filter((o)=> o.id !== d.my_veto);
    const todo = all.filter((o)=> !P.mine.has(o.id));
    if(!todo.length) return null;
    const o = todo[0], img = o.image && P.img.get(o.image);
    const card = h("div", { class: "p-card" + (img ? " has-img" : ""), tabindex: "0", "aria-label": o.label + "。" + T("poll.swipeHint") },
      img ? h("img", { class: "p-card-img", src: img, alt: "", draggable: "false" }) : null,
      h("div", { class: "p-card-body" },
        h("p", { class: "p-card-label", text: o.label }),
        o.address ? h("p", { class: "p-card-sub", text: o.address }) : null),
      h("span", { class: "p-card-stamp is-yes", "aria-hidden": "true", text: T("poll.swipeYes") }),
      h("span", { class: "p-card-stamp is-no", "aria-hidden": "true", text: T("poll.swipeNo") }));
    const no = h("button", { type: "button", class: "p-swipe-b is-no", "aria-label": T("poll.swipeNo") }, ico("x"));
    const yes = h("button", { type: "button", class: "p-swipe-b is-yes", "aria-label": T("poll.swipeYes") }, ico("check"));
    const skip = h("button", { type: "button", class: "p-swipe-skip", text: T("poll.swipeSkip") });
    const box = h("section", { class: "p-deck" },
      h("div", { class: "p-board-head" }, h("p", { class: "p-hint", text: T("poll.swipeHint") }), h("p", { class: "p-hint", text: T("poll.swipeCount", { n: all.length - todo.length + 1, m: all.length }) })),
      h("div", { class: "p-deck-stage" }, todo[1] ? h("div", { class: "p-card is-under", "aria-hidden": "true" }) : null, card),
      h("div", { class: "p-swipe-row" }, no, yes), skip);
    let done = false;
    const decide = (v)=>{
      if(done) return; done = true;
      P.mine.set(o.id, v);
      queueSave(400);
      const next = ()=>{ const nx = swipeDeck(P.d); if(nx){ box.replaceWith(nx); nx.querySelector(".p-card")?.focus({ preventScroll: true }); } else render(P.d); };
      if(REDUCED) return next();
      card.style.transition = "transform .28s ease-in, opacity .28s ease-in";
      card.style.transform = "translateX(" + (v ? 130 : -130) + "%) rotate(" + (v ? 14 : -14) + "deg)"; card.style.opacity = "0";
      setTimeout(next, 260);
    };
    no.addEventListener("click", ()=> decide(0)); yes.addEventListener("click", ()=> decide(1));
    skip.addEventListener("click", ()=>{ P.deckDone = true; render(P.d); });
    card.addEventListener("keydown", (e)=>{ if(e.key === "ArrowRight"){ e.preventDefault(); decide(1); } else if(e.key === "ArrowLeft"){ e.preventDefault(); decide(0); } });
    // 拖曳：超過 90px 放手就算數，不夠就彈回來
    let x0 = null, dx = 0;
    card.addEventListener("pointerdown", (e)=>{ x0 = e.clientX; dx = 0; card.setPointerCapture(e.pointerId); card.style.transition = "none"; });
    card.addEventListener("pointermove", (e)=>{
      if(x0 == null) return;
      dx = e.clientX - x0;
      card.style.transform = "translateX(" + dx + "px) rotate(" + dx / 18 + "deg)";
      card.style.setProperty("--yes", Math.max(0, Math.min(1, dx / 90)).toFixed(2));
      card.style.setProperty("--no", Math.max(0, Math.min(1, -dx / 90)).toFixed(2));
    });
    const end = ()=>{
      if(x0 == null) return; x0 = null;
      if(Math.abs(dx) > 90) return decide(dx > 0 ? 1 : 0);
      card.style.transition = "transform .2s ease-out"; card.style.transform = ""; card.style.setProperty("--yes", 0); card.style.setProperty("--no", 0);
    };
    card.addEventListener("pointerup", end); card.addEventListener("pointercancel", end);
    return box;
  }

  /* ---------- 對決：自己打一輪淘汰賽，兩兩選一個，冠軍 1、亞軍 2、四強 3 ---------- */
  function bracketPanel(d){
    const canVote = d.open && (d.eligible || []).includes(d.me);
    if(!canVote) return null;
    const champ = [...P.mine].find(([, v])=> v === 1);
    const co = champ && d.options.find((o)=> o.id === champ[0]);
    const btn = h("button", { type: "button", class: "btn p-duel-go" }, ico("zap"), T(co ? "poll.bracketRedo" : "poll.bracketStart"));
    btn.addEventListener("click", startBracket);
    return h("section", { class: "p-duel-card" },
      h("div", null,
        h("p", { class: "p-duel-k", text: co ? T("poll.champion") : T("poll.bracketChip") }),
        h("p", { class: "p-duel-v", text: co ? co.label : T("poll.bracketHint") })),
      btn);
  }
  function startBracket(){
    const d = P.d;
    if(!(d.open && (d.eligible || []).includes(d.me))) return;
    const pool = d.options.filter((o)=> o.id !== d.my_veto);
    if(pool.length < 2){ sayBriefly(T("poll.needTwo")); return; }
    for(let i = pool.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const place = new Map();
    let round = pool, next = [], k = 0, r = 1;
    const dlg = h("dialog", { class: "p-duel", "aria-labelledby": "duelHead" });
    const close = h("button", { type: "button", class: "p-duel-x", "aria-label": T("poll.cancel") }, ico("x"));
    close.addEventListener("click", ()=> dlg.close());
    dlg.addEventListener("close", ()=> dlg.remove());
    document.body.append(dlg);
    const side = (o)=>{
      const img = o.image && P.img.get(o.image);
      const b = h("button", { type: "button", class: "p-duel-pick" + (img ? " has-img" : "") },
        img ? h("img", { src: img, alt: "" }) : null, h("span", { class: "p-duel-name", text: o.label }));
      return b;
    };
    const stageName = (n)=> n === 2 ? T("poll.final") : n <= 4 ? T("poll.semi") : T("poll.roundN", { r });
    function show(){
      // 這一輪打完：輪空的直接晉級，進下一輪
      if(k >= round.length - 1){
        if(k === round.length - 1) next.push(round[k]);
        if(next.length === 1){ finish(next[0]); return; }
        round = next; next = []; k = 0; r++;
      }
      const a = round[k], b = round[k + 1];
      const games = Math.floor(round.length / 2), g = k / 2 + 1;
      const pa = side(a), pb = side(b);
      const pick = (w, l)=>{
        if(round.length === 2) place.set(l.id, 2); else if(round.length <= 4) place.set(l.id, 3);
        next.push(w); k += 2;
        const el = w === a ? pa : pb;
        el.classList.add("is-win"); (w === a ? pb : pa).classList.add("is-lose");
        setTimeout(show, REDUCED ? 0 : 320);
      };
      pa.addEventListener("click", ()=> pick(a, b)); pb.addEventListener("click", ()=> pick(b, a));
      dlg.replaceChildren(close,
        h("p", { class: "p-duel-step", id: "duelHead", text: stageName(round.length) + (games > 1 ? " · " + T("poll.gameOf", { k: g, m: games }) : "") }),
        h("div", { class: "p-duel-pair" }, pa, h("span", { class: "p-duel-vs", "aria-hidden": "true", text: "VS" }), pb));
      pa.focus();
    }
    function finish(w){
      place.set(w.id, 1);
      P.mine = new Map([...place].filter(([, v])=> v <= 3));
      const ok = h("button", { type: "button", class: "btn", text: T("poll.done") });
      ok.addEventListener("click", ()=> dlg.close());
      const img = w.image && P.img.get(w.image);
      dlg.replaceChildren(close, h("div", { class: "p-duel-end" },
        h("span", { class: "p-trophy", "aria-hidden": "true" }, ico("sparkle")),
        h("p", { class: "p-duel-k", id: "duelHead", text: T("poll.champion") }),
        img ? h("img", { class: "p-duel-endimg", src: img, alt: "" }) : null,
        h("p", { class: "p-duel-v", text: w.label }),
        h("p", { class: "p-hint", text: T("poll.bracketSaved") }), ok));
      ok.focus();
      queueSave(0);
      render(P.d);
    }
    dlg.showModal();
    show();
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
    const S = { kind: ["date", "place"].includes(qs.get("kind")) ? qs.get("kind") : "choice", close: "none", mode: "plain", uploads: new Set() };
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
    // 哪些天：全部、只要平日、只要週末，或「自己挑」：跳出月曆一天一天勾
    S.dmode = "all"; S.days = new Set();
    const DMODES = [["all", "poll.dAll"], ["weekday", "poll.dWeekday"], ["weekend", "poll.dWeekend"], ["custom", "poll.dCustom"]];
    const dmodes = h("div", { class: "p-closes p-modes p-dmodes", role: "radiogroup", "aria-label": T("poll.dWhich") },
      DMODES.map(([k, name])=> h("button", { type: "button", role: "radio", class: "p-close p-mode", "data-dm": k, "aria-checked": String(k === "all"), text: T(name) })));
    const dayCount = h("p", { class: "p-sub", "aria-live": "polite" });
    const rangeBox = h("div", { class: "p-two" },
      h("div", null, h("label", { for: "pFrom", text: T("poll.from") }), from),
      h("div", null, h("label", { for: "pTo", text: T("poll.to") }), to));
    const pickedBox = h("div", { class: "p-picked", hidden: "" });
    const dateBox = h("div", { class: "p-field p-daterange" }, dmodes, rangeBox, pickedBox, dayCount);
    function paintDmode(){
      dmodes.querySelectorAll(".p-mode").forEach((b)=> b.setAttribute("aria-checked", String(b.dataset.dm === S.dmode)));
      rangeBox.hidden = S.dmode === "custom"; pickedBox.hidden = S.dmode !== "custom";
      if(S.dmode === "custom"){
        const list = [...S.days].sort();
        const edit = h("button", { type: "button", class: "sbs-btn p-picked-edit" }, ico("calendar"), T(list.length ? "poll.dEdit" : "poll.dPick"));
        edit.addEventListener("click", openDayPicker);
        pickedBox.replaceChildren(
          list.length ? h("div", { class: "p-picked-chips" }, list.slice(0, 40).map((d)=> h("span", { class: "p-picked-chip", text: dayLabel(d) })), list.length > 40 ? h("span", { class: "p-picked-chip", text: "+" + (list.length - 40) }) : null) : null,
          edit);
      }
      showDays();
    }
    dmodes.addEventListener("click", (e)=>{ const b = e.target.closest(".p-mode"); if(!b) return; S.dmode = b.dataset.dm; paintDmode(); if(S.dmode === "custom" && !S.days.size) openDayPicker(); });
    // 月曆：一次一個月，可以往後翻；點一下勾、再點一下取消；最多 62 天
    function openDayPicker(){
      const picked = new Set(S.days);
      const today0 = iso(new Date());
      let view = new Date(); view.setDate(1);
      if(picked.size){ const first = [...picked].sort()[0]; view = new Date(first + "T00:00:00"); view.setDate(1); }
      const dlg = h("dialog", { class: "p-cal", "aria-label": T("poll.dPick") });
      const head = h("p", { class: "p-cal-title" });
      const prev = h("button", { type: "button", class: "p-cal-nav", "aria-label": T("poll.prevMonth") }, "‹");
      const next = h("button", { type: "button", class: "p-cal-nav", "aria-label": T("poll.nextMonth") }, "›");
      const grid = h("div", { class: "p-cal-grid", role: "grid" });
      const count = h("p", { class: "p-sub p-cal-count", "aria-live": "polite" });
      const clear = h("button", { type: "button", class: "sbs-btn", text: T("poll.dClear") });
      const done = h("button", { type: "button", class: "btn p-cal-done", text: T("poll.done") });
      const WK = T("poll.week").split(",");
      function draw(){
        head.textContent = T("poll.monthTitle", { y: view.getFullYear(), m: view.getMonth() + 1 });
        const now = new Date(); prev.disabled = view.getFullYear() === now.getFullYear() && view.getMonth() === now.getMonth();
        const cells = WK.map((w, k)=> h("span", { class: "p-cal-wk" + (k === 0 || k === 6 ? " is-we" : ""), text: w }));
        const first = new Date(view); const pad0 = first.getDay();
        for(let k = 0; k < pad0; k++) cells.push(h("span", { class: "p-cal-pad" }));
        const last = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
        for(let dd = 1; dd <= last; dd++){
          const x = new Date(view.getFullYear(), view.getMonth(), dd), id = iso(x);
          const on = picked.has(id), past = id < today0;
          const b = h("button", { type: "button", class: "p-cal-d" + (on ? " is-on" : "") + (id === today0 ? " is-today" : "") + ([0, 6].includes(x.getDay()) ? " is-we" : ""),
            "aria-pressed": String(on), "data-d": id, disabled: past ? "" : null, "aria-label": dayLabel(id) }, String(dd));
          b.addEventListener("click", ()=>{
            if(picked.has(id)) picked.delete(id);
            else if(picked.size >= 62){ count.textContent = T("poll.tooManyDays"); return; }
            else picked.add(id);
            b.classList.toggle("is-on", picked.has(id)); b.setAttribute("aria-pressed", String(picked.has(id)));
            paintCount();
          });
          cells.push(b);
        }
        grid.replaceChildren(...cells);
        paintCount();
      }
      function paintCount(){ count.textContent = picked.size ? T("poll.dayCount", { n: picked.size }) : T("poll.dTapHint"); }
      prev.addEventListener("click", ()=>{ view.setMonth(view.getMonth() - 1); draw(); });
      next.addEventListener("click", ()=>{ view.setMonth(view.getMonth() + 1); draw(); });
      clear.addEventListener("click", ()=>{ picked.clear(); draw(); });
      done.addEventListener("click", ()=>{ S.days = picked; dlg.close(); });
      dlg.addEventListener("close", ()=>{ dlg.remove(); paintDmode(); });
      dlg.append(h("div", { class: "p-cal-head" }, prev, head, next), grid, count, h("div", { class: "p-cal-foot" }, clear, done));
      document.body.append(dlg);
      dlg.showModal();
      draw();
    }
    // 說明
    const note = h("textarea", { id: "pNote", rows: "2", maxlength: "500", placeholder: T("poll.notePh") });
    // 設定
    const sw = (id, name, hint)=> h("label", { class: "p-switch", for: id },
      h("span", { class: "p-switch-t" }, h("span", { class: "p-switch-name", text: T(name) }), h("span", { class: "p-switch-hint", text: T(hint) })),
      h("input", { type: "checkbox", id, role: "switch" }));
    const multi = sw("pMulti", "poll.optMulti", "poll.optMultiHint"), allowAdd = sw("pAdd", "poll.optAdd", "poll.optAddHint");
    const blind = sw("pBlind", "poll.optBlind", "poll.optBlindHint"), anon = sw("pAnon", "poll.optAnon", "poll.optAnonHint");
    const veto = sw("pVeto", "poll.optVeto", "poll.optVetoHint");
    // 投票方式：一般、排序、滑卡、對決（挑日期沒有）；複選只有一般才有
    const MODES = [["plain", "poll.modePlain", "poll.modePlainHint"], ["ranked", "poll.modeRanked", "poll.optRankedHint"], ["swipe", "poll.modeSwipe", "poll.modeSwipeHint"], ["bracket", "poll.modeBracket", "poll.modeBracketHint"]];
    const modeChips = h("div", { class: "p-closes p-modes", role: "radiogroup", "aria-label": T("poll.voteMode") },
      MODES.map(([k, name])=> h("button", { type: "button", role: "radio", class: "p-close p-mode", "data-m": k, "aria-checked": String(S.mode === k), text: T(name) })));
    const modeHint = h("p", { class: "p-sub", "aria-live": "polite" });
    const modeBox = h("div", { class: "p-field" }, h("label", { text: T("poll.voteMode") }), modeChips, modeHint);
    function paintMode(){
      modeChips.querySelectorAll(".p-mode").forEach((b)=> b.setAttribute("aria-checked", String(b.dataset.m === S.mode)));
      modeHint.textContent = T(MODES.find((m)=> m[0] === S.mode)[2]);
      if(S.mode !== "plain") multi.querySelector("input").checked = false;
      multi.hidden = S.mode !== "plain" || S.kind === "date";
    }
    modeChips.addEventListener("click", (e)=>{ const b = e.target.closest(".p-mode"); if(!b) return; S.mode = b.dataset.m; paintMode(); });
    // 截止
    const CLOSE = [["none", "poll.closeNone"], ["1h", "poll.close1h"], ["tonight", "poll.closeTonight"], ["noon", "poll.closeNoon"], ["1d", "poll.close1d"], ["3d", "poll.close3d"], ["7d", "poll.close7d"], ["custom", "poll.closeCustom"]];
    // 自訂：日期＋時間，到分鐘
    const pad = (x)=> String(x).padStart(2, "0");
    const local = (x)=> x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate()) + "T" + pad(x.getHours()) + ":" + pad(x.getMinutes());
    // 自訂：上面一排日子（今天起兩週）、下面一排常用時間，各自最後一格可以挑別的；最下面寫清楚是哪天幾點、還有多久
    const ymd = (x)=> local(x).slice(0, 10);
    const d0 = new Date(Date.now() + 2 * 86400e3);
    S.cd = ymd(d0); S.ct = "21:00";
    const WEEK = T("poll.week").split(",");
    const dayRow = h("div", { class: "p-cday-row", role: "radiogroup", "aria-label": T("poll.cDate") });
    for(let i = 0; i < 14; i++){
      const x = new Date(); x.setDate(x.getDate() + i);
      dayRow.append(h("button", { type: "button", role: "radio", class: "p-cday", "data-d": ymd(x), "aria-checked": "false" },
        h("span", { class: "p-cday-w", text: i === 0 ? T("poll.today") : i === 1 ? T("poll.tomorrow") : x.getDate() === 1 ? (x.getMonth() + 1) + "/1" : T("poll.dayW", { w: WEEK[x.getDay()] }) }),
        h("span", { class: "p-cday-n", text: String(x.getDate()) })));
    }
    const otherDate = h("input", { type: "date", id: "pCloseDate", min: ymd(new Date()), "aria-label": T("poll.otherDate") });
    dayRow.append(h("label", { class: "p-cday p-cother", for: "pCloseDate" }, ico("calendar"), h("span", { class: "p-cday-w", text: T("poll.otherDate") }), otherDate));
    const TIMES = ["09:00", "12:00", "18:00", "21:00", "23:59"];
    const timeRow = h("div", { class: "p-ctime-row", role: "radiogroup", "aria-label": T("poll.cTime") },
      TIMES.map((x)=> h("button", { type: "button", role: "radio", class: "p-ctime", "data-t": x, "aria-checked": "false", text: x })));
    const otherTime = h("input", { type: "time", id: "pCloseTime", step: "60", "aria-label": T("poll.otherTime") });
    const otherTimeT = h("span", { text: T("poll.otherTime") });
    timeRow.append(h("label", { class: "p-ctime p-cother", for: "pCloseTime" }, ico("clock"), otherTimeT, otherTime));
    const customSum = h("p", { class: "p-csum", "aria-live": "polite" });
    const customBox = h("div", { class: "p-close-custom", hidden: "" },
      h("p", { class: "p-ck", text: T("poll.cDate") }), dayRow, h("p", { class: "p-ck", text: T("poll.cTime") }), timeRow, customSum);
    const customAt = { focus(){ (dayRow.querySelector('[aria-checked="true"]') || dayRow.firstChild).focus(); } };
    function paintCustom(){
      dayRow.querySelectorAll(".p-cday[data-d]").forEach((b)=> b.setAttribute("aria-checked", String(b.dataset.d === S.cd)));
      const inRow = !!dayRow.querySelector('.p-cday[data-d="' + S.cd + '"]');
      otherDate.value = inRow ? "" : S.cd; otherDate.parentElement.classList.toggle("is-on", !inRow);
      timeRow.querySelectorAll(".p-ctime[data-t]").forEach((b)=> b.setAttribute("aria-checked", String(b.dataset.t === S.ct)));
      const tIn = TIMES.includes(S.ct);
      otherTime.value = tIn ? "" : S.ct; otherTime.parentElement.classList.toggle("is-on", !tIn);
      otherTimeT.textContent = tIn ? T("poll.otherTime") : S.ct;
    }
    dayRow.addEventListener("click", (e)=>{ const b = e.target.closest(".p-cday[data-d]"); if(!b) return; S.cd = b.dataset.d; paintClose(); });
    timeRow.addEventListener("click", (e)=>{ const b = e.target.closest(".p-ctime[data-t]"); if(!b) return; S.ct = b.dataset.t; paintClose(); });
    ["input", "change"].forEach((ev)=>{
      otherDate.addEventListener(ev, ()=>{ if(otherDate.value && otherDate.value !== S.cd){ S.cd = otherDate.value; paintClose(); } });
      otherTime.addEventListener(ev, ()=>{ if(otherTime.value && otherTime.value !== S.ct){ S.ct = otherTime.value; paintClose(); } });
    });
    // 「其他」那格：點了直接開系統的選擇器
    [otherDate, otherTime].forEach((inp)=> inp.parentElement.addEventListener("click", (e)=>{ if(e.target !== inp && inp.showPicker){ e.preventDefault(); try{ inp.showPicker(); }catch(x){ inp.focus(); } } }));
    const closeAt = (k)=>{
      const n = new Date();
      if(k === "custom"){ const x = S.cd && S.ct ? new Date(S.cd + "T" + S.ct) : null; return x && !isNaN(x) ? x : null; }
      if(k === "1h") return new Date(+n + 3600e3);
      if(k === "noon"){ const x = new Date(n); x.setDate(x.getDate() + 1); x.setHours(12, 0, 0, 0); return x; }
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
      optBox, dateBox, modeBox,
      h("div", { class: "p-field" }, h("label", { for: "pNote", text: T("poll.note") }), note),
      h("div", { class: "p-field" }, h("label", { text: T("poll.settings") }), h("div", { class: "sbs-list p-switches" }, multi, veto, allowAdd, blind, anon)),
      h("div", { class: "p-field" }, h("label", { text: T("poll.closeLabel") }), closeChips, customBox, closeHint),
      err, go);
    main.replaceChildren(form);

    function optRow(value){
      const input = h("input", { type: "text", maxlength: "80", value: value || "", placeholder: T("poll.optionPh", { n: optList.children.length + 1 }), "aria-label": T("poll.optionN", { n: optList.children.length + 1 }), enterkeyhint: "next" });
      const rm = h("button", { type: "button", class: "p-rm", "aria-label": T("poll.removeOption") }, ico("x"));
      const file = h("input", { type: "file", accept: "image/*", hidden: "" });
      const pic = h("button", { type: "button", class: "p-rm p-pic", "aria-label": T("poll.addImage"), title: T("poll.addImage") }, ico("camera"));
      const find = h("button", { type: "button", class: "p-rm p-find", "aria-label": T("poll.findPlace"), title: T("poll.findPlace") }, ico("search"));
      const extra = h("div", { class: "p-optx" });
      const li = h("li", null, input, find, pic, rm, file, extra);
      pic.addEventListener("click", ()=> file.click());
      file.addEventListener("change", ()=>{ const fl = file.files && file.files[0]; file.value = ""; if(fl) attachImage(li, fl); });
      find.addEventListener("click", ()=> findPlace(li, true));
      // 挑地點：打字就自動出現建議（停 0.4 秒才查）；選了以後同一個字不再跳
      let tm = 0;
      input.addEventListener("input", ()=>{
        if(S.kind !== "place") return;
        clearTimeout(tm);
        if(li.dataset.lat && input.value.trim() !== li.dataset.picked){ delete li.dataset.lat; delete li.dataset.lng; delete li.dataset.addr; paintExtra(li); }
        if(input.value.trim().length < 2){ li.querySelector(".p-geo")?.remove(); return; }
        tm = setTimeout(()=> findPlace(li, false), 400);
      });
      input.addEventListener("keydown", (e)=>{
        if(e.key === "ArrowDown"){ const b = li.querySelector(".p-geo-b"); if(b){ e.preventDefault(); b.focus(); } }
        else if(e.key === "Escape") li.querySelector(".p-geo")?.remove();
      });
      li.addEventListener("focusout", ()=> setTimeout(()=>{ if(!li.contains(document.activeElement)) li.querySelector(".p-geo")?.remove(); }, 150));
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
    // 圖片：縮到最長邊 1024、轉 webp（不支援就 jpg），選了就先傳上去；送出時等還沒傳完的
    function paintExtra(li){
      const ex = li.querySelector(".p-optx");
      const kids = [];
      if(li.dataset.img || li.dataset.busy){
        const th = h("span", { class: "p-thumb" + (li.dataset.busy ? " is-busy" : "") },
          li.dataset.preview ? h("img", { src: li.dataset.preview, alt: "" }) : null,
          li.dataset.busy ? h("span", { class: "p-thumb-t", text: T("poll.uploading") }) : null);
        const x = h("button", { type: "button", class: "p-thumb-x", "aria-label": T("poll.removeImage") }, ico("x"));
        x.addEventListener("click", ()=>{ delete li.dataset.img; delete li.dataset.preview; delete li.dataset.busy; li.dataset.gen = (+li.dataset.gen || 0) + 1; paintExtra(li); });
        kids.push(h("span", { class: "p-thumb-wrap" }, th, li.dataset.busy ? null : x));
      }
      if(li.dataset.lat){
        const x = h("button", { type: "button", class: "p-geo-x", "aria-label": T("poll.clearPlace") }, ico("x"));
        x.addEventListener("click", ()=>{ delete li.dataset.lat; delete li.dataset.lng; delete li.dataset.addr; paintExtra(li); });
        kids.push(h("span", { class: "p-geo-on" }, ico("pin"), h("span", { text: li.dataset.addr || (li.dataset.lat + ", " + li.dataset.lng) }), x));
      }
      const res = ex.querySelector(".p-geo");
      ex.replaceChildren(...kids, res || "");
    }
    async function shrink(fl){
      const bmp = await createImageBitmap(fl);
      const sc = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      let blob = await new Promise((r)=> c.toBlob(r, "image/webp", 0.82));
      if(!blob || blob.type !== "image/webp") blob = await new Promise((r)=> c.toBlob(r, "image/jpeg", 0.85));
      return { blob, preview: c.toDataURL("image/jpeg", 0.6) };
    }
    function attachImage(li, fl){
      if(!/^image\//.test(fl.type)){ err.textContent = T("poll.imageFailed"); return; }
      const gen = li.dataset.gen = (+li.dataset.gen || 0) + 1;
      li.dataset.busy = "1"; delete li.dataset.img; paintExtra(li);
      const job = (async ()=>{
        try{
          const { blob, preview } = await shrink(fl);
          if(String(gen) !== li.dataset.gen) return;
          li.dataset.preview = preview; paintExtra(li);
          const path = gid + "/" + crypto.randomUUID() + (blob.type === "image/webp" ? ".webp" : ".jpg");
          const { error } = await sb.storage.from("poll-images").upload(path, blob, { contentType: blob.type, upsert: false });
          if(String(gen) !== li.dataset.gen) return;
          if(error) throw error;
          li.dataset.img = path;
        }catch(e){ if(String(gen) === li.dataset.gen){ delete li.dataset.preview; err.textContent = T("poll.imageFailed"); } }
        finally{ if(String(gen) === li.dataset.gen){ delete li.dataset.busy; paintExtra(li); } }
      })();
      S.uploads.add(job); job.finally(()=> S.uploads.delete(job));
    }
    // 地點：用名稱搜（OpenStreetMap 資料，Photon 專門給邊打邊查用），挑一個結果存座標和地址
    let geoSeq = 0;
    async function findPlace(li, manual){
      const input = li.querySelector("input[type=text]"), q = input.value.trim();
      const ex = li.querySelector(".p-optx");
      if(!q){ if(manual) input.focus(); return; }
      if(li.dataset.picked === q && !manual) return;
      const seq = ++geoSeq;
      let box = ex.querySelector(".p-geo");
      if(!box){ box = h("div", { class: "p-geo", role: "listbox", "aria-label": T("poll.findPlace") }); ex.append(box); }
      if(manual || !box.children.length) box.replaceChildren(h("p", { class: "p-sub", text: T("poll.searching") }));
      try{
        const ask = async (qq, n, at)=> (((await (await fetch("https://photon.komoot.io/api/?limit=" + n + "&q=" + encodeURIComponent(qq) + (at ? "&lat=" + at[1] + "&lon=" + at[0] + "&zoom=12&location_bias_scale=0.1" : ""))).json()).features) || []).filter((x)=> x.geometry && x.geometry.coordinates);
        let list = await ask(q, 5);
        // 「一蘭 台北」這種「店名＋地區」查不到：先查地區在哪，再查店名、靠近那裡的排前面
        const parts = q.split(/\s+/).filter(Boolean);
        if(!list.length && parts.length > 1){
          const area = (await ask(parts.slice(1).join(" "), 1))[0];
          const c = area && area.geometry.coordinates;
          list = await ask(parts[0], 12, c);
          if(c) list = list.map((x)=> [x, km([c[1], c[0]], [x.geometry.coordinates[1], x.geometry.coordinates[0]])]).sort((p, r)=> p[1] - r[1]).map((p)=> p[0]);
          list = list.slice(0, 5);
        }
        if(seq !== geoSeq || !box.isConnected) return;
        if(!list.length){ box.replaceChildren(h("p", { class: "p-sub", text: T("poll.noPlace") })); return; }
        box.replaceChildren(...list.map((r)=>{
          const pr = r.properties || {}, [lng, lat] = r.geometry.coordinates;
          const name = pr.name || [pr.street, pr.housenumber].filter(Boolean).join(" ") || pr.city || q;
          const addr = [[pr.street, pr.housenumber].filter(Boolean).join(" "), pr.district, pr.city, pr.state, pr.country]
            .filter((x, k, a)=> x && x !== name && a.indexOf(x) === k).join(", ");
          const b = h("button", { type: "button", role: "option", class: "p-geo-b" }, ico("pin"),
            h("span", { class: "p-geo-t" }, h("b", { text: name }), addr ? h("small", { text: addr }) : null));
          b.addEventListener("click", ()=>{
            li.dataset.lat = String(Math.round(lat * 1e6) / 1e6); li.dataset.lng = String(Math.round(lng * 1e6) / 1e6);
            li.dataset.addr = (addr || name).slice(0, 300);
            input.value = name.slice(0, 80); li.dataset.picked = input.value.trim();
            box.remove(); paintExtra(li); input.focus();
          });
          b.addEventListener("keydown", (e)=>{
            if(e.key === "ArrowDown"){ e.preventDefault(); (b.nextElementSibling || b).focus(); }
            else if(e.key === "ArrowUp"){ e.preventDefault(); (b.previousElementSibling || input).focus(); }
            else if(e.key === "Escape"){ box.remove(); input.focus(); }
          });
          return b;
        }));
      }catch(e){ if(seq === geoSeq && box.isConnected) box.replaceChildren(h("p", { class: "p-sub is-bad", text: T("poll.placeFailed") })); }
    }
    function renumber(){
      [...optList.children].forEach((li, i)=>{ const inp = li.querySelector("input[type=text]"); inp.placeholder = T(S.kind === "place" ? "poll.placePh" : "poll.optionPh", { n: i + 1 }); inp.setAttribute("aria-label", T("poll.optionN", { n: i + 1 })); });
      addOpt.hidden = optList.children.length >= 20;
    }
    optList.append(optRow(), optRow());
    renumber();
    addOpt.addEventListener("click", ()=>{ optList.append(optRow()); renumber(); optList.lastElementChild.querySelector("input").focus(); });

    function dateList(){
      if(S.dmode === "custom") return [...S.days].sort();
      if(!from.value || !to.value || to.value < from.value) return [];
      const out = [];
      const d = new Date(from.value + "T00:00:00"), last = new Date(to.value + "T00:00:00");
      for(; d <= last && out.length < 400; d.setDate(d.getDate() + 1)){
        if(S.dmode === "weekend" && ![0, 6].includes(d.getDay())) continue;
        if(S.dmode === "weekday" && [0, 6].includes(d.getDay())) continue;
        out.push(iso(d));
      }
      return out;
    }
    function showDays(){
      const n = dateList().length;
      if(S.dmode === "custom"){ dayCount.textContent = n ? T("poll.dayCount", { n }) : ""; dayCount.classList.remove("is-bad"); return; }
      dayCount.textContent = !from.value || !to.value ? "" : to.value < from.value ? T("poll.toEarly") : n > 62 ? T("poll.tooManyDays") : T("poll.dayCount", { n });
      dayCount.classList.toggle("is-bad", !!to.value && (to.value < from.value || n > 62 || n === 0));
    }
    from.addEventListener("change", ()=>{ if(!to.value || to.value < from.value) to.value = from.value; showDays(); });
    to.addEventListener("change", showDays);

    function paintKind(){
      kinds.querySelectorAll(".p-kind").forEach((b)=> b.setAttribute("aria-checked", String(b.dataset.k === S.kind)));
      optBox.hidden = S.kind === "date"; dateBox.hidden = S.kind !== "date";
      allowAdd.hidden = veto.hidden = modeBox.hidden = S.kind === "date";
      multi.hidden = S.kind === "date" || S.mode !== "plain";
      form.classList.toggle("is-place", S.kind === "place");
      title.placeholder = T(S.kind === "date" ? "poll.questionPhDate" : S.kind === "place" ? "poll.questionPhPlace" : "poll.questionPh");
      optList.querySelectorAll("input[type=text]").forEach((inp, i)=>{ inp.placeholder = T(S.kind === "place" ? "poll.placePh" : "poll.optionPh", { n: i + 1 }); });
      sugg.replaceChildren(...T(SUGGEST[S.kind]).split(",").map((s)=>{ const b = h("button", { type: "button", class: "p-sugg-b", text: s }); b.addEventListener("click", ()=>{ title.value = s; title.focus(); err.textContent = ""; }); return b; }));
    }
    kinds.addEventListener("click", (e)=>{ const b = e.target.closest(".p-kind"); if(!b) return; S.kind = b.dataset.k; paintKind(); err.textContent = ""; });
    kinds.addEventListener("keydown", (e)=>{
      if(!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault(); const order = ["choice", "date", "place"], step = ["ArrowLeft", "ArrowUp"].includes(e.key) ? 2 : 1; S.kind = order[(order.indexOf(S.kind) + step) % 3]; paintKind(); kinds.querySelector(`[data-k="${S.kind}"]`).focus();
    });
    function paintClose(){
      closeChips.querySelectorAll(".p-close").forEach((b)=> b.setAttribute("aria-checked", String(b.dataset.k === S.close)));
      customBox.hidden = S.close !== "custom";
      const at = closeAt(S.close);
      if(S.close === "custom"){
        paintCustom();
        const ms = at ? at - Date.now() : -1, dd = Math.floor(ms / 86400e3), hh = Math.floor(ms % 86400e3 / 3600e3), mi = Math.max(1, Math.round(ms % 3600e3 / 60e3));
        customSum.replaceChildren(ico("clock"),
          h("b", { text: at ? (at.getMonth() + 1) + "/" + at.getDate() + T("poll.weekWrap", { w: WEEK[at.getDay()] }) + " " + pad(at.getHours()) + ":" + pad(at.getMinutes()) : "—" }),
          h("span", { text: ms < 5 * 60e3 ? T("poll.closeTooSoon") : dd >= 1 ? T("poll.leftDays", { d: dd, h: hh }) : hh >= 1 ? T("poll.leftHours", { h: hh, m: mi % 60 }) : T("poll.leftMins", { m: mi }) }));
        customSum.classList.toggle("is-bad", ms < 5 * 60e3);
      }
      const blindOn = blind.querySelector("input").checked;
      const bad = S.close === "custom" && (!at || at - Date.now() < 5 * 60e3);
      closeHint.classList.toggle("is-bad", bad);
      if(bad){ closeHint.textContent = ""; return; }
      if(S.close === "custom"){ closeHint.textContent = blindOn ? T("poll.customRevealBlind") : ""; return; }
      closeHint.textContent = at ? T("poll.closeWhen", { d: (at.getMonth() + 1) + "/" + at.getDate() + " " + String(at.getHours()).padStart(2, "0") + ":" + String(at.getMinutes()).padStart(2, "0") })
        : blindOn ? T("poll.closeNoneBlind") : T("poll.closeNoneHint");
    }
    closeChips.addEventListener("click", (e)=>{ const b = e.target.closest(".p-close"); if(!b) return; S.close = b.dataset.k; paintClose(); if(S.close === "custom") customAt.focus(); });
    blind.querySelector("input").addEventListener("change", paintClose);
    paintKind(); paintMode(); paintClose();
    // 從活動表單「日期／地點還沒定？」來的：問題先填好
    if(qs.get("title")) title.value = qs.get("title").slice(0, 120);
    form.addEventListener("input", ()=>{ err.textContent = ""; });

    form.addEventListener("submit", async (e)=>{
      e.preventDefault();
      const q = title.value.trim();
      if(!q){ err.textContent = T("poll.needTitle"); title.focus(); return; }
      let options;
      if(S.kind !== "date"){
        if(S.uploads.size){ go.disabled = true; go.textContent = T("poll.uploading"); await Promise.allSettled([...S.uploads]); go.disabled = false; go.textContent = T("poll.create"); }
        const rows = [...optList.children].map((li)=>{
          const label = li.querySelector("input[type=text]").value.trim();
          if(!label) return null;
          const x = { label };
          if(li.dataset.img) x.image = li.dataset.img;
          if(S.kind === "place" && li.dataset.lat){ x.lat = Number(li.dataset.lat); x.lng = Number(li.dataset.lng); if(li.dataset.addr) x.address = li.dataset.addr; }
          return Object.keys(x).length > 1 ? x : label;
        }).filter(Boolean);
        options = rows.map((x)=> typeof x === "string" ? x : x.label);
        S.rows = rows;
        if(options.length < 2){ err.textContent = T("poll.needTwo"); (optList.querySelector("input:placeholder-shown") || optList.querySelector("input")).focus(); return; }
        if(new Set(options.map((s)=> s.toLowerCase())).size < options.length){ err.textContent = T("poll.dupOption"); return; }
        options = S.rows;
      } else {
        options = dateList();
        if(S.dmode === "custom"){ if(!options.length){ err.textContent = T("poll.dNeedPick"); openDayPicker(); return; } }
        else if(!from.value || !to.value){ err.textContent = T("poll.needDates"); (from.value ? to : from).focus(); return; }
        if(!options.length){ err.textContent = T("poll.noDays"); return; }
        if(options.length > 62){ err.textContent = T("poll.tooManyDays"); return; }
      }
      const at = closeAt(S.close);
      if(S.close === "custom" && (!at || at - Date.now() < 5 * 60e3)){ err.textContent = T("poll.closeTooSoon"); customAt.focus(); return; }
      const label = go.textContent;
      go.disabled = true; go.textContent = T("poll.creating");
      const { data: id, error } = await sb.rpc("create_poll", {
        p_group_id: gid, p_kind: S.kind, p_title: q, p_note: note.value.trim() || null,
        p_multi: S.kind !== "date" && S.mode === "plain" && multi.querySelector("input").checked, p_blind: blind.querySelector("input").checked,
        p_anonymous: anon.querySelector("input").checked, p_allow_add: S.kind !== "date" && allowAdd.querySelector("input").checked,
        p_closes_at: at ? at.toISOString() : null, p_options: options,
        p_ranked: S.kind !== "date" && S.mode === "ranked", p_swipe: S.kind !== "date" && S.mode === "swipe", p_bracket: S.kind !== "date" && S.mode === "bracket",
        p_veto: S.kind !== "date" && veto.querySelector("input").checked });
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
