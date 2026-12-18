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
  const { h, ico, dayLabel, closesText, avatar, ynName, numFmt, median, kindIcon } = window.GPoll;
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
    if(!gid || !UUID.test(gid)){
      const r = await sb.rpc("my_group_id");
      if(r.error){ if(window.sbNet && sbNet.lost()) sbNet.screen(); else fail("poll.loadFailed"); return; }
      gid = r.data;
    }
    if(!gid){ fail("poll.noGroup"); return; }
    if(qs.get("new")) return newPoll(gid);
    return listPolls(gid);
  }

  /* =====================================================================
     一個投票
     ===================================================================== */
  const P = { id: null, d: null, img: new Map(), here: null, deckDone: false, mapKey: "", mapSec: null, mine: new Map(), numv: null, numBad: false, dirty: false, saving: false, timer: 0, seenReveal: false, ch: null, armed: null };

  async function openPoll(id){
    P.id = id;
    setTitle("poll.title");
    try{ P.seenReveal = localStorage.getItem("poll-revealed:" + id) === "1"; }catch(e){}
    await load(true);
    listen();
    // 回到這頁：重讀（還沒送出的選擇會留著）
    document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState === "visible" && !P.saving) load(); });
    // 選了還沒按「送出」就要離開：問一下（不會自動幫你存）
    window.addEventListener("beforeunload", (e)=>{ if(P.dirty){ e.preventDefault(); e.returnValue = ""; } });
  }
  async function load(first){
    const { data, error } = await sb.rpc("poll_detail", { p_poll: P.id });
    if(error){ if(first){ if(window.sbNet && sbNet.lost()) sbNet.screen(); else fail("poll.loadFailed"); } return; }
    window.sbRefresh = ()=> load();
    if(!data){ fail(first ? "poll.notFound" : "poll.deleted"); if(P.ch){ sb.removeChannel(P.ch); P.ch = null; } return; }
    const was = P.d;
    P.d = data;
    // 自己的票：沒有還沒存的修改時，以資料庫為準
    if(!P.dirty) resetMine(data);
    $("back").href = "/group/index.html";
    await signImages(data.options);
    render(was);
  }
  // 自己的票回到資料庫裡的樣子（數字投票另外記填的數字）
  function resetMine(d){
    P.mine = new Map((d.mine || []).map((x)=> [x.o, x.v]));
    P.numv = d.kind === "number" && d.mine && d.mine[0] && d.mine[0].n != null ? Number(d.mine[0].n) : null;
    P.numBad = false;
  }
  // 選項的圖片放在私人 bucket：拿一小時有效的網址（拿過的記著，快到期就換新的）
  async function signImages(opts){
    const old = Date.now() - (P.imgAt || 0) > 50 * 60000;
    const need = (opts || []).map((o)=> o.image).filter((x)=> x && (old || !P.img.has(x)));
    if(!need.length || !sb.storage) return;
    try{
      const { data } = await sb.storage.from("poll-images").createSignedUrls(need, 3600);
      if(old && data) P.imgAt = Date.now();
      (data || []).forEach((x)=>{ if(x && x.signedUrl) P.img.set(x.path, x.signedUrl); });
    }catch(e){}
  }
  // 即時更新：有人投票、結束、刪除這個投票時重讀（半秒內的合在一起）
  function listen(){
    if(!sb.channel) return;
    let tm = 0;
    const poke = ()=>{ clearTimeout(tm); tm = setTimeout(()=>{ if(!P.saving) load(); else poke(); }, 500); };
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
    // 盲投剛出結果、這台還沒看過：先蓋住（票數、頭像、誰贏都藏起來），點一下才翻開
    const covered = d.revealed && d.blind && !P.seenReveal && (d.voters || []).length > 0;
    const revealNow = !!P.playReveal;
    P.playReveal = false;
    // 重畫前記下：每個選項的票數條長度、投票進度條、每個選項上已經有的頭像（重畫後從舊的長到新的、新頭像彈進來）
    const was = prev ? snapshot() : null;
    const deck = d.swipe ? swipeDeck(d) : null;
    const kids = [hero(d), covered ? coverCard(d) : d.revealed ? resultCard(d) : null, d.revealed && !d.open && !covered ? eventLink(d) : null,
      d.kind === "place" ? placeMap(d) : null, d.bracket ? bracketPanel(d) : null,
      d.kind === "date" ? dateBoard(d) : d.kind === "yesno" ? ynBoard(d) : d.kind === "number" ? numBoard(d) : d.score || d.points ? rateBoard(d) : deck || choiceBoard(d), people(d), ownerActions(d)];
    // 正在填數字時別人投了票：留著正在打的那一格（不然游標會跳掉）
    const typing = document.activeElement && document.activeElement.id === "pNum" ? document.activeElement : null;
    if(typing) kids.filter(Boolean).forEach((k)=>{ const x = k.querySelector("#pNum"); if(x) x.replaceWith(typing); });
    // 重畫（投票存好、別人投了）：不要再跑一次整頁的淡入，圖片沿用已經載好的那張，不然每點一下整頁都會閃
    if(prev){
      main.classList.add("is-still");
      const imgs = new Map([...main.querySelectorAll("img[src]")].map((x)=> [x.getAttribute("src"), x]));
      kids.filter(Boolean).forEach((k)=> k.querySelectorAll("img[src]").forEach((x)=>{ const old = imgs.get(x.getAttribute("src")); if(old){ imgs.delete(x.getAttribute("src")); old.className = x.className; x.replaceWith(old); } }));
    }
    main.replaceChildren(...kids.filter(Boolean));
    if(typing) typing.focus();
    // 骰子剛擲出來（自己擲的，或別人擲了、即時更新進來）：結果卡轉一下再停
    if(prev && !prev.tiebreak && d.tiebreak && !REDUCED){ const r = main.querySelector(".p-result"); if(r) r.classList.add("is-dice-landed"); }
    main.classList.toggle("is-covered", covered);
    main.classList.toggle("is-revealing", revealNow && !REDUCED);
    if(revealNow && !REDUCED){ clearTimeout(P.revealT); P.revealT = setTimeout(()=> main.classList.remove("is-revealing"), 2600); }
    // 票數變了：長條、進度條從舊的長度滑到新的長度；剛投的人頭像彈進來
    if(was && !REDUCED) settle(was);
    paintBar();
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
    const kind = d.kind === "date" ? T("poll.kindDate") : d.kind === "place" ? T("poll.kindPlace") : d.kind === "yesno" ? T("poll.kindYesno") : d.kind === "number" ? T("poll.kindNumber")
      : d.multi ? (d.max_picks ? T("poll.kindUpTo", { n: d.max_picks }) : T("poll.kindMulti")) : d.ranked || d.swipe || d.bracket || d.score || d.points ? T("poll.kindChoice") : T("poll.kindSingle");
    return [
      h("span", { class: "p-chip" }, ico(d.kind === "date" ? "calendar" : d.kind === "place" ? "pin" : d.kind === "yesno" ? "thumb" : d.kind === "number" ? "hash" : "list"), kind),
      d.score ? h("span", { class: "p-chip" }, ico("star"), T("poll.scoreChip")) : null,
      d.points ? h("span", { class: "p-chip" }, ico("coins"), T("poll.pointsChip")) : null,
      d.threshold != null && d.open ? h("span", { class: "p-chip" }, ico("zap"), d.threshold === 0 ? T("poll.thrMajorityChip") : T("poll.thrChip", { n: d.threshold })) : null,
      d.limited ? h("span", { class: "p-chip" }, ico("users"), T("poll.limitedChip", { n: (d.eligible || []).length })) : null,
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
  // 蓋住的結果：一張大卡「結果出爐了」，點了翻開（記在這台，之後不再蓋）
  function coverCard(d){
    const b = h("button", { type: "button", class: "p-cover" },
      h("span", { class: "p-cover-ico", "aria-hidden": "true" }, ico("eyeoff")),
      h("span", { class: "p-cover-t" }, h("b", { text: T("poll.coverTitle") }), h("span", { text: T("poll.coverHint", { n: (d.voters || []).length }) })));
    b.addEventListener("click", ()=>{
      P.seenReveal = true;
      try{ localStorage.setItem("poll-revealed:" + P.id, "1"); }catch(e){}
      const go = ()=>{ P.playReveal = true; render(P.d); const r = main.querySelector(".p-result"); if(r) r.scrollIntoView({ block: "nearest", behavior: REDUCED ? "auto" : "smooth" }); };
      if(REDUCED) return go();
      b.classList.add("is-opening");
      setTimeout(go, 420);
    });
    return h("section", { class: "p-cover-wrap" }, b);
  }
  function resultCard(d){
    const n = (d.eligible || []).length;
    if(!(d.voters || []).length) return d.open ? null : h("section", { class: "p-result is-empty" }, h("p", { text: T("poll.noVotes") }));
    if(d.kind === "number") return numResult(d);
    if(d.kind === "yesno") return ynResult(d);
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
        h("p", { class: "p-result-s", text: d.score || d.points ? T("poll.diceFromTie", { list: ties.map((x)=> x.o.label).join("、") }) : T(d.ranked ? "poll.diceFromPts" : "poll.diceFrom", { list: ties.map((x)=> x.o.label).join("、"), n: opts[0].n }) })));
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
        h("p", { class: "p-result-s", text: d.score ? T("poll.scoreOf", { a: (opts[0].n / 100).toFixed(1), n: opts[0].f }) : d.points ? T("poll.pointsGot", { n: opts[0].n, f: opts[0].f })
          : isPts(d) ? T("poll.pointsOf", { n: opts[0].n, f: opts[0].f }) : T("poll.votesOf", { n: opts[0].n, m: n }) }),
        tie && !d.open ? (rollBtn || h("p", { class: "p-result-s", text: T("poll.diceWait") })) : null));
  }
  // 選項依結果排：一般投票看票數；排序投票看總分，同分再看幾個人排第 1（f）；
  // 評分看平均（×100），同分看幾個人評；點數看總點數，同分看幾個人給
  const isPts = (d)=> !!(d.ranked || d.bracket);
  const hasF = (d)=> !!(d.ranked || d.bracket || d.score || d.points);
  // 被否決的選項出局：不算進結果
  const isOut = (d, id)=> !!((tallyMap(d).get(id) || {}).out);
  function rankedOpts(d){
    const tm = tallyMap(d);
    return d.options.filter((o)=> !(tm.get(o.id) || {}).out).map((o)=> ({ o, n: (tm.get(o.id) || {}).yes || 0, f: hasF(d) ? (tm.get(o.id) || {}).maybe || 0 : 0 }))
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
    if(d.kind === "number") return null;
    if(d.kind === "yesno"){ const t = ynCounts(d); return t.y > t.n ? {} : null; }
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
      if(o.url) side.push(linkBtn(o));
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
      h("p", { class: "p-hint", text: !d.open ? T("poll.closedHint") : !canVote ? cantText(d) : d.ranked ? T("poll.pickRank", { n: Math.min(3, d.options.length) }) : d.bracket ? T("poll.bracketBoard") : d.swipe ? T("poll.pickSwipe") : d.multi ? (d.max_picks ? T("poll.pickUpTo", { n: d.max_picks }) : T("poll.pickMany")) : T("poll.pickOne") }),
      d.veto && d.open && canVote ? h("p", { class: "p-hint" }, ico("ban"), T(d.my_veto ? "poll.vetoUsed" : "poll.vetoHint")) : null,
      d.blind && !d.revealed ? h("p", { class: "p-hint is-blind" }, ico("eyeoff"), T("poll.blindHint")) : null);
    return h("section", { class: "p-board" }, head, list, d.open && d.allow_add && d.kind !== "date" && d.options.length < 20 ? addOption() : null);
  }
  // 選項附的連結：旁邊一個小按鈕，開新分頁
  function linkBtn(o){
    let host = "";
    try{ host = new URL(o.url).hostname.replace(/^www\./, ""); }catch(e){}
    return h("a", { class: "p-map p-link", href: o.url, target: "_blank", rel: "noopener noreferrer nofollow", "aria-label": T("poll.openLink", { o: o.label, h: host }), title: host || o.url }, ico("link"));
  }
  const cantText = (d)=> T(d.limited ? "poll.notInVoters" : "poll.cantVote");

  /* ---------- 評分（每個選項 1～5 顆星）、點數分配（每人 10 點） ---------- */
  function rateBoard(d){
    const tm = tallyMap(d), mm = memberMap(d);
    const canVote = d.open && (d.eligible || []).includes(d.me);
    const ballots = new Map();
    (d.ballots || []).forEach((b)=>{ if(!ballots.has(b.o)) ballots.set(b.o, []); ballots.get(b.o).push(b.m); });
    const used = [...P.mine.values()].reduce((a, b)=> a + b, 0), left = 10 - used;
    const max = Math.max(0, ...d.options.map((o)=> (tm.get(o.id) || {}).yes || 0));
    const opts = rankedOpts(d), top = opts[0];
    const list = h("div", { class: "p-opts", role: "group", "aria-label": d.title });
    d.options.forEach((o, i)=>{
      const t = tm.get(o.id) || {}, mine = P.mine.get(o.id) || 0;
      const img = o.image && P.img.get(o.image);
      const who = (ballots.get(o.id) || []).map((m)=> mm.get(m)).filter(Boolean);
      const lead = d.revealed && top && top.n > 0 && (d.tiebreak && !d.open ? o.id === d.tiebreak : (t.yes || 0) === top.n && (t.maybe || 0) === top.f);
      const stat = !d.revealed || !t.maybe ? null : d.score ? T("poll.avgOf", { a: ((t.yes || 0) / 100).toFixed(1), n: t.maybe }) : T("poll.ptsBy", { n: t.yes || 0, f: t.maybe });
      let ctl;
      if(d.score){
        ctl = h("span", { class: "p-stars", role: "radiogroup", "aria-label": T("poll.rateOf", { o: o.label }) },
          [1, 2, 3, 4, 5].map((k)=>{
            const b = h("button", { type: "button", role: "radio", class: "p-star" + (k <= mine ? " is-on" : ""), "data-o": o.id, "data-k": String(k), "aria-checked": String(k === mine),
              "aria-label": T("poll.starsN", { n: k }), disabled: canVote ? null : "" }, ico(k <= mine ? "starfill" : "star"));
            b.addEventListener("click", ()=>{ if(P.mine.get(o.id) === k) P.mine.delete(o.id); else P.mine.set(o.id, k); queueSave(); repaintRate(b); });
            return b;
          }));
      } else {
        const minus = h("button", { type: "button", class: "p-step-b", "data-o": o.id, "data-k": "-", "aria-label": T("poll.ptsMinus", { o: o.label }), disabled: canVote && mine > 0 ? null : "" }, "−");
        const plus = h("button", { type: "button", class: "p-step-b", "data-o": o.id, "data-k": "+", "aria-label": T("poll.ptsPlus", { o: o.label }), disabled: canVote && left > 0 ? null : "" }, "+");
        minus.addEventListener("click", ()=>{ const v = (P.mine.get(o.id) || 0) - 1; if(v > 0) P.mine.set(o.id, v); else P.mine.delete(o.id); queueSave(); repaintRate(minus); });
        plus.addEventListener("click", ()=>{ const now = [...P.mine.values()].reduce((a, b)=> a + b, 0); if(now >= 10){ sayBriefly(T("poll.pointsOut")); return; } P.mine.set(o.id, (P.mine.get(o.id) || 0) + 1); queueSave(); repaintRate(plus); });
        ctl = h("span", { class: "p-step", role: "group", "aria-label": T("poll.ptsOf", { o: o.label, n: mine }) }, minus, h("b", { class: "p-step-n" + (mine ? " is-on" : ""), text: String(mine) }), plus);
      }
      const row = h("div", { class: "p-opt p-rate" + (mine ? " is-on" : "") + (lead ? " is-lead" : "") + (img ? " has-img" : ""), "data-o": o.id, style: "--i:" + i },
        d.revealed ? h("span", { class: "p-opt-bar", style: "--w:" + (d.score ? (t.yes || 0) / 500 : max ? (t.yes || 0) / max : 0).toFixed(3), "aria-hidden": "true" }) : null,
        h("span", { class: "p-opt-main" },
          img ? h("img", { class: "p-opt-img", src: img, alt: "", loading: "lazy", decoding: "async" }) : null,
          h("span", { class: "p-opt-label", text: o.label }),
          stat ? h("span", { class: "p-opt-sub", text: stat }) : null,
          who.length ? h("span", { class: "p-faces", "aria-label": who.map((m)=> m.name).join("、") }, who.slice(0, 6).map((m)=> avatar(m, "xs")), who.length > 6 ? h("span", { class: "p-more", text: "+" + (who.length - 6) }) : null) : null),
        ctl);
      const side = [];
      if(d.kind === "place"){
        const q = o.lat != null ? o.lat + "," + o.lng : o.label;
        side.push(h("a", { class: "p-map", href: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q), target: "_blank", rel: "noopener", "aria-label": T("poll.openMap", { o: o.label }), title: T("poll.openMap", { o: o.label }) }, ico("pin")));
      }
      if(o.url) side.push(linkBtn(o));
      list.append(side.length ? h("div", { class: "p-opt-wrap" }, row, ...side) : row);
    });
    const head = h("div", { class: "p-board-head" },
      h("p", { class: "p-hint", text: !d.open ? T("poll.closedHint") : !canVote ? cantText(d) : d.score ? T("poll.pickScore") : T("poll.pickPoints") }),
      d.points && d.open && canVote ? h("p", { class: "p-left" + (left === 0 ? " is-done" : ""), "aria-live": "polite" }, ico("coins"), T(left ? "poll.pointsLeft" : "poll.pointsAllUsed", { n: left })) : null,
      d.blind && !d.revealed ? h("p", { class: "p-hint is-blind" }, ico("eyeoff"), T("poll.blindHint")) : null);
    return h("section", { class: "p-board p-rateboard" }, head, list, d.open && d.allow_add && d.options.length < 20 ? addOption() : null);
  }
  // 點了星星或加減：只重畫這一塊，焦點留在同一顆按鈕上
  function repaintRate(btn){
    const k = btn.dataset.k, o = btn.dataset.o;
    const old = main.querySelector(".p-rateboard");
    if(!old) return;
    const nb = rateBoard(P.d);
    nb.querySelectorAll(".p-opt").forEach((x)=> x.style.animation = "none");
    old.replaceWith(nb);
    const same = nb.querySelector('[data-o="' + CSS.escape(o) + '"][data-k="' + CSS.escape(k) + '"]');
    if(same && !same.disabled) same.focus();
    else { const row = nb.querySelector('.p-opt[data-o="' + CSS.escape(o) + '"] button:not([disabled])'); if(row) row.focus(); }
  }

  /* ---------- 是／否快問：兩個大按鈕（可加棄權） ---------- */
  function ynCounts(d){
    const tm = tallyMap(d), c = (lab)=>{ const o = d.options.find((x)=> x.label === lab); return o ? (tm.get(o.id) || {}).yes || 0 : 0; };
    return { y: c("yes"), n: c("no"), a: c("abstain") };
  }
  function ynBoard(d){
    const tm = tallyMap(d), mm = memberMap(d);
    const canVote = d.open && (d.eligible || []).includes(d.me);
    const t = ynCounts(d), done = !d.open && d.revealed;
    const ballots = new Map();
    (d.ballots || []).forEach((b)=>{ if(!ballots.has(b.o)) ballots.set(b.o, []); ballots.get(b.o).push(b.m); });
    const btn = (o)=>{
      const on = P.mine.has(o.id), count = (tm.get(o.id) || {}).yes || 0;
      const who = (ballots.get(o.id) || []).map((m)=> mm.get(m)).filter(Boolean);
      const win = done && ((o.label === "yes" && t.y > t.n) || (o.label === "no" && t.n > t.y));
      const b = h("button", { type: "button", class: "p-opt p-yn is-" + o.label + (on ? " is-on" : "") + (win ? " is-lead" : ""), "data-o": o.id, "aria-pressed": String(on), disabled: canVote ? null : "" },
        h("span", { class: "p-yn-ico", "aria-hidden": "true" }, ico(o.label === "yes" ? "check" : o.label === "no" ? "x" : "more")),
        h("span", { class: "p-yn-t", text: ynName(o.label) }),
        d.revealed ? h("span", { class: "p-yn-n", text: T("poll.nVotes", { n: count }) }) : null,
        who.length ? h("span", { class: "p-faces", "aria-label": who.map((m)=> m.name).join("、") }, who.slice(0, 6).map((m)=> avatar(m, "xs")), who.length > 6 ? h("span", { class: "p-more", text: "+" + (who.length - 6) }) : null) : null);
      b.addEventListener("click", ()=> pickChoice(o.id));
      return b;
    };
    const main2 = d.options.filter((o)=> o.label !== "abstain"), ab = d.options.find((o)=> o.label === "abstain");
    const sum = t.y + t.n;
    const bar = d.revealed && sum ? h("div", { class: "p-yn-bar", role: "img", "aria-label": T("poll.ynSplit", { y: t.y, n: t.n }) },
      h("span", { class: "is-yes", style: "--w:" + (t.y / sum).toFixed(3) }), h("span", { class: "is-no", style: "--w:" + (t.n / sum).toFixed(3) })) : null;
    return h("section", { class: "p-board p-ynboard" },
      h("div", { class: "p-board-head" },
        h("p", { class: "p-hint", text: !d.open ? T("poll.closedHint") : !canVote ? cantText(d) : T("poll.pickYn") }),
        d.blind && !d.revealed ? h("p", { class: "p-hint is-blind" }, ico("eyeoff"), T("poll.blindHint")) : null),
      h("div", { class: "p-opts p-yn-row", role: "group", "aria-label": d.title }, main2.map(btn)), bar,
      ab ? h("div", { class: "p-opts p-yn-ab" }, btn(ab)) : null);
  }
  function ynResult(d){
    const t = ynCounts(d);
    if(!(t.y + t.n + t.a)) return null;
    const pass = t.y > t.n, fail = t.n > t.y;
    const k = d.open ? T("poll.leadingNow") : T("poll.winner");
    const v = pass ? T("poll.ynPassT") : fail ? T("poll.ynFailT") : T("poll.ynTieT");
    return h("section", { class: "p-result" + (d.open ? " is-live" : "") + (!pass && !fail ? " is-tie" : "") + (fail ? " is-no" : "") },
      h("span", { class: "p-trophy", "aria-hidden": "true" }, ico(d.open ? "sparkle" : pass ? "check" : fail ? "x" : "users")),
      h("div", null,
        h("p", { class: "p-result-k", text: k }),
        h("p", { class: "p-result-v", text: v }),
        h("p", { class: "p-result-s", text: T("poll.ynStats", { y: t.y, n: t.n }) + (t.a ? T("poll.ynAbstainN", { a: t.a }) : "") })));
  }

  /* ---------- 預算／數字：每人填一個數字，揭曉後看中位數和範圍 ---------- */
  function numStats(d){
    const a = (d.nums || []).map(Number).filter((x)=> isFinite(x));
    if(!a.length) return null;
    return { md: median(a), avg: a.reduce((x, y)=> x + y, 0) / a.length, min: Math.min(...a), max: Math.max(...a), n: a.length, list: a };
  }
  const withUnit = (d, v)=> numFmt(v) + (d.unit ? " " + d.unit : "");
  function numResult(d){
    const st = numStats(d);
    if(!st) return null;
    return h("section", { class: "p-result p-numres" + (d.open ? " is-live" : "") },
      h("span", { class: "p-trophy", "aria-hidden": "true" }, ico(d.open ? "sparkle" : "hash")),
      h("div", null,
        h("p", { class: "p-result-k", text: T(d.open ? "poll.numSoFar" : "poll.numMedian") }),
        h("p", { class: "p-result-v", text: withUnit(d, st.md) }),
        h("p", { class: "p-result-s", text: T("poll.numStats", { avg: withUnit(d, Math.round(st.avg * 100) / 100), min: numFmt(st.min), max: withUnit(d, st.max), n: st.n }) })));
  }
  function numBoard(d){
    const canVote = d.open && (d.eligible || []).includes(d.me), o = d.options[0];
    const st = d.revealed ? numStats(d) : null, mm = memberMap(d);
    const err = h("p", { class: "p-sub is-bad", "aria-live": "polite" });
    const input = h("input", { type: "text", inputmode: "decimal", id: "pNum", class: "p-num-in", autocomplete: "off", enterkeyhint: "done",
      placeholder: T("poll.numPh"), value: P.numv != null ? String(P.numv) : "", disabled: canVote ? null : "", "aria-describedby": "pNumErr" });
    err.id = "pNumErr";
    input.addEventListener("input", ()=>{
      const raw = input.value.replace(/[,，\s]/g, "");
      if(raw === ""){ P.mine.clear(); P.numv = null; P.numBad = false; }
      else {
        const x = Number(raw);
        if(!isFinite(x) || x < 0 || x > 1e9){ P.numBad = true; }
        else { P.numBad = false; P.numv = Math.round(x * 100) / 100; if(o) P.mine = new Map([[o.id, 1]]); }
      }
      input.setAttribute("aria-invalid", String(P.numBad));
      err.textContent = P.numBad ? T("poll.numBad") : "";
      queueSave();
    });
    input.addEventListener("keydown", (e)=>{ if(e.key === "Enter" && !e.isComposing){ e.preventDefault(); if(P.dirty && !P.numBad) save(); } });
    const field = h("label", { class: "p-num", for: "pNum" }, input, d.unit ? h("span", { class: "p-num-u", text: d.unit }) : null);
    let spread = null;
    if(st){
      const span = st.max - st.min || 1, pos = (v)=> st.max === st.min ? 0.5 : (v - st.min) / span;
      const counts = new Map(); st.list.forEach((v)=> counts.set(v, (counts.get(v) || 0) + 1));
      spread = h("div", { class: "p-numline", role: "img", "aria-label": T("poll.numStats", { avg: withUnit(d, Math.round(st.avg * 100) / 100), min: numFmt(st.min), max: withUnit(d, st.max), n: st.n }) },
        h("span", { class: "p-numline-track", "aria-hidden": "true" },
          [...counts].map(([v, c])=> h("span", { class: "p-numline-dot" + (c > 1 ? " is-many" : ""), style: "--x:" + pos(v).toFixed(3) + ";--c:" + c })),
          h("span", { class: "p-numline-md", style: "--x:" + pos(st.md).toFixed(3) })),
        h("span", { class: "p-numline-lo", text: numFmt(st.min) }), h("span", { class: "p-numline-hi", text: numFmt(st.max) }));
    }
    const rows = d.revealed && !d.anonymous ? (d.ballots || []).filter((b)=> b.n != null).sort((a, b)=> Number(b.n) - Number(a.n)).map((b)=>{
      const m = mm.get(b.m);
      return m ? h("li", { class: "p-numrow" }, avatar(m, "sm"), h("span", { class: "p-numrow-n", text: m.name }), h("b", { text: withUnit(d, Number(b.n)) })) : null;
    }).filter(Boolean) : [];
    return h("section", { class: "p-board p-numboard" },
      h("div", { class: "p-board-head" },
        h("p", { class: "p-hint", text: !d.open ? T("poll.closedHint") : !canVote ? cantText(d) : T("poll.numHint") }),
        d.blind && !d.revealed ? h("p", { class: "p-hint is-blind" }, ico("eyeoff"), T("poll.blindHint")) : null),
      d.open && canVote ? field : null, d.open && canVote ? err : null, spread,
      rows.length ? h("ol", { class: "p-numrows" }, rows) : null);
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
    if(d.multi){
      if(P.mine.has(o)) P.mine.delete(o);
      else if(d.max_picks && P.mine.size >= d.max_picks){ sayBriefly(T("poll.maxReached", { n: d.max_picks })); return; }
      else P.mine.set(o, 1);
    }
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
    const same = P.d.my_veto === o;
    let res;
    try{ res = await sb.rpc("cast_veto", { p_poll: P.id, p_option: same ? null : o }); }catch(e){ res = { error: e }; }
    if(res.error || res.data !== "OK"){ sayBriefly(T(res.data === "CLOSED" ? "poll.closedNow" : "poll.saveFailed")); return load(); }
    sayBriefly(T(same ? "poll.vetoUndone" : "poll.vetoSaved"));
    // 否決的那個選項，資料庫已經把你的票拿掉了；還沒送出的選擇也跟著拿掉
    if(!same && P.mine.has(o)){ P.mine.delete(o); if(P.d.ranked){ let k = 1; [...P.mine].sort((a, b)=> a[1] - b[1]).forEach(([id])=> P.mine.set(id, k++)); } }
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
      const ok = h("button", { type: "button", class: "btn", text: T(P.d.voters && P.d.voters.includes(P.d.me) ? "poll.updateVote" : "poll.submitVote") });
      ok.addEventListener("click", ()=>{ dlg.close(); save(); });
      const img = w.image && P.img.get(w.image);
      dlg.replaceChildren(close, h("div", { class: "p-duel-end" },
        h("span", { class: "p-trophy", "aria-hidden": "true" }, ico("sparkle")),
        h("p", { class: "p-duel-k", id: "duelHead", text: T("poll.champion") }),
        img ? h("img", { class: "p-duel-endimg", src: img, alt: "" }) : null,
        h("p", { class: "p-duel-v", text: w.label }),
        h("p", { class: "p-hint", text: T("poll.bracketConfirm") }), ok));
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
        h("p", { class: "p-hint", text: !d.open ? T("poll.closedHint") : !canVote ? cantText(d) : T("poll.dateHint") }),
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

  /* ---------- 存票：點選項只是先選好，按下面的「送出投票」才存 ---------- */
  function queueSave(){
    P.dirty = true;
    say("");
    paintBar();
  }
  // 下面那條：還沒送出時出現；取消＝回到資料庫裡的票
  function paintBar(){
    let bar = $("voteBar");
    // 改回跟已經送出的一樣：不用再送
    if(P.dirty && P.d && !P.saving && !P.numBad){
      const was = new Map((P.d.mine || []).map((x)=> [x.o, x.v]));
      const savedN = P.d.kind === "number" && P.d.mine && P.d.mine[0] && P.d.mine[0].n != null ? Number(P.d.mine[0].n) : null;
      if(was.size === P.mine.size && [...P.mine].every(([k, v])=> was.get(k) === v) && (P.d.kind !== "number" || savedN === P.numv)) P.dirty = false;
    }
    const d = P.d, show = !!(d && P.dirty && d.open && (d.eligible || []).includes(d.me));
    if(!bar){
      if(!show) return;
      const undo = h("button", { type: "button", class: "sbs-btn p-bar-undo", text: T("poll.discard") });
      const go = h("button", { type: "button", class: "btn p-bar-go" });
      bar = h("div", { class: "p-bar", id: "voteBar", role: "region", "aria-label": T("poll.unsent") },
        h("span", { class: "p-bar-t", text: T("poll.unsent") }), undo, go);
      undo.addEventListener("click", ()=>{ P.dirty = false; resetMine(P.d); P.deckDone = false; if(document.activeElement && document.activeElement.id === "pNum") document.activeElement.blur(); render(P.d); });
      go.addEventListener("click", ()=> save());
      document.body.append(bar);
    }
    const voted = (d && d.voters || []).includes(d && d.me);
    const go = bar.querySelector(".p-bar-go");
    go.textContent = T(!P.mine.size ? (voted ? "poll.withdrawVote" : "poll.submitVote") : voted ? "poll.updateVote" : "poll.submitVote");
    go.disabled = !!P.saving || !!P.numBad || (!P.mine.size && !voted);
    bar.hidden = !show;
    document.body.classList.toggle("has-votebar", show);
  }
  async function save(){
    if(P.saving || P.numBad) return;
    P.saving = true; P.dirty = false;
    say(T("poll.saving")); paintBar();
    const votes = [...P.mine].map(([o, v])=> P.d.kind === "number" ? { o, v, n: P.numv } : { o, v });
    let res;
    try{ res = await sb.rpc("cast_vote", { p_poll: P.id, p_votes: votes }); }catch(e){ res = { error: e }; }
    P.saving = false;
    if(res.error){ P.dirty = true; say(T("poll.saveFailed"), true); paintBar(); return; }
    if(res.data === "CLOSED"){ say(""); if(window.showToast) showToast(T("poll.closedNow")); P.dirty = false; return load(); }
    if(res.data !== "OK"){ P.dirty = true; say(T("poll.saveFailed"), true); paintBar(); return; }
    sayBriefly(votes.length ? T("poll.saved") : T("poll.withdrawn"));
    if(P.dirty){ paintBar(); return; } // 送出的時候又改了：等你再按一次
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
  // 截止時間的選法（發起、編輯共用）：一排常用的；「自訂」打開一個日期＋一個時間，下面寫清楚是哪天幾點、還有多久。
  // start：原本的截止時間（編輯時）→ 停在「自訂」；沒有 → 不設
  function closePicker(start){
    const pad = (x)=> String(x).padStart(2, "0");
    const ymd = (x)=> x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate());
    const hm = (x)=> pad(x.getHours()) + ":" + pad(x.getMinutes());
    const WEEK = T("poll.week").split(",");
    const at = (k)=>{
      const n = new Date();
      if(k === "1h") return new Date(+n + 3600e3);
      if(k === "noon"){ const x = new Date(n); x.setDate(x.getDate() + 1); x.setHours(12, 0, 0, 0); return x; }
      if(k === "tonight"){ const x = new Date(n); x.setHours(23, 59, 0, 0); return x - n > 30 * 60e3 ? x : null; }
      if(k === "1d") return new Date(+n + 86400e3);
      if(k === "3d") return new Date(+n + 3 * 86400e3);
      if(k === "7d") return new Date(+n + 7 * 86400e3);
      return null;
    };
    const CLOSE = [["none", "poll.closeNone"], ["1h", "poll.close1h"], ["tonight", "poll.closeTonight"], ["noon", "poll.closeNoon"], ["1d", "poll.close1d"], ["3d", "poll.close3d"], ["7d", "poll.close7d"], ["custom", "poll.closeCustom"]];
    let kind = start ? "custom" : "none";
    const def = start || (()=>{ const x = new Date(Date.now() + 2 * 86400e3); x.setHours(21, 0, 0, 0); return x; })();
    const el = h("div", { class: "p-closes", role: "radiogroup", "aria-label": T("poll.closeLabel") },
      CLOSE.filter(([k])=> k !== "tonight" || at("tonight")).map(([k, name])=> h("button", { type: "button", role: "radio", class: "p-close", "data-k": k, "aria-checked": String(kind === k), text: T(name) })));
    const date = h("input", { type: "date", id: "pCloseDate", min: ymd(new Date()), value: ymd(def), "aria-label": T("poll.cDate") });
    const time = h("input", { type: "time", id: "pCloseTime", step: "60", value: hm(def), "aria-label": T("poll.cTime") });
    const sum = h("p", { class: "p-csum", "aria-live": "polite" });
    const custom = h("div", { class: "p-close-custom", hidden: kind === "custom" ? null : "" },
      h("div", { class: "p-cpick" },
        h("label", { class: "p-cfield", for: "pCloseDate" }, ico("calendar"), date),
        h("label", { class: "p-cfield", for: "pCloseTime" }, ico("clock"), time)), sum);
    const listeners = [];
    const value = ()=>{ if(kind !== "custom") return at(kind); const x = date.value && time.value ? new Date(date.value + "T" + time.value) : null; return x && !isNaN(x) ? x : null; };
    const valid = ()=>{ const x = value(); return kind !== "custom" || (!!x && x - Date.now() >= 5 * 60e3); };
    function paint(){
      el.querySelectorAll(".p-close").forEach((b)=> b.setAttribute("aria-checked", String(b.dataset.k === kind)));
      custom.hidden = kind !== "custom";
      if(kind === "custom"){
        const x = value(), ms = x ? x - Date.now() : -1, dd = Math.floor(ms / 86400e3), hh = Math.floor(ms % 86400e3 / 3600e3), mi = Math.max(1, Math.round(ms % 3600e3 / 60e3));
        sum.replaceChildren(
          h("b", { text: x ? (x.getMonth() + 1) + "/" + x.getDate() + T("poll.weekWrap", { w: WEEK[x.getDay()] }) + " " + hm(x) : "—" }),
          h("span", { text: ms < 5 * 60e3 ? T("poll.closeTooSoon") : dd >= 1 ? T("poll.leftDays", { d: dd, h: hh }) : hh >= 1 ? T("poll.leftHours", { h: hh, m: mi % 60 }) : T("poll.leftMins", { m: mi }) }));
        sum.classList.toggle("is-bad", ms < 5 * 60e3);
      }
      listeners.forEach((f)=> f());
    }
    el.addEventListener("click", (e)=>{ const b = e.target.closest(".p-close"); if(!b) return; kind = b.dataset.k; paint(); });
    ["input", "change"].forEach((ev)=>{ date.addEventListener(ev, paint); time.addEventListener(ev, paint); });
    // 點整格就打開系統的日期／時間選擇器
    [date, time].forEach((inp)=> inp.parentElement.addEventListener("click", (e)=>{ if(e.target !== inp && inp.showPicker){ e.preventDefault(); try{ inp.showPicker(); }catch(x){ inp.focus(); } } }));
    paint();
    return { el, custom, at: value, valid, kind: ()=> kind, focus: ()=> date.focus(), onChange: (f)=> listeners.push(f) };
  }

  /* ---------- 發起和編輯共用的設定 ---------- */
  const chipRow = (cls, label, items, cur, onPick)=>{
    const row = h("div", { class: "p-closes " + cls, role: "radiogroup", "aria-label": label },
      items.map(([v, text])=> h("button", { type: "button", role: "radio", class: "p-close", "data-v": v == null ? "" : String(v), "aria-checked": String(v === cur), text })));
    row.addEventListener("click", (e)=>{ const b = e.target.closest(".p-close"); if(!b) return; const v = b.dataset.v === "" ? null : b.dataset.v; row.querySelectorAll(".p-close").forEach((x)=> x.setAttribute("aria-checked", String(x === b))); onPick(v); });
    return row;
  };
  // 每人最多選幾個（複選才有）
  function maxPicksBox(cur){
    let v = cur == null ? null : Number(cur);
    const items = [[null, T("poll.maxNone")], ...[...new Set([2, 3, 4, 5].concat(v || []))].sort((a, b)=> a - b).map((n)=> [n, String(n)])];
    const el = h("div", { class: "p-subset", hidden: "" }, h("p", { class: "p-subset-t", text: T("poll.maxPicks") }),
      chipRow("p-maxpicks", T("poll.maxPicks"), items, v, (x)=>{ v = x == null ? null : Number(x); }));
    return { el, value: ()=> v };
  }
  // 提早定案：有一個選項的票數到了就直接結束（0＝過半數）
  function thresholdBox(cur, extra){
    let v = cur == null ? null : Number(cur);
    const hint = h("p", { class: "p-sub", "aria-live": "polite" });
    const paint = ()=>{ hint.textContent = (v == null ? T("poll.thrNoneHint") : v === 0 ? T("poll.thrMajorityHint") : T("poll.thrNHint", { n: v })) + (v != null && extra ? "\n" + extra : ""); };
    const ns = [...new Set([2, 3, 5].concat(v || []))].sort((a, b)=> a - b);
    const el = h("div", { class: "p-field" }, h("label", { text: T("poll.threshold") }),
      chipRow("p-thr", T("poll.threshold"), [[null, T("poll.thrNone")], ["majority", T("poll.thrMajority")], ...ns.map((n)=> [n, T("poll.thrN", { n })])], v === 0 ? "majority" : v,
        (x)=>{ v = x == null ? null : x === "majority" ? 0 : Number(x); paint(); }), hint);
    paint();
    return { el, value: ()=> v };
  }
  // 誰可以投：所有人，或指定的人（只列有帳號的成員）。picked＝一開始選了誰（null＝所有人）；locked＝投過票、不能拿掉的人
  function whoBox(gid, picked, locked){
    let who = picked ? "some" : "all", people = null;
    const on = new Set(picked || []);
    const list = h("div", { class: "p-who-list", role: "group", "aria-label": T("poll.whoPick"), hidden: "" });
    const hint = h("p", { class: "p-sub", "aria-live": "polite" });
    const el = h("div", { class: "p-field" }, h("label", { text: T("poll.who") }),
      chipRow("p-who", T("poll.who"), [["all", T("poll.whoAll")], ["some", T("poll.whoSome")]], who, (v)=>{ who = v; paint(); }), list, hint);
    function paint(){
      list.hidden = who !== "some";
      hint.classList.toggle("is-bad", who === "some" && !!people && !on.size);
      hint.textContent = who !== "some" ? T("poll.whoAllHint") : !people ? T("poll.whoLoading") : !on.size ? T("poll.whoNone") : T("poll.whoN", { n: on.size }) + (people.some((m)=> locked && locked.has(m.id)) ? "\n" + T("poll.whoLocked") : "");
    }
    sb.from("members").select("id, name, nickname, avatar_url, user_id").eq("group_id", gid).is("left_at", null).is("merged_into", null).then(({ data })=>{
      if(!data) return;
      people = data.filter((m)=> m.user_id).map((m)=> ({ id: m.id, name: m.nickname || m.name, avatar: m.avatar_url }));
      const ids = new Set(people.map((m)=> m.id));
      if(picked) on.forEach((id)=>{ if(!ids.has(id)) on.delete(id); }); else ids.forEach((id)=> on.add(id));
      list.replaceChildren(...people.map((m)=>{
        const b = h("button", { type: "button", class: "p-who-b", "aria-pressed": String(on.has(m.id)), "data-m": m.id }, avatar(m, "sm"), h("span", { text: m.name }));
        if(locked && locked.has(m.id)) b.disabled = true;
        b.addEventListener("click", ()=>{ if(on.has(m.id)) on.delete(m.id); else on.add(m.id); b.setAttribute("aria-pressed", String(on.has(m.id))); paint(); });
        return b;
      }));
      paint();
    }, ()=>{});
    paint();
    return { el, bad: ()=> who === "some" && !on.size, focus: ()=> list.querySelector("button:not(:disabled)")?.focus(),
      // undefined＝名單還沒讀到，不要動；null＝所有人
      value: ()=> who !== "some" ? null : !people ? undefined : on.size < people.length ? [...on] : null };
  }
  function remindSwitch(id, on){
    const inp = h("input", { type: "checkbox", id, role: "switch" }); inp.checked = !!on;
    return h("label", { class: "p-switch", for: id },
      h("span", { class: "p-switch-t" }, h("span", { class: "p-switch-name", text: T("poll.optRemind") }), h("span", { class: "p-switch-hint", text: T("poll.optRemindHint") })), inp);
  }

  // 發起人改名稱和設定：複選（一般投票才有）、盲投、匿名（開了就不能關）、截止時間
  function editPoll(d){
    const plain = (d.kind === "choice" || d.kind === "place") && !d.ranked && !d.swipe && !d.bracket && !d.score && !d.points;
    const sw = (id, name, hint, on, lock)=>{
      const inp = h("input", { type: "checkbox", id, role: "switch" });
      inp.checked = !!on; if(lock) inp.disabled = true;
      return h("label", { class: "p-switch", for: id },
        h("span", { class: "p-switch-t" }, h("span", { class: "p-switch-name", text: T(name) }), h("span", { class: "p-switch-hint", text: T(hint) })), inp);
    };
    const title = h("input", { id: "peTitle", type: "text", maxlength: "120", autocomplete: "off", value: d.title });
    const multi = plain ? sw("peMulti", "poll.optMulti", "poll.optMultiHint", d.multi) : null;
    const blind = sw("peBlind", "poll.optBlind", "poll.optBlindHint", d.blind);
    const anon = sw("peAnon", "poll.optAnon", d.anonymous ? "poll.anonLocked" : "poll.optAnonHint", d.anonymous, d.anonymous);
    const maxPick = plain ? maxPicksBox(d.max_picks) : null;
    const canThr = d.kind === "date" || d.kind === "yesno" || plain || d.swipe;
    const thr = canThr ? thresholdBox(d.threshold, (d.voters || []).length ? T("poll.thrEditHint") : "") : null;
    const voters = whoBox(d.group_id, d.limited ? d.eligible : null, new Set(d.voters || []));
    const unit = d.kind === "number" ? h("input", { id: "peUnit", type: "text", maxlength: "12", autocomplete: "off", placeholder: T("poll.unitPh"), value: d.unit || "" }) : null;
    const remind = remindSwitch("peRemind", d.closes_at ? d.remind_before : true);
    const remindBox = h("div", { class: "sbs-list p-switches p-remind-box" }, remind);
    // 截止：跟發起時一樣的選法；原本有截止時間就停在「自訂」那天那時
    const picker = closePicker(d.closes_at ? new Date(d.closes_at) : null);
    const err = h("p", { class: "g-err", role: "alert" });
    const cancel = h("button", { type: "button", class: "sbs-btn", text: T("poll.discard") });
    const go = h("button", { type: "submit", class: "btn", text: T("poll.editSave") });
    const form = h("form", { class: "p-edit-form", novalidate: "" },
      h("p", { class: "p-duel-step", id: "peHead", text: T("poll.editTitle") }),
      h("div", { class: "p-field" }, h("label", { for: "peTitle", text: T("poll.question") }), title),
      unit ? h("div", { class: "p-field" }, h("label", { for: "peUnit", text: T("poll.unit") }), unit) : null,
      h("div", null, h("div", { class: "sbs-list p-switches" }, multi, blind, anon), maxPick && maxPick.el),
      thr && thr.el, voters.el,
      h("div", { class: "p-field" }, h("label", { text: T("poll.closeLabel") }), picker.el, picker.custom, remindBox), err,
      h("div", { class: "p-edit-acts" }, cancel, go));
    const paintEdit = ()=>{ if(maxPick) maxPick.el.hidden = !multi.querySelector("input").checked; remindBox.hidden = !picker.at(); };
    if(multi) multi.querySelector("input").addEventListener("change", paintEdit);
    picker.onChange(paintEdit); paintEdit();
    const dlg = h("dialog", { class: "p-duel p-edit-dlg", "aria-labelledby": "peHead" }, form);
    cancel.addEventListener("click", ()=> dlg.close());
    dlg.addEventListener("close", ()=> dlg.remove());
    form.addEventListener("input", ()=>{ err.textContent = ""; });
    form.addEventListener("click", (e)=>{ if(e.target.closest(".p-close, .p-who-b")) err.textContent = ""; });
    form.addEventListener("submit", async (e)=>{
      e.preventDefault();
      const q = title.value.trim();
      if(!q){ err.textContent = T("poll.needTitle"); title.focus(); return; }
      // 截止時間沒動就不送：改個題目不該讓「截止前提醒」再發一次，快截止時也還能改別的
      const sameClose = !!d.closes_at && picker.kind() === "custom" && !!picker.at() && Math.floor(picker.at() / 6e4) === Math.floor(Date.parse(d.closes_at) / 6e4);
      if(!sameClose && picker.kind() === "custom" && !picker.valid()){ err.textContent = T("poll.closeTooSoon"); picker.focus(); return; }
      if(voters.bad()){ err.textContent = T("poll.whoNone"); voters.focus(); return; }
      const close = picker.at();
      const more = { remind: !!close && remind.querySelector("input").checked };
      if(thr) more.threshold = thr.value();
      if(maxPick) more.max_picks = multi.querySelector("input").checked ? maxPick.value() : null;
      if(unit) more.unit = unit.value.trim();
      if(voters.value() !== undefined) more.voters = voters.value();
      go.disabled = true;
      let res;
      try{ res = await sb.rpc("edit_poll", { p_poll: P.id, p_title: q, p_multi: multi ? multi.querySelector("input").checked : null,
        p_blind: blind.querySelector("input").checked, p_anonymous: anon.querySelector("input").checked, p_closes_at: close ? close.toISOString() : null, p_set_close: !sameClose, p_more: more }); }catch(x){ res = { error: x }; }
      go.disabled = false;
      const code = res.error ? "" : res.data;
      if(code !== "OK"){
        err.textContent = T(code === "MULTI_TAKEN" ? "poll.editMultiTaken" : code === "MAX_TAKEN" ? "poll.editMaxTaken" : code === "VOTER_VOTED" ? "poll.editVoterVoted" : code === "BAD_VOTERS" ? "poll.whoNone" : code === "ANON_LOCKED" ? "poll.anonLocked" : code === "BAD_CLOSE" ? "poll.closeTooSoon" : code === "CLOSED" ? "poll.closedNow" : "poll.saveFailed");
        return;
      }
      dlg.close();
      sayBriefly(T("poll.editSaved"));
      await load();
    });
    document.body.append(dlg);
    dlg.showModal();
    title.focus();
  }
  function ownerActions(d){
    if(d.created_by !== d.me) return null;
    const box = h("div", { class: "p-owner" });
    if(d.open){
      const edit = h("button", { type: "button", class: "sbs-btn p-edit", text: T("poll.edit") });
      edit.addEventListener("click", ()=> editPoll(d));
      box.append(edit);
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
      // 選項的照片跟著刪（只刪得到自己上傳的；刪不掉也不影響）
      const pics = ((P.d && P.d.options) || []).map((o)=> o.image).filter(Boolean);
      if(pics.length && sb.storage) try{ await sb.storage.from("poll-images").remove(pics); }catch(e){}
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
  const SUGGEST = { choice: "poll.suggestChoice", date: "poll.suggestDate", place: "poll.suggestPlace", yesno: "poll.suggestYesno", number: "poll.suggestNumber" };
  const KINDS = ["choice", "date", "place", "yesno", "number"];
  function newPoll(gid){
    setTitle("poll.newTitle");
    $("back").href = "/group/index.html";
    main.setAttribute("aria-busy", "false");
    const S = { kind: KINDS.includes(qs.get("kind")) ? qs.get("kind") : "choice", close: "none", mode: "plain", uploads: new Set() };
    const err = h("p", { class: "g-err p-form-err", role: "alert" });

    // 種類：下拉選單（按鈕顯示目前的種類，點開列出全部）
    const KIND_INFO = [["choice", "list", "poll.kindChoice", "poll.kindChoiceHint"], ["date", "calendar", "poll.kindDate", "poll.kindDateHint"], ["place", "pin", "poll.kindPlace", "poll.kindPlaceHint"],
      ["yesno", "thumb", "poll.kindYesno", "poll.kindYesnoHint"], ["number", "hash", "poll.kindNumber", "poll.kindNumberHint"]];
    const kindFace = (ic, name, hint)=> [h("span", { class: "p-kind-ico", "aria-hidden": "true" }, ico(ic)), h("span", { class: "p-kind-name", text: T(name) }), h("span", { class: "p-kind-hint", text: T(hint) })];
    const kindCur = h("button", { type: "button", class: "p-kind-cur", id: "pKind", "aria-haspopup": "listbox", "aria-expanded": "false" });
    const kindMenu = h("div", { class: "p-kind-menu", role: "listbox", "aria-label": T("poll.kindLabel"), hidden: "" },
      KIND_INFO.map(([k, ic, name, hint])=> h("button", { type: "button", role: "option", class: "p-kind", "data-k": k, "aria-selected": String(S.kind === k) }, ...kindFace(ic, name, hint))));
    const kinds = h("div", { class: "p-kinds" }, kindCur, kindMenu);
    const kindOpen = (on)=>{ kindMenu.hidden = !on; kindCur.setAttribute("aria-expanded", String(on)); kinds.classList.toggle("is-open", on); if(on) kindMenu.querySelector('[aria-selected="true"]')?.focus(); };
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
    // 是／否：要不要多一個「棄權」
    const abstainSw = h("label", { class: "p-switch", for: "pAbstain" },
      h("span", { class: "p-switch-t" }, h("span", { class: "p-switch-name", text: T("poll.optAbstain") }), h("span", { class: "p-switch-hint", text: T("poll.optAbstainHint") })),
      h("input", { type: "checkbox", id: "pAbstain", role: "switch" }));
    const ynBox = h("div", { class: "p-field" }, h("label", { text: T("poll.ynAnswers") }),
      h("div", { class: "p-yn-preview", "aria-hidden": "true" }, h("span", { class: "is-yes" }, ico("check"), T("poll.yn_yes")), h("span", { class: "is-no" }, ico("x"), T("poll.yn_no"))),
      h("div", { class: "sbs-list p-switches" }, abstainSw));
    // 數字：單位（元、人、小時…）
    const unit = h("input", { id: "pUnit", type: "text", maxlength: "12", autocomplete: "off", placeholder: T("poll.unitPh") });
    const numBox = h("div", { class: "p-field" }, h("label", { for: "pUnit", text: T("poll.unit") }), unit, h("p", { class: "p-sub", text: T("poll.unitHint") }));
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
    const MODES = [["plain", "poll.modePlain", "poll.modePlainHint"], ["ranked", "poll.modeRanked", "poll.optRankedHint"], ["swipe", "poll.modeSwipe", "poll.modeSwipeHint"], ["bracket", "poll.modeBracket", "poll.modeBracketHint"],
      ["score", "poll.modeScore", "poll.modeScoreHint"], ["points", "poll.modePoints", "poll.modePointsHint"]];
    const modeChips = h("div", { class: "p-closes p-modes", role: "radiogroup", "aria-label": T("poll.voteMode") },
      MODES.map(([k, name])=> h("button", { type: "button", role: "radio", class: "p-close p-mode", "data-m": k, "aria-checked": String(S.mode === k), text: T(name) })));
    const modeHint = h("p", { class: "p-sub", "aria-live": "polite" });
    const modeBox = h("div", { class: "p-field" }, h("label", { text: T("poll.voteMode") }), modeChips, modeHint);
    function paintMode(){
      modeChips.querySelectorAll(".p-mode").forEach((b)=> b.setAttribute("aria-checked", String(b.dataset.m === S.mode)));
      modeHint.textContent = T(MODES.find((m)=> m[0] === S.mode)[2]);
      if(S.mode !== "plain"){ multi.querySelector("input").checked = false; veto.querySelector("input").checked = false; }
      paintKind();
    }
    modeChips.addEventListener("click", (e)=>{ const b = e.target.closest(".p-mode"); if(!b) return; S.mode = b.dataset.m; paintMode(); });
    // 複選：每人最多選幾個
    const maxPick = maxPicksBox(null), maxBox = maxPick.el;
    multi.querySelector("input").addEventListener("change", ()=> paintKind());
    // 提早定案：有一個選項的票數到了就直接結束
    const thr = thresholdBox(null), thrBox = thr.el;
    const voters = whoBox(gid, null, null);
    // 截止：常用的幾個，或「自訂」一個日期＋一個時間
    const picker = closePicker(null);
    const remind = remindSwitch("pRemind", true);
    const remindBox = h("div", { class: "sbs-list p-switches p-remind-box", hidden: "" }, remind);
    const closeChips = picker.el, customBox = picker.custom;
    const closeHint = h("p", { class: "p-sub", "aria-live": "polite" });
    const go = h("button", { type: "submit", class: "btn p-submit", text: T("poll.create") });

    const form = h("form", { class: "p-form", novalidate: "" },
      h("div", { class: "p-field" }, h("label", { text: T("poll.kindLabel") }), kinds),
      h("div", { class: "p-field" }, h("label", { for: "pTitle", text: T("poll.question") }), title, sugg),
      optBox, dateBox, ynBox, numBox, modeBox,
      h("div", { class: "p-field" }, h("label", { for: "pNote", text: T("poll.note") }), note),
      h("div", { class: "p-field" }, h("label", { text: T("poll.settings") }), h("div", { class: "sbs-list p-switches" }, multi, veto, allowAdd, blind, anon), maxBox),
      thrBox, voters.el,
      h("div", { class: "p-field" }, h("label", { text: T("poll.closeLabel") }), closeChips, customBox, closeHint, remindBox),
      err, go);
    main.replaceChildren(form);

    function optRow(value){
      const input = h("input", { type: "text", maxlength: "80", value: value || "", placeholder: T("poll.optionPh", { n: optList.children.length + 1 }), "aria-label": T("poll.optionN", { n: optList.children.length + 1 }), enterkeyhint: "next" });
      const rm = h("button", { type: "button", class: "p-rm", "aria-label": T("poll.removeOption") }, ico("x"));
      const file = h("input", { type: "file", accept: "image/*", hidden: "" });
      const more = h("button", { type: "button", class: "p-rm p-addx", "aria-label": T("poll.addMore"), title: T("poll.addMore"), "aria-haspopup": "menu", "aria-expanded": "false" }, ico("plus"));
      const find = h("button", { type: "button", class: "p-rm p-find", "aria-label": T("poll.findPlace"), title: T("poll.findPlace") }, ico("search"));
      const pic = h("button", { type: "button", role: "menuitem", class: "p-addx-b p-pic" }, ico("camera"), h("span", { text: T("poll.addImage") }));
      const lnk = h("button", { type: "button", role: "menuitem", class: "p-addx-b p-lnk" }, ico("link"), h("span", { text: T("poll.addLink") }));
      const moreMenu = h("div", { class: "p-addx-menu", role: "menu", hidden: "" }, pic, lnk);
      const moreOpen = (on)=>{ moreMenu.hidden = !on; more.setAttribute("aria-expanded", String(on)); if(on) pic.focus(); };
      more.addEventListener("click", (e)=>{ e.stopPropagation(); document.querySelectorAll(".p-addx-menu:not([hidden])").forEach((m)=>{ if(m !== moreMenu){ m.hidden = true; m.parentElement.querySelector(".p-addx").setAttribute("aria-expanded", "false"); } }); moreOpen(moreMenu.hidden); });
      moreMenu.addEventListener("keydown", (e)=>{ if(e.key === "Escape"){ moreOpen(false); more.focus(); } });
      const url = h("input", { type: "text", class: "p-url", maxlength: "500", inputmode: "url", autocomplete: "off", placeholder: "https://…", "aria-label": T("poll.linkFor"), hidden: "" });
      const extra = h("div", { class: "p-optx" });
      const li = h("li", null, input, find, h("div", { class: "p-addx-wrap" }, more, moreMenu), rm, file, url, extra);
      li.__closeMore = ()=> moreOpen(false);
      lnk.addEventListener("click", ()=>{ moreOpen(false); url.hidden = false; url.focus(); });
      url.addEventListener("input", ()=>{ url.removeAttribute("aria-invalid"); more.classList.toggle("is-on", !!url.value.trim()); });
      url.addEventListener("blur", ()=>{ if(!url.value.trim()) url.hidden = true; });
      pic.addEventListener("click", ()=>{ moreOpen(false); file.click(); });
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
      const input = li.querySelector("input[type=text]:not(.p-url)"), q = input.value.trim();
      const ex = li.querySelector(".p-optx");
      if(!q){ if(manual) input.focus(); return; }
      if(li.dataset.picked === q && !manual) return;
      const seq = ++geoSeq;
      let box = ex.querySelector(".p-geo");
      if(!box){ box = h("div", { class: "p-geo", role: "listbox", "aria-label": T("poll.findPlace") }); ex.append(box); }
      if(manual || !box.children.length) box.replaceChildren(h("p", { class: "p-sub", text: T("poll.searching") }));
      try{
        const list = await window.GPoll.findPlaces(q);
        if(seq !== geoSeq || !box.isConnected) return;
        if(!list.length){ box.replaceChildren(h("p", { class: "p-sub", text: T("poll.noPlace") })); return; }
        box.replaceChildren(...list.map((r)=>{
          const { name, addr, lat, lng } = r;
          const b = h("button", { type: "button", role: "option", class: "p-geo-b" }, ico("pin"),
            h("span", { class: "p-geo-t" }, h("b", { text: name }), addr ? h("small", { text: addr }) : null));
          b.addEventListener("click", ()=>{
            li.dataset.lat = String(lat); li.dataset.lng = String(lng);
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
      [...optList.children].forEach((li, i)=>{ const inp = li.querySelector("input[type=text]:not(.p-url)"); inp.placeholder = T(S.kind === "place" ? "poll.placePh" : "poll.optionPh", { n: i + 1 }); inp.setAttribute("aria-label", T("poll.optionN", { n: i + 1 })); });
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
      kinds.querySelectorAll(".p-kind").forEach((b)=> b.setAttribute("aria-selected", String(b.dataset.k === S.kind)));
      const ki = KIND_INFO.find((x)=> x[0] === S.kind);
      kindCur.replaceChildren(...kindFace(ki[1], ki[2], ki[3]), h("span", { class: "p-kind-chev", "aria-hidden": "true" }, ico("chevron")));
      const opt = S.kind === "choice" || S.kind === "place", plain = opt && S.mode === "plain";
      optBox.hidden = !opt; dateBox.hidden = S.kind !== "date"; ynBox.hidden = S.kind !== "yesno"; numBox.hidden = S.kind !== "number";
      allowAdd.hidden = modeBox.hidden = !opt;
      multi.hidden = veto.hidden = !plain;
      maxBox.hidden = !plain || !multi.querySelector("input").checked;
      // 提早定案：要數票的才有（排序、對決、評分、點數、數字沒有）
      thrBox.hidden = !(S.kind === "date" || S.kind === "yesno" || (opt && ["plain", "swipe"].includes(S.mode)));
      form.classList.toggle("is-place", S.kind === "place");
      title.placeholder = T(S.kind === "date" ? "poll.questionPhDate" : S.kind === "place" ? "poll.questionPhPlace" : S.kind === "yesno" ? "poll.questionPhYesno" : S.kind === "number" ? "poll.questionPhNumber" : "poll.questionPh");
      optList.querySelectorAll("input[type=text]:not(.p-url)").forEach((inp, i)=>{ inp.placeholder = T(S.kind === "place" ? "poll.placePh" : "poll.optionPh", { n: i + 1 }); });
      sugg.replaceChildren(...T(SUGGEST[S.kind]).split(",").map((s)=>{ const b = h("button", { type: "button", class: "p-sugg-b", text: s }); b.addEventListener("click", ()=>{ title.value = s; title.focus(); err.textContent = ""; }); return b; }));
    }
    kindCur.addEventListener("click", ()=> kindOpen(kindMenu.hidden));
    kindMenu.addEventListener("click", (e)=>{ const b = e.target.closest(".p-kind"); if(!b) return; S.kind = b.dataset.k; paintKind(); err.textContent = ""; kindOpen(false); kindCur.focus(); });
    kindMenu.addEventListener("keydown", (e)=>{
      if(e.key === "Escape"){ e.preventDefault(); kindOpen(false); kindCur.focus(); return; }
      if(!["ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault(); const bs = [...kindMenu.querySelectorAll(".p-kind")], i = bs.indexOf(document.activeElement);
      bs[(i + (e.key === "ArrowUp" ? bs.length - 1 : 1)) % bs.length].focus();
    });
    // 點外面就收起兩種選單
    document.addEventListener("click", (e)=>{
      if(!kinds.contains(e.target) && !kindMenu.hidden) kindOpen(false);
      if(!e.target.closest(".p-addx-wrap")) optList.querySelectorAll("li").forEach((li)=> li.__closeMore && li.__closeMore());
    });
    function paintClose(){
      const at = picker.at(), blindOn = blind.querySelector("input").checked;
      const bad = picker.kind() === "custom" && !picker.valid();
      remindBox.hidden = !at;
      closeHint.classList.toggle("is-bad", bad);
      if(bad){ closeHint.textContent = ""; return; }
      if(picker.kind() === "custom"){ closeHint.textContent = blindOn ? T("poll.customRevealBlind") : ""; return; }
      closeHint.textContent = at ? T("poll.closeWhen", { d: (at.getMonth() + 1) + "/" + at.getDate() + " " + String(at.getHours()).padStart(2, "0") + ":" + String(at.getMinutes()).padStart(2, "0") })
        : blindOn ? T("poll.closeNoneBlind") : T("poll.closeNoneHint");
    }
    picker.onChange(paintClose);    blind.querySelector("input").addEventListener("change", paintClose);
    paintKind(); paintMode(); paintClose();
    // 從活動表單「日期／地點還沒定？」來的：問題先填好
    if(qs.get("title")) title.value = qs.get("title").slice(0, 120);
    // 從想去清單「拿來投票」來的：選項先填好（只存在這個分頁，用完就清掉）
    if(qs.get("wish")) try{
      const picks = JSON.parse(sessionStorage.getItem("wish-poll") || "[]");
      sessionStorage.removeItem("wish-poll");
      if(Array.isArray(picks) && picks.length > 1){
        optList.replaceChildren(...picks.slice(0, 20).map((w)=>{
          const li = optRow(String(w.name || "").slice(0, 80));
          if(w.url){ const u = li.querySelector(".p-url"); u.value = w.url; u.hidden = false; }
          if(typeof w.lat === "number" && typeof w.lng === "number"){ li.dataset.lat = String(w.lat); li.dataset.lng = String(w.lng); li.dataset.addr = w.address || w.name; li.dataset.picked = w.name; paintExtra(li); }
          return li;
        }));
        renumber();
      }
    }catch(e){}
    form.addEventListener("input", ()=>{ err.textContent = ""; });

    form.addEventListener("submit", async (e)=>{
      e.preventDefault();
      const q = title.value.trim();
      if(!q){ err.textContent = T("poll.needTitle"); title.focus(); return; }
      let options = [];
      if(S.kind === "yesno" || S.kind === "number"){ /* 選項由資料庫產生 */ }
      else if(S.kind !== "date"){
        if(S.uploads.size){ go.disabled = true; go.textContent = T("poll.uploading"); await Promise.allSettled([...S.uploads]); go.disabled = false; go.textContent = T("poll.create"); }
        const rows = [...optList.children].map((li)=>{
          const label = li.querySelector("input[type=text]:not(.p-url)").value.trim();
          if(!label) return null;
          const x = { label };
          if(li.dataset.img) x.image = li.dataset.img;
          const u = li.querySelector(".p-url").value.trim();
          if(u){ if(!/^https?:\/\/\S+$/i.test(u) || u.length > 500){ x.badUrl = li; } else x.url = u; }
          if(S.kind === "place" && li.dataset.lat){ x.lat = Number(li.dataset.lat); x.lng = Number(li.dataset.lng); if(li.dataset.addr) x.address = li.dataset.addr; }
          return Object.keys(x).length > 1 ? x : label;
        }).filter(Boolean);
        const badUrl = rows.find((x)=> typeof x === "object" && x.badUrl);
        if(badUrl){ const u = badUrl.badUrl.querySelector(".p-url"); u.hidden = false; u.setAttribute("aria-invalid", "true"); err.textContent = T("poll.badUrl"); u.focus(); return; }
        options = rows.map((x)=> typeof x === "string" ? x : x.label);
        S.rows = rows;
        if(options.length < 2){ err.textContent = T("poll.needTwo"); (optList.querySelector("input:not(.p-url):placeholder-shown") || optList.querySelector("input")).focus(); return; }
        if(new Set(options.map((s)=> s.toLowerCase())).size < options.length){ err.textContent = T("poll.dupOption"); return; }
        options = S.rows;
      } else {
        options = dateList();
        if(S.dmode === "custom"){ if(!options.length){ err.textContent = T("poll.dNeedPick"); openDayPicker(); return; } }
        else if(!from.value || !to.value){ err.textContent = T("poll.needDates"); (from.value ? to : from).focus(); return; }
        if(!options.length){ err.textContent = T("poll.noDays"); return; }
        if(options.length > 62){ err.textContent = T("poll.tooManyDays"); return; }
      }
      const at = picker.at();
      if(picker.kind() === "custom" && !picker.valid()){ err.textContent = T("poll.closeTooSoon"); picker.focus(); return; }
      if(voters.bad()){ err.textContent = T("poll.whoNone"); voters.focus(); return; }
      const opt = S.kind === "choice" || S.kind === "place", plain = opt && S.mode === "plain";
      const label = go.textContent;
      go.disabled = true; go.textContent = T("poll.creating");
      const { data: id, error } = await sb.rpc("create_poll", {
        p_group_id: gid, p_kind: S.kind, p_title: q, p_note: note.value.trim() || null,
        p_multi: plain && multi.querySelector("input").checked, p_blind: blind.querySelector("input").checked,
        p_anonymous: anon.querySelector("input").checked, p_allow_add: opt && allowAdd.querySelector("input").checked,
        p_closes_at: at ? at.toISOString() : null, p_options: options,
        p_ranked: opt && S.mode === "ranked", p_swipe: opt && S.mode === "swipe", p_bracket: opt && S.mode === "bracket",
        p_veto: plain && veto.querySelector("input").checked,
        p_score: opt && S.mode === "score", p_points: opt && S.mode === "points",
        p_threshold: thrBox.hidden ? null : thr.value(),
        p_voters: voters.value() || null,
        p_max_picks: plain && multi.querySelector("input").checked ? maxPick.value() : null,
        p_remind: !!at && remind.querySelector("input").checked,
        p_unit: S.kind === "number" ? unit.value.trim() || null : null,
        p_abstain: S.kind === "yesno" && abstainSw.querySelector("input").checked });
      go.disabled = false; go.textContent = label;
      if(error || !id){
        const m = (error && error.message) || "";
        err.textContent = /too_many/.test(m) ? T("poll.tooManyOpen") : /dup/.test(m) ? T("poll.dupOption") : /not_member/.test(m) ? T("poll.noGroup") : /bad_url/.test(m) ? T("poll.badUrl") : /bad_voters/.test(m) ? T("poll.whoNone") : T("poll.createFailed");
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
    if(error || !data){ if(window.sbNet && sbNet.lost()) sbNet.screen(); else fail("poll.loadFailed"); return; }
    window.sbRefresh = ()=> listPolls(gid);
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
