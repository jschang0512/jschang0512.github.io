/* money.js — /group/money.html「個人帳本」，只有本人打得開的那一頁。
   誰打得開由資料庫決定：money_all() 對其他帳號一律回 null，這裡收到 null 就直接回群組首頁。
   這個檔案是公開的：不要把信箱、帳號 id 或任何金額寫在這裡。金額也不存在這台裝置上，每次打開都重新讀。
   計算和「一句話記帳」在 money-calc.js，圖在 money-chart.js；顯示的文字一律用 textContent。

   想法：不是一個月一列的表。
   - 錢（首頁）：只回答兩件事，現在剩多少、某一天會有多少。平常不用每筆都記，「對餘額」會算出這段時間花了多少。
     沒有對的這幾天，用計畫和平常的花費估到今天（C.carry），畫面上會寫「大概」。
     分帳裡先付的、定期定額自己帶進來；跟上週估的不一樣，會說是哪些事變了（C.moved）。
   - 試算：買得起嗎、少花、多投資、存到多少、先留起來都在這裡，不會動到計畫。
   - 計畫：只留「哪個月起有什麼變化」，資料庫裡雖然是一個月一列，畫面上看到和修改的都是變化。
   股票、設定、試算是從「錢」打開的下一層（M.sub），手機的返回鍵會回來。 */
(function(){
  const SB_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
  const SB_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const HOME = "/group/index.html";
  const { h, ico } = window.GPoll, C = window.MoneyCalc, G = window.MoneyChart;
  const $ = (id)=> document.getElementById(id), main = $("main");
  const NO_IF = { save: 0, invest: 0, rate: null };
  const M = { book: null, tab: "home", sub: null, form: null, hide: false, sym: null, range: "mid", real: false, ask: "buy", want: "", fee: "", aim: null, open: {}, guess: true, cal: { m: null, day: null }, see: { key: "cash", span: "m3", day: null }, what: Object.assign({}, NO_IF) };
  let sb = null, sayTimer = 0;
  try{ M.hide = localStorage.getItem("money-hide") === "1"; if(localStorage.getItem("money-see") === "total") M.see.key = "total"; M.guess = localStorage.getItem("money-guess") !== "0"; }catch(e){}

  /* ---------- 小工具 ---------- */
  const DOTS = "••••";
  function fmt(n, d = 0){
    const s = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
    return (n < 0 && /[1-9]/.test(s) ? "−" : "") + s;
  }
  const money = (n, d)=> M.hide ? DOTS : fmt(n, d);
  const signed = (n, d)=> M.hide ? DOTS : (n > 0 && /[1-9]/.test(fmt(n, d)) ? "+" : "") + fmt(n, d);
  const wan = (n)=> M.hide ? DOTS : Math.abs(n) >= 1e4 ? fmt(n / 1e4, Math.abs(n) < 1e6 ? 1 : 0) + " 萬" : fmt(n);
  const pct = (x)=> (x > 0 ? "+" : "") + fmt(x * 100, 1) + "%";
  const rateText = (r)=> Number((r * 100).toFixed(2)) + "%";
  const shares = (n)=> M.hide ? DOTS : String(Number(Number(n).toFixed(6)));
  const CUR = { TWD: "NT$", USD: "US$", JPY: "JP¥" }, UNIT = { TWD: "台幣", USD: "美元", JPY: "日圓" };
  const WORD = { salary: "薪水", living: "生活費", invest: "投資" }, PART = ["", "月初", "月中", "月底"];
  const pad = (n)=> String(n).padStart(2, "0"), cents = (n)=> Math.round(n * 100) / 100;
  function today(){ const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  const nowYm = ()=> today().slice(0, 7);
  const md = (iso)=> Number(iso.slice(5, 7)) + "/" + Number(iso.slice(8, 10));
  const ymd = (iso)=> (iso.slice(0, 4) === today().slice(0, 4) ? "" : iso.slice(0, 4) + "/") + md(iso);
  const week = (iso)=> "週" + "日一二三四五六"[new Date(iso + "T12:00:00").getDay()];
  const mName = (ym, year)=> (year || ym.slice(0, 4) !== nowYm().slice(0, 4) ? ym.slice(0, 4) + " 年 " : "") + Number(ym.slice(5)) + " 月";
  const tOf = (iso)=> Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1 + (iso.length > 7 ? Number(iso.slice(8, 10)) / C.daysIn(iso.slice(0, 7)) : 1);   // 月份當作月底

  function say(text, bad){ const el = $("saved"); el.textContent = text; el.classList.toggle("is-bad", !!bad); el.classList.add("is-on"); clearTimeout(sayTimer); sayTimer = setTimeout(()=>{ el.classList.remove("is-on"); }, 3200); }
  const on = (el, go)=>{ el.addEventListener("click", go); return el; };
  const btn = (cls, text, go, icon)=> on(h("button", { type: "button", class: cls }, icon ? ico(icon) : null, h("span", { text })), go);
  const card = (...kids)=> h("section", { class: "m-card" }, ...kids);
  const head = (title, right)=> h("div", { class: "m-h" }, h("h2", { text: title }), typeof right === "string" ? h("p", { class: "m-note", text: right }) : right || null);
  const note = (text, cls = "")=> h("p", { class: "m-note " + cls, text });
  const list = (rows)=> h("ul", { class: "m-list" }, rows.filter(Boolean).map((r)=> h("li", null, r)));
  // 一列：左邊 {text, sub, date}，右邊 {value, sub, cls}；有 go 就整列可以按
  function row(left, right, go, cls = ""){
    const kids = [
      left.date ? h("span", { class: "m-when" }, h("b", { text: left.date[0] }), left.date[1] ? h("small", { text: left.date[1] }) : null) : null,
      h("span", { class: "m-t" }, left.text, left.sub ? h("small", { text: left.sub }) : null),
      h("span", { class: "m-v" }, h("span", { class: right.cls || null, text: right.value }), right.sub ? h("small", { text: right.sub }) : null)
    ];
    return go ? on(h("button", { type: "button", class: "m-row " + cls }, ...kids), go) : h("div", { class: "m-row " + cls }, ...kids);
  }
  // 內容一樣就不重畫：打完數字直接按選項時，欄位離開會先重畫一次，選項要是被換掉，那一下就按不到
  const putSame = (box, el)=>{ const next = el ? el.outerHTML : ""; if(box.innerHTML !== next) box.replaceChildren(el || ""); };
  const seg = (label, options, cur, pick, again)=> h("div", { class: "m-seg", role: "group", "aria-label": label },
    options.map(([v, text])=> on(h("button", { type: "button", "aria-pressed": String(v === cur), text }), ()=>{ if(v !== cur || again) pick(v); })));
  const chipsOf = (options, cur, pick)=> h("div", { class: "m-chips" }, options.map(([v, text])=> on(h("button", { type: "button", class: "m-chip", "aria-pressed": cur === undefined ? null : String(v === cur), text }), ()=> pick(v))));
  const bar = (x, cls = "")=> h("div", { class: "m-prog " + cls, "aria-hidden": "true" }, h("i", { style: "width:" + Math.max(0, Math.min(100, x * 100)).toFixed(1) + "%" }));
  // 可以按的清單，前面有圖示：[圖示, 文字, 要做什麼, 右邊的字]
  const menu = (rows)=> list(rows.filter(Boolean).map(([icon, text, go, value])=> on(h("button", { type: "button", class: "m-row is-menu" }, ico(icon), h("span", { class: "m-t", text }), value ? h("span", { class: "m-v m-soft", text: value }) : null), go)));
  // 改計畫的按鈕：按一下先變成「再按一次」，第二下才做
  function sureBtn(text, job){
    const b = btn("btn", text, async ()=>{
      const back = ()=>{ b.classList.remove("is-sure"); b.lastChild.textContent = text; };
      if(!b.classList.contains("is-sure")){ b.classList.add("is-sure"); b.lastChild.textContent = "再按一次就改"; setTimeout(back, 4000); return; }
      b.disabled = true; await job(); b.disabled = false;
    });
    return b;
  }
  // 可以展開的清單；重畫以後記得是開還是關
  function fold(text, key, build){
    const body = h("div"), d = h("details", { class: "m-all" }, h("summary", null, text, ico("chevron")), body), fill = ()=>{ if(!body.firstChild) build(body); };
    d.addEventListener("toggle", ()=>{ M.open[key] = d.open; if(d.open) fill(); });
    if(M.open[key]){ fill(); d.open = true; }
    return d;
  }
  const acct = (id)=> M.book.accounts.find((a)=> a.id === id) || null;
  const cashAccts = ()=> M.book.accounts.filter((a)=> a.kind === "cash"), cardAccts = ()=> M.book.accounts.filter((a)=> a.kind === "card");

  /* ---------- 讀資料 ---------- */
  function fail(){
    main.setAttribute("aria-busy", "false");
    main.replaceChildren(h("div", { class: "p-empty" }, h("p", { text: "現在連不上，資料沒有讀到。" }), btn("btn secondary small", "再試一次", ()=> location.reload())));
  }
  async function start(){
    if(!window.supabase){ fail(); return; }
    sb = window.supabase.createClient(SB_URL, SB_KEY);
    const { data } = await sb.auth.getSession();
    if(!data || !data.session){ location.replace(HOME); return; }
    const got = await load();
    if(got === "no"){ location.replace(HOME); return; }
    if(got !== "ok"){ fail(); return; }
    document.title = "個人帳本";
    $("eye").hidden = $("gear").hidden = false;
    buildNav();
    render();
    if(new URLSearchParams(location.search).get("do") === "balances"){ history.replaceState(null, "", location.pathname); checkForm({ focus: true }); }   // 從月底提醒點進來
    setTimeout(keepGuess, 600);
    window.sbRefresh = async ()=>{ if(await load() === "ok" && !M.form) render(); };
    document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState === "visible" && !M.form) window.sbRefresh(); });
  }
  async function load(){
    const { data, error } = await sb.rpc("money_all");
    if(error) return "fail";
    if(!data) return "no";
    data.now = nowYm();   // 分期要知道現在是第幾期
    M.book = data;
    return "ok";
  }
  // 存一筆：成功就重讀、關掉表單、說一聲；失敗就留在表單上。done 可以是函式，重讀以後才決定要說什麼
  async function commit(job, done, err){
    const { data, error } = await job;
    if(error || data === "NO"){ err.textContent = "沒有存進去，檢查網路後再按一次。"; return false; }
    await load();
    const text = typeof done === "function" ? done() : done;
    closeForm();
    say(text);
    return true;
  }
  // 每天第一次打開，把現在的預測存進資料庫（只有本人讀得到）：之後對餘額，就知道當時猜得準不準。wide 是範圍的一半，還沒照準不準調過的；
  // parts 是這個預測怎麼來的，過幾天才說得出為什麼變了
  async function keepGuess(again){
    const b = M.book, d = today();
    if((b.guessed === d && !again) || !b.accounts.length || !b.months.some((x)=> C.ym(x.month) >= nowYm())) return;
    const q = C.tune(b), days = look().days.slice(0, 101);
    try{ const { data } = await sb.rpc("money_guess_save", { p: { cash: days.map((x)=> Math.round(x.cash)), wide: days.map((x)=> Math.max(1, Math.round((x.cashHi - x.cashLo) / 2 / q))), parts: C.recipe(look()) } }); if(data === "OK") b.guessed = d; }catch(e){}
  }
  const fixedList = ()=> M.book.fixed || [];
  const settings = (v)=> sb.from("money_settings").upsert(v, { onConflict: "user_id" });
  const saveMonths = (rows)=> sb.from("money_months").upsert(rows, { onConflict: "user_id,month" });

  /* ---------- 整頁 ---------- */
  const TABS = [["home", "wallet", "錢"], ["add", "plus", "記一筆"], ["plan", "trend", "計畫"]];
  const TITLE = { home: "個人帳本", plan: "計畫", stock: "股票", set: "設定", try: "試算" };
  function buildNav(){
    const nav = h("nav", { class: "sb-bottom-nav m-nav", "aria-label": "個人帳本" }, TABS.map(([k, icon, text])=>
      on(h("button", { type: "button", "data-k": k, class: k === "add" ? "sb-nav-add" : null }, h("span", { class: "sb-nav-ico" }, ico(icon)), h("span", { text })),
        ()=>{ if(k === "add") quickForm(); else go(k); })));
    main.before(nav);
    document.body.classList.add("has-bottom-nav");
  }
  // 換分頁；在下一層的時候先退回來，返回鍵才不會多一層
  function go(tab){
    if(M.sub){ window.addEventListener("popstate", ()=> go(tab), { once: true }); history.back(); return; }
    M.tab = tab; render(); window.scrollTo(0, 0);
  }
  function openSub(k){ M.sub = { k, y: window.scrollY }; history.pushState({ m: 1 }, ""); render(); window.scrollTo(0, 0); }
  function render(){
    main.setAttribute("aria-busy", "false");
    Pad.close();
    document.body.classList.toggle("m-form-open", !!M.form);
    document.body.classList.toggle("m-sub-open", !M.form && !!M.sub);
    const page = M.sub ? M.sub.k : M.tab, back = $("back"), eye = $("eye");
    $("pageTitle").textContent = M.form ? M.form.title : TITLE[page];
    back.setAttribute("aria-label", M.form || M.sub ? "返回" : "群組首頁");
    eye.replaceChildren(ico(M.hide ? "eyeoff" : "eye"));
    eye.setAttribute("aria-label", M.hide ? "顯示金額" : "隱藏金額");
    eye.style.visibility = M.form ? "hidden" : "";
    document.querySelectorAll(".m-nav button").forEach((b)=>{
      const cur = b.dataset.k === M.tab; b.classList.toggle("active", cur);
      if(cur) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    if(M.form){ main.replaceChildren(M.form.el); return; }
    const v = { home: homeView, plan: planView, stock: stockView, set: setView, try: tryView }[page](), a = v.a.filter(Boolean), b = (v.b || []).filter(Boolean);
    main.replaceChildren(h("div", { class: "m-view" }, v.top || null, h("div", { class: "m-cols" + (b.length ? " is-two" : "") }, h("div", { class: "m-col" }, a), b.length ? h("div", { class: "m-col" }, b) : null)));
    main.classList.add("is-still");
  }
  $("eye").addEventListener("click", ()=>{ M.hide = !M.hide; try{ localStorage.setItem("money-hide", M.hide ? "1" : "0"); }catch(e){} render(); });
  $("gear").replaceChildren(ico("gear"));
  $("gear").addEventListener("click", ()=> openSub("set"));

  // 表單佔滿整頁；手機的返回鍵、左上角的箭頭都是關掉表單
  function openForm(title, el){
    const y = window.scrollY;
    M.form = { title, el, y };
    history.pushState({ m: 1 }, "");
    render();
    window.scrollTo(0, 0);
  }
  function closeForm(){ if(M.form) history.back(); }
  window.addEventListener("popstate", ()=>{ const at = M.form || M.sub; if(!at) return; if(M.form) M.form = null; else M.sub = null; render(); window.scrollTo(0, at.y); });
  $("back").addEventListener("click", (e)=>{ if(M.form || M.sub){ e.preventDefault(); history.back(); } });
  // 從一個表單換到另一個：先關掉前一個，返回時才不會多一層
  function swapForm(next){ if(!M.form){ next(); return; } window.addEventListener("popstate", ()=> next(), { once: true }); closeForm(); }

  // 圖的寬度：手機是整個螢幕，電腦是內容的寬度
  const wide = ()=> window.matchMedia("(min-width: 768px)").matches;
  const heroW = ()=> wide() ? Math.max(300, main.clientWidth) : document.documentElement.clientWidth;
  const formW = ()=> Math.max(240, Math.min(main.clientWidth || 340, 640) - 34);   // 表單頁只有一欄
  const cardW = ()=>{ const w = main.clientWidth || 340, two = window.matchMedia("(min-width: 900px)").matches; return Math.max(240, Math.round((two ? (w - 16) / 2 : w) - 34)); };

  /* ---------- 現在 ---------- */
  function homeView(){
    const b = M.book;
    if(!b.accounts.length) return { a: [card(h("p", { class: "m-say", text: "先加一個帳戶，總資產就會算出來。" }), btn("btn m-go", "新增帳戶", ()=> accountForm(null, "cash")))] };
    if(!b.months.some((x)=> C.ym(x.month) >= nowYm())){
      return { top: h("section", { class: "m-hero" }, h("p", { class: "m-hero-k", text: "現在剩" }), h("p", { class: "m-big", text: "NT$" + money(C.totals(b).cash) })), a: [card(h("p", { class: "m-say is-first", text: "填上薪水、生活費和投資，就能看到之後任何一天會有多少。" }), btn("btn m-go", "開始計畫", planStart)), calCard()], b: [spendCard(), whereCard()] };
    }
    // 順序：現在和未來、自己帶進來的、今天還能花多少、試算、為什麼、月曆、錢在哪裡。電腦分兩欄
    const why = whyCard(), top = homeHero(why);
    return twoCols() ? { top, a: [bringCard(), spendCard(), tryCard(), calCard()], b: [why.el, whereCard()] } : { top, a: [bringCard(), spendCard(), tryCard(), why.el, calCard(), whereCard()] };
  }
  const twoCols = ()=> window.matchMedia("(min-width: 900px)").matches;

  // 自己帶進來的：定期定額按「對」就記下來；分帳的直接算進去，按一下看是哪幾筆
  const splitRows = ()=> C.splitNew(M.book).filter((s)=> s.day <= today());
  function bringCard(){
    const b = M.book, due = C.buysDue(b, today()), mine = splitRows(), last = C.lastCheck(b), held = last ? last.day : "", ahead_ = mine.reduce((a, s)=> a + s.paid - s.share, 0), own = mine.filter((s)=> s.share >= .5);
    if(!due.length && !mine.length) return null;
    const acc = (x)=> x.day >= held ? lastLink() || mainBank() : null, err = h("p", { class: "m-err", role: "alert" });   // 那天以後已經對過餘額，帳戶的數字就是扣完的，不用再扣
    const keep = async (l, b_)=>{
      b_.disabled = true; let bad = false;
      for(const x of l){ const a = acct(acc(x)), r = await sb.rpc("money_stock_save", { p: { what: "trade", id: null, row: { traded_on: x.day, symbol: x.symbol, market: "TW", side: "buy", shares: x.shares, price: x.price, total: x.total }, pay: a ? { account: a.id, amount: inCur(a, x.total) } : null } }); if(r.error || r.data === "NO"){ bad = true; break; } }
      if(!bad || l.length > 1) await load();
      if(bad && l.length === 1){ b_.disabled = false; err.textContent = "沒有存進去，檢查網路後再按一次。"; return; }
      const y = scrollY; render(); window.scrollTo(0, y);
      say(bad ? "有些沒有存進去，檢查網路後再按一次。" : l.length === 1 ? l[0].symbol + " 記好了，" + shares(l[0].shares) + " 股" : l.length + " 筆都記好了", bad);
    };
    const buy = (x)=> h("div", { class: "m-give" }, row({ text: x.symbol + " 定期定額", sub: ymd(x.day) + "，" + shares(x.shares) + " 股" + (x.rough ? "，照最近的價格估" : "，每股 " + fmt(x.price, 2)) }, { value: signed(-x.total) }, ()=> tradeForm(null, { symbol: x.symbol, side: "buy", shares: x.shares, price: x.price, day: x.day, from: acc(x), skip: x.key })),
      on(h("button", { type: "button", class: "m-ok", "aria-label": x.symbol + "，" + ymd(x.day) + "，" + shares(x.shares) + " 股，對，記下來", text: "對" }), (e)=> keep([x], e.currentTarget)));
    const names = [...new Set((own.length ? own : mine).slice().reverse().map((s)=> s.name).filter(Boolean))], back = mine.filter((s)=> s.back).length;
    return card(head("幫你帶進來的", due.length > 1 ? btn("m-link", "都對", (e)=> keep(due, e.currentTarget)) : null), list([...due.map(buy),
      mine.length ? row({ text: own.length ? "分帳，你的份 " + own.length + " 筆" : back === mine.length ? "分帳，還款 " + back + " 筆" : "分帳，你先付的 " + mine.length + " 筆", sub: names.slice(0, 3).join("、") + (names.length > 3 ? "…" : "") + (Math.abs(ahead_) >= .5 ? "。" + (ahead_ > 0 ? "另外先付了 " + money(ahead_) : "別人先付或還你 " + money(-ahead_)) : "") }, { value: own.length ? signed(-own.reduce((a, s)=> a + s.share, 0)) : signed(-ahead_) }, splitPage) : null]), err);
  }
  // 分帳的每一筆：我的份、我先付了多少
  function splitPage(){
    const b = M.book, last = C.lastCheck(b), mine = splitRows().slice().reverse(), name = (id)=> ((b.split || []).find((s)=> s.group_id === id) || {}).name || "", own = mine.reduce((a, s)=> a + s.share, 0), out = mine.reduce((a, s)=> a + s.out, 0);
    openForm("分帳帶進來的", h("div", { class: "m-form" },
      card(note("你的份，" + ymd(last.day) + " 對過餘額以後"), h("p", { class: "m-big is-mid", text: "NT$" + money(own) }), Math.abs(out) >= .5 ? h("p", { class: "m-say", text: out > 0 ? "你先付出去、還沒從帳戶扣的有 " + money(out) + "，「現在剩」已經先扣掉。" : "還款收到的有 " + money(-out) + "，「現在剩」已經先加上去。" }) : null),
      mine.length ? card(head("每一筆", "右邊是你的份"), list(mine.map((s)=> row({ text: s.name || "花費", date: [md(s.day), week(s.day)], sub: [name(s.group_id), s.back ? "" : s.paid >= .5 ? "你先付 " + money(s.paid) : "別人先付", s.move ? "這裡也記過，只算一次" : ""].filter(Boolean).join("，") }, { value: s.back ? signed(-s.paid) : money(s.share), sub: s.back ? s.paid > 0 ? "還別人" : "別人還你" : null, cls: s.back && s.paid < 0 ? "m-up" : null })))) : note("上次對餘額以後，分帳還沒有新的。"),
      (b.split || []).length ? card(menu([["swap", "還沒結清的、哪些群組要算", ()=> swapForm(splitForm)]])) : null, note("要改的話，到分帳那邊改，這裡會跟著變。對過餘額以後，這些就已經算在帳戶裡，會從這裡消失。")));
  }

  // 往後推的時候看的帳本：之後的花費換成照過去估的（M.guess 關掉就是計畫寫的），沒有對餘額的這幾天也估到今天。修改的時候一律看 M.book
  const onward = (b, d)=>{ const g = M.guess ? C.spendModel(b, d) : null; return C.carry(g ? C.foresee(b, d) : b, d, g); };
  // 只估到今天，之後照計畫的
  let here_ = null;
  const here = ()=>{ const d = today(); if(!here_ || here_.of !== M.book || here_.from !== d || here_.on !== M.guess) here_ = { of: M.book, from: d, on: M.guess, book: C.carry(M.book, d, M.guess ? model() : null) }; return here_.book; };
  let seen = null, ahead = null;
  const view = ()=>{ const d = today(); if(!seen || seen.of !== M.book || seen.from !== d || seen.on !== M.guess) seen = { of: M.book, from: d, on: M.guess, book: onward(M.book, d) }; return seen.book; };
  // 每一天會有多少；帳本沒有變就不用重算
  const look = ()=>{ const b = view(), d = today(); if(!ahead || ahead.book !== b || ahead.from !== d) ahead = Object.assign({ book: b, from: d }, C.outlook(b, d)); return ahead; };
  let model_ = null;
  const model = ()=>{ const d = today(); if(!model_ || model_.of !== M.book || model_.from !== d) model_ = { of: M.book, from: d, g: C.spendModel(M.book, d) }; return model_.g; };
  const round = (n)=> Math.round(n / 100) * 100;
  const setGuess = (on_)=>{ M.guess = on_; try{ localStorage.setItem("money-guess", on_ ? "1" : "0"); }catch(e){} const y = scrollY; render(); window.scrollTo(0, y); };
  const guessBox = ()=> model() ? h("div", { class: "m-foot" }, check("花費照我過去實際花的估", on(h("input", { type: "checkbox", checked: M.guess ? "" : null }), ()=>{ M.open.why = true; setGuess(!M.guess); }), "m-real is-in"), btn("m-link is-wide", "看怎麼估的", spendPage)) : note("紀錄滿三個月以後，花費會改成照你實際花的估。");
  const SPANS = [["m1", "1 個月", 1], ["m3", "3 個月", 3], ["y1", "1 年", 12], ["y3", "3 年", 36], ["all", "全部", 0]];
  let calTimer = 0, calShow = null;

  // 換成現在的物價：打開的時候，之後的金額都換掉，原本的放在 raw
  const inNow = (p, deep)=>{ if(!M.real || !deep) return p; const r = (v)=> C.deflate(v, C.daysBetween(today(), p.day) / 30.4375); return Object.assign({}, p, { raw: p.v, v: r(p.v), lo: r(p.lo), hi: r(p.hi) }); };
  // 最上面：現在剩多少、那一天會有多少。日期用選的、往前往後一天，或拖那條線
  function homeHero(why){
    const b = M.book, d = today(), o = look(), t = C.totals(o.book), est = o.book.est, S = M.see, end = endOf(o.days).day, tomorrow = C.addDays(d, 1), cash = ()=> S.key === "cash", box = h("div", { class: "m-bleed" }), top = h("div"), pair = h("div", { class: "m-pair" }), spans = h("div", { class: "m-spans" });
    const until = (k)=>{ const n = SPANS.find((x)=> x[0] === k)[2], x = n ? C.dayOf(C.addMonth(d.slice(0, 7), n), Number(d.slice(8))) : end; return x < end ? x : end; };
    const field_ = dateIn(d, end); field_.min = tomorrow < end ? tomorrow : end; field_.setAttribute("aria-label", "看哪一天");
    const step = (cls, label, n)=> on(h("button", { type: "button", class: "m-step " + cls, "aria-label": label }, ico("chevron")), ()=>{ const x = C.addDays(S.day, n); see(x < tomorrow ? tomorrow : x > end ? end : x, true); }), prev = step("is-prev", "前一天", -1), next = step("is-next", "後一天", 1);
    let chart = null, pts = [];
    const side = (label, n, sub)=> [h("span", { class: "m-hero-k" }, label), h("span", { class: "m-big is-pair" + (n < 0 ? " m-down" : ""), text: money(n) }), h("span", { class: "m-hero-s", text: sub })];
    // day：看哪一天；move：使用者換的（月曆也跟著翻過去）
    const see = (day, move)=>{
      S.day = day;
      if(day > endOf(pts).day){ if(C.daysBetween(until(S.span), day) > 31) S.span = SPANS.find((x)=> day <= until(x[0]))[0]; draw(); return move && turn(day); }
      const i = pts.findIndex((p)=> p.day === day), p = pts[i], now = cash() ? t.cash : t.total;
      const sub = est ? est.days ? "估的，上次對是 " + ymd(est.from) : "今天對過，分帳先付的也扣了" : !cash() ? "股票 " + money(t.stock) + (t.card >= .5 ? "，卡費已扣" : "") : t.card >= .5 ? "卡費還沒繳 " + money(t.card) : "帳戶裡的錢";
      pair.replaceChildren(on(h("button", { type: "button", class: "m-now", "aria-describedby": "nowHint" }, side([est ? "現在大概剩" : "現在剩", ico("pencil")], now, sub), h("span", { id: "nowHint", hidden: "", text: "按一下就對餘額" })), ()=> checkForm({ focus: true })),
        h("div", { class: "is-then", "aria-live": "polite" }, side([h("i"), p.when === "now" ? "今天" : ymd(day) + (p.guess ? " 大概有" : p.when === "past" ? " 有" : " 會有")], p.v, p.when === "now" ? "往右拖，看之後每一天" : p.guess ? "估的，那幾天沒有對" : p.when === "past" ? "那天的紀錄" : "大概 " + wan(p.lo) + "到 " + wan(p.hi))));
      if(field_.value !== day) field_.value = day;
      prev.disabled = day <= tomorrow; next.disabled = day >= end;
      chart.show(i); why.fill(p.raw == null ? p : Object.assign({}, p, { v: p.raw, real: true }), now);
      if(move) turn(day);
    };
    const turn = (day)=>{ clearTimeout(calTimer); calTimer = setTimeout(()=>{ if(day >= d && calShow) calShow(day); }, 250); };
    const draw = ()=>{
      const to = S.day && S.day > until(S.span) ? S.day : until(S.span), long = C.daysBetween(d, to) > 400, back = C.addDays(d, -Math.round(C.daysBetween(d, to) / 4)), k = S.key, deep = S.span === "y3" || S.span === "all";
      // 以前的讀每天的紀錄；上次對餘額以後的，加上估出來的差
      const known = b.worth.filter((w)=> w.day < d && (!cash() || w.bank != null)), days = [...new Set(known.map((w)=> w.day).concat(est ? Object.keys(est.at) : []))].filter((x)=> x < d && x >= back).sort();
      const past = days.map((day)=>{ const w = known.filter((x)=> x.day <= day).pop(), e = est && est.at[day]; return w && { t: tOf(day), v: (cash() ? Number(w.bank) : Number(w.cash) + Number(w.stock)) + (e ? cash() ? e.cash : e.net + e.stock : 0), when: "past", guess: !!e, day }; }).filter(Boolean);
      pts = past.concat(o.days.filter((x)=> x.day <= to).map((x)=> x.day === d ? Object.assign({ t: tOf(d), v: cash() ? t.cash : t.total, when: "now", day: d }, est ? { lo: x[k + "Lo"], hi: x[k + "Hi"] } : null) : inNow({ t: tOf(x.day), v: x[k], lo: x[k + "Lo"], hi: x[k + "Hi"], when: "next", day: x.day }, deep)));
      if(!S.day || !pts.some((p)=> p.day === S.day)) S.day = endOf(pts).day;
      chart = G.timeline({ w: heroW(), h: 196, pts, axis: true, hide: M.hide, leap: 30, at: pts.findIndex((p)=> p.day === S.day), thin: long ? (p)=> p.day === C.dayOf(p.day.slice(0, 7), 31) : null, goal: b.goal && (b.goal.on === "cash") === cash() && (deep || Number(b.goal.amount) < 1.5 * Math.max(...pts.map((x)=> x.v))) ? Number(b.goal.amount) : null,
        label: (cash() ? "存款" : "總資產") + "，每一天", pick: (i)=> see(pts[i].day, true), text: (i)=> (pts[i].when === "now" ? "今天" : ymd(pts[i].day)) + "，" + money(pts[i].v) });
      chart.el.classList.add("is-day"); box.replaceChildren(chart.el);
      top.replaceChildren(seg("看什麼", [["cash", "存款"], ["total", "存款加股票"]], S.key, (v)=>{ S.key = v; try{ localStorage.setItem("money-see", v); }catch(e){} draw(); }));
      spans.replaceChildren(seg("看多久", SPANS.map((x)=> [x[0], x[1]]), S.span, (v)=>{ S.span = v; S.day = until(v); draw(); turn(S.day); }, true), deep ? check("換成現在的物價，每年漲 2% 來算", on(h("input", { type: "checkbox", checked: M.real ? "" : null }), ()=>{ M.real = !M.real; draw(); spans.querySelector("input").focus({ preventScroll: true }); }), "m-real") : "");
      see(S.day);
    };
    field_.addEventListener("change", ()=>{ const x = field_.value; if(x && x !== S.day) see(x < tomorrow ? tomorrow : x > end ? end : x, true); });
    draw();
    return h("section", { class: "m-hero" }, top, pair, box, spans, h("div", { class: "m-steps m-when-d" }, prev, field_, next));
  }
  const far = (n)=> n > 400 ? Number((n / 365.25).toFixed(1)) + " 年後" : n + " 天後";
  // 為什麼變了：一條一句話
  const byWord = (x)=>{
    const m = x.day && mName(x.day.slice(0, 7)), n = x.name;
    return { moved: ()=> n + "改到 " + (x.part ? mName(x.day.slice(0, 7)) + PART[x.part].slice(1) : x.near ? ymd(x.day) : m), early: ()=> n + "提早到 " + m, gone: ()=> "沒有" + n + "了", new: ()=> "多了" + n, change: ()=> n + (x.more ? "變多" : "變少"), income: ()=> "計畫外的收入",
      spent: ()=> x.amount < 0 ? "花得比估的多" : "花得比估的少", rate: ()=> x.amount < 0 ? "之後的花費估得比較多" : "之後的花費估得比較少" }[x.kind]();
  };
  const spentOn = (from)=>{ const b = M.book, l = b.moves.filter((x)=> x.kind === "spend" && !x.plan && x.day >= from).map((x)=> [x.name, Number(x.twd)]).concat(splitRows().filter((s)=> s.day >= from && !s.move).map((s)=> [s.name, s.share])).filter((x)=> x[0]).sort((x, y)=> y[1] - x[1]); return [...new Set(l.map((x)=> x[0]))].slice(0, 2).join("、"); };
  // 從現在到那一天，多了什麼、少了什麼；或跟上週估的比，差在哪裡。先列最大的三項，按「看全部」才全部列
  function whyCard(){
    const el = h("section", { class: "m-card m-why" }), b = M.book, floor = Number(b.floor) || 0;
    const fill = (p, now)=>{
      if(p.when !== "next"){ el.replaceChildren(h("h2", { text: p.when === "now" ? "選一天看看" : ymd(p.day) }), note(p.when === "now" ? "選之後的一天，這裡會列出中間進來和出去的錢。" : "比現在" + (p.v > now ? "多 " : "少 ") + money(Math.abs(p.v - now)) + "。")); return; }
      const o = look(), k = M.see.key, est = o.book.est, all = C.between(o, p.day, k), again = ()=>{ fill(p, now); };
      const was = k === "cash" ? C.moved(o, p.day, today()) : null, ago = was && C.daysBetween(was.from, today()), when = was && (ago >= 6 && ago <= 8 ? "上週" : ymd(was.from)), gap = was ? was.now - was.was : 0, big_ = was ? was.lines.filter((x)=> x.amount * gap > 0).slice(0, 2) : [];
      const title = h("div", { class: "m-h" }, h("h2", { text: ymd(p.day) + " 會有 " + money(p.v) }), note(far(C.daysBetween(today(), p.day))));
      const why_ = !was || M.open.cmp ? null : h("p", { class: "m-say is-first" }, Math.abs(gap) < 100 ? "跟" + when + "估的差不多。" : ["比" + when + "估的" + (gap < 0 ? "少 " : "多 "), h("b", { text: money(Math.abs(gap)) }), big_.length ? "，因為" + big_.map(byWord).join("、") : "", "。"]);
      const pick = was ? h("div", { class: "m-below" }, seg("跟什麼比", [[false, "從現在怎麼變"], [true, "跟" + when + "比"]], !!M.open.cmp, (v)=>{ M.open.cmp = v; again(); el.querySelector('[aria-pressed="true"]').focus({ preventScroll: true }); })) : null;
      if(was && M.open.cmp){
        const names = spentOn(was.from);
        el.replaceChildren(...[title, pick, list([row({ text: when + "估的", sub: when === "上週" ? ymd(was.from) : null }, { value: money(was.was) }, null, "is-tight"),
          ...was.lines.map((x)=> row({ text: byWord(x), sub: x.kind === "spent" && x.amount < 0 && names ? names : null }, { value: signed(x.amount), cls: x.amount > 0 ? "m-up" : null }, null, "is-tight")),
          row({ text: "現在估的" }, { value: money(was.now), cls: was.now < 0 ? "m-down" : null }, null, "is-tight is-sum")]), was.lines.length ? null : note("這幾天沒有什麼改變。", "m-foot")].filter(Boolean));
        return;
      }
      const full = M.open.why || all.length < 5, big = full ? all : all.slice().sort((x, y)=> Math.abs(y.amount) - Math.abs(x.amount)).slice(0, 3), lines = all.filter((x)=> big.includes(x)), rest = all.filter((x)=> !big.includes(x));
      const low = o.days.filter((x)=> x.day > today() && x.day <= p.day).reduce((a, x)=> x.cash < a.cash ? x : a), kept = C.keptAt(C.keeps(b, today()), p.day), t0 = C.totals(b), own = k === "cash" ? t0.cash : t0.total;
      const text = (x)=> x.name + (x.n > 1 ? "，" + x.n + ({ card: " 張", fixed: " 筆", inst: " 筆" }[x.kind] || " 次") : "");
      el.replaceChildren(...[title, why_, pick,
        list([row({ text: "現在", sub: est && Math.abs(now - own) >= 1 ? "記下來的是 " + money(own) + "，沒記到的估 " + signed(now - own) : null }, { value: money(now) }, null, "is-tight"),
          ...lines.map((x)=> row({ sub: full && (x.kind === "living" || x.kind === "big") && M.guess && model() ? "照過去估的" : null, text: text(x) }, { value: signed(x.amount), cls: x.amount > 0 ? "m-up" : null }, null, "is-tight")),
          rest.length ? row({ text: "其他 " + rest.length + " 項" }, { value: signed(rest.reduce((a, x)=> a + x.amount, 0)) }, null, "is-tight") : null,
          row({ text: ymd(p.day), sub: p.real ? "當時的金額，沒有換成現在的物價" : null }, { value: money(p.v), cls: p.v < 0 ? "m-down" : null }, null, "is-tight is-sum")]),
        low.cash < floor || (full && low.day < p.day) ? h("p", { class: "m-note m-foot" + (low.cash < floor ? " m-down" : ""), text: "中間帳戶最少的一天是 " + ymd(low.day) + "，" + (low.cash < 0 ? "不夠 " + money(-low.cash) : "剩 " + money(low.cash)) + "。" }) : null,
        full && kept >= 1 ? note("裡面 " + money(kept) + " 是先留起來的。") : null, full ? guessBox() : null,
        all.length < 5 ? null : on(h("button", { type: "button", class: "m-link is-wide", "aria-expanded": String(!!full), text: full ? "收起來" : "看全部" }), ()=>{ M.open.why = !M.open.why; again(); el.querySelector("[aria-expanded]").focus({ preventScroll: true }); })].filter(Boolean));
    };
    return { el, fill };
  }

  // 今天還能花多少：生活費扣掉已經花的，平均分給這個月剩下的日子
  function spendCard(){
    const b = M.book, g = C.budget(here(), today()), over = g.left < 0;
    if(!C.lastCheck(b)) return card(head("這個月花了多少"), note("對一次餘額，之後就會自己算出花了多少，不用每筆都記。"), btn("m-link is-wide", "對餘額", ()=> checkForm({ focus: true })));
    if(!g.living) return on(h("button", { type: "button", class: "m-card is-link" }, h("span", { class: "m-h" }, h("b", { text: "這個月花了" }), h("span", { class: "m-mid", text: money(g.spent.total) })), note("這個月的計畫沒有設生活費。")), ()=> monthPage());
    const start = (g.part ? ymd(g.start) + " 起" : "") + (g.spent.guess >= .5 ? "大概花了 " : g.part ? "花了 " : "已經花了 ");
    return on(h("button", { type: "button", class: "m-card is-link" },
      h("span", { class: "m-h" }, h("b", { text: over ? "這個月多花了" : g.now < 0 ? "今天多花了" : "今天還能花" }), h("span", { class: "m-mid" + (over || g.now < 0 ? " m-down" : ""), text: money(Math.abs(over ? g.left : g.now)) })),
      bar(g.full ? g.spent.total / g.full : 1, over ? "is-over" : ""),
      h("span", { class: "m-two" }, h("span", { text: over ? "還有 " + g.days + " 天" : "這個月還有 " + money(g.left) + "，剩 " + g.days + " 天" }), h("span", { text: start + money(g.spent.total) + "／" + money(g.full) }))), ()=> monthPage());
  }

  // 月曆：每一天進出多少。以前的是記過的，今天以後的是計畫裡的；按一天，下面列出那天的每一筆
  function calCard(){
    const b = view(), t0 = today(), now = nowYm(), soon = C.addDays(t0, 35), el = h("section", { class: "m-card" }), cell = (cardW() + 16) / 7;
    const first = [b.checks[0] && b.checks[0].day, ...b.moves.map((x)=> x.day), ...b.trades.map((x)=> x.traded_on)].filter(Boolean).reduce((x, y)=> y < x ? y : x, t0).slice(0, 7), last = b.months.reduce((x, r)=> C.ym(r.month) > x ? C.ym(r.month) : x, C.addMonth(now, 1));
    const unset = [!b.pay_day && "發薪日", cardAccts().some((a)=> !a.due_day) && "繳卡費的日子"].filter(Boolean);
    // 格子很小：放不下的大金額用「萬」，完整的數字在下面
    const tiny = (n)=> M.hide ? DOTS : Math.abs(n) < 1e4 || (cell >= 44 && Math.abs(n) < 1e5) ? signed(n) : (n > 0 ? "+" : "−") + fmt(Math.abs(n) / 1e4, Math.abs(n) < 1e6 ? 1 : 0) + "萬";
    const left = (n)=> (n < 0 ? "−" : "") + (Math.abs(n) < 1e4 ? fmt(Math.abs(n)) : fmt(Math.abs(n) / 1e4, Math.abs(n) < 1e6 ? 1 : 0) + "萬");
    const act = { pay: (x)=> quickForm({ kind: "income", amount: x.amount, name: x.name, plan: true, to_id: b.pay_to || mainBank(), day: dayFor(x) }), card: (x)=> quickForm({ kind: "move", amount: -x.amount, name: "繳卡費", from_id: mainBank(), to_id: x.id, day: dayFor(x) }), invest: (x)=> tradeForm(null, x.due && { symbol: x.due.symbol, side: "buy", shares: x.due.shares, price: x.due.price, day: x.due.day, skip: x.due.key }),
      item: (x)=> quickForm({ kind: x.amount < 0 ? "spend" : "income", amount: Math.abs(x.amount), name: x.name, plan: true, day: dayFor(x) }), inst: (x)=> quickForm({ kind: "spend", amount: -x.amount, name: x.name, plan: true, day: dayFor(x) }),
      fixed: (x)=> quickForm({ kind: "spend", amount: -x.amount, name: x.name, plan: !x.fix.in_living, from_id: x.fix.account_id || mainBank(), day: dayFor(x) }) }, dayFor = (x)=> x.guess ? x.day : t0, floor = Number(b.floor) || 0, keeps = C.keeps(b, t0);
    const canDo = (x)=> x.of || !x.bill && (x.day ? x.day <= soon : x.month <= C.addMonth(now, 1));
    const go = (x)=> !x.of ? act[x.kind](x) : x.kind === "trade" ? tradeForm(x.of) : x.kind === "dividend" ? dividendForm(x.of) : quickForm(x.of);
    const line = (x)=>{
      const o = x.of, who = o && x.kind !== "trade" && x.kind !== "dividend" ? [o.from_id, o.to_id].map(acct).filter(Boolean).map((a)=> a.name).join(" → ") : "";
      return row({ text: !o && x.kind === "card" ? x.name + "，繳款" : x.name, sub: who || (x.bill && acct(x.bill) ? "分期，刷" + acct(x.bill).name : x.guess ? "還沒記，先當作已經發生" : x.kind === "fixed" ? "每月固定" : x.part ? "大概" + PART[x.part] : x.day || o ? null : x.kind === "item" && x.amount < 0 ? "先當作" + (x.month === now ? "明天" : "月初") + "付" : "先算在月底") }, { value: x.amount ? signed(x.amount) : money(Number(o.twd)), cls: x.amount > 0 ? "m-up" : null }, canDo(x) ? ()=> go(x) : null);
    };
    const hint = (xs)=> xs.some((x)=> !x.of && canDo(x)) ? "按一下就記成已經發生" : null;
    const draw = (focus)=>{
      const m = M.cal.m || now, { days, loose } = C.calendar(b, t0, m), has = Object.keys(days).sort(), day = M.cal.day && M.cal.day.startsWith(m) ? M.cal.day : has.find((d)=> days[d].some((x)=> !x.of && !x.guess)) || (m === now ? t0 : has[0] || null);
      const all = C.balances(b, t0, m >= now && m < soon.slice(0, 7) ? soon.slice(0, 7) : m), ahead = m === now ? Object.keys(all).filter((d)=> d > t0 && d <= soon).sort() : [], low = ahead.reduce((x, d)=> !x || all[d] < all[x] ? d : x, null), short = ahead.find((d)=> all[d] < 0), daily = C.lead(b, b.months.find((r)=> C.ym(r.month) === m), m).spread / C.daysIn(m);
      const move = (to, d, f)=>{ M.cal = { m: to, day: d || null }; draw(f); };
      const step = (cls, label, to, ok)=>{ const x = on(h("button", { type: "button", class: "m-step " + cls, "aria-label": label }, ico("chevron")), ()=> move(to, null, "." + cls)); x.disabled = !ok; return x; };
      // 標出發薪日，和從今天起餘額最低的那天
      const pays = has.filter((d)=> days[d].some((x)=> x.kind === "pay" || (x.of && x.kind === "income" && x.name === "薪水"))), least = M.hide ? null : Object.keys(all).filter((d)=> d >= t0 && d.startsWith(m)).sort().reduce((x, d)=> !x || all[d] < all[x] ? d : x, null);
      const grid = h("div", { class: "m-cal-g", role: "group", "aria-label": mName(m, true) }, Array.from({ length: new Date(m + "-01T12:00:00").getDay() }, ()=> h("span")));
      for(let i = 1; i <= C.daysIn(m); i++){
        const d = m + "-" + pad(i), xs = days[d] || [], inn = xs.reduce((s, x)=> s + Math.max(0, x.amount), 0), out = xs.reduce((s, x)=> s + Math.min(0, x.amount), 0);
        grid.append(on(h("button", { type: "button", "data-d": d, class: (d < t0 ? "is-past" : "") + (d === t0 ? " is-today" : "") + (d === least ? " is-low" : pays.includes(d) ? " is-pay" : ""), "aria-pressed": String(d === day), tabindex: d === (day || m + "-01") ? "0" : "-1",
          "aria-label": [Number(m.slice(5)) + " 月 " + i + " 日" + week(d) + (d === t0 ? "，今天" : "") + (pays.includes(d) ? "，發薪日" : "") + (d === least ? "，這個月剩下的日子裡餘額最低" : ""), inn ? "進來 " + money(inn) : "", out ? "出去 " + money(-out) : "", all[d] == null ? "" : "餘額 " + money(all[d])].filter(Boolean).join("，") },
        h("b", { text: String(i) }), inn ? h("span", { class: "m-up", text: tiny(inn) }) : null, out ? h("span", { text: tiny(out) }) : null, !inn && !out && xs.length ? h("i") : null, all[d] == null || M.hide ? null : h("small", { class: all[d] < floor ? "m-down" : null, text: left(all[d]) })), ()=> move(m, d, "[aria-pressed=true]")));
      }
      grid.addEventListener("keydown", (e)=>{
        const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], at = e.target.closest("[data-d]");
        if(!n || !at) return;
        e.preventDefault();
        const d = C.addDays(at.dataset.d, n), to = d.slice(0, 7);
        if(to >= first && to <= last) move(to, d, "[aria-pressed=true]");
      });
      const xs = day ? days[day] || [] : [], kept = day && day >= t0 ? C.keptAt(keeps, day) : 0, title = day ? Number(day.slice(5, 7)) + " 月 " + Number(day.slice(8)) + " 日，" + (day === t0 ? "今天" : day === C.addDays(t0, 1) ? "明天" : week(day)) : "";
      el.replaceChildren(...[
        h("div", { class: "m-steps" }, step("is-prev", "上一個月", C.addMonth(m, -1), m > first), h("h2", { text: mName(m, true) }), step("is-next", "下一個月", C.addMonth(m, 1), m < last)),
        h("div", { class: "m-cal-w", "aria-hidden": "true" }, [..."日一二三四五六"].map((text)=> h("span", { text }))), grid,
        pays.length || least ? h("p", { class: "m-legend" }, pays.length ? h("span", null, h("i", { class: "is-pay" }), "發薪日") : null, least ? h("span", null, h("i", { class: "is-low" }), (m === now ? "接下來最低 " : "最低 ") + md(least) + "，" + money(all[least])) : null) : null,
        day ? h("div", { class: "m-foot m-cal-d" }, h("div", { class: "m-h" }, h("h3", { text: title }), day <= t0 ? btn("m-link", "記一筆", ()=> quickForm({ day }), "plus") : hint(xs) ? note(hint(xs)) : null),
          xs.length ? null : note(day < t0 ? "這天沒有記東西。" : "這天沒有要進出的錢。"),
          list([...xs.map(line), all[day] == null ? null : row({ text: day === t0 ? "現在的餘額" : "當天餘額", sub: kept >= 1 ? "裡面 " + money(kept) + " 是先留起來的" : null }, { value: money(all[day]), cls: all[day] < floor ? "m-down" : null }, null, "is-sum")])) : h("div", { class: "m-foot" }, note(loose.length ? "這個月的都還沒有指定日子。" : "這個月沒有要進出的錢。")),
        loose.length ? h("div", { class: "m-foot m-cal-d" }, h("div", { class: "m-h" }, h("h3", { text: "這個月，沒有指定日子" }), loose.some((x)=> x.kind === "item") ? btn("m-link", "選日子", whenForm, "calendar") : note("先算在月底")), list(loose.map(line))) : null,
        m < now ? null : h("div", { class: "m-foot" }, short ? note("注意：" + md(short) + " 起帳戶會不夠錢，最多差 " + money(-all[low]) + "。", "m-down") : low && all[low] < floor ? note("注意：" + md(low) + " 帳戶只剩 " + money(all[low]) + "，比你要留的 " + money(floor) + " 少。", "m-down") : low && low.slice(0, 7) !== m && all[low] < all[least] ? note("下個月 " + md(low) + " 會更低，剩 " + money(all[low]) + "。") : null,
          note("灰色的是當天餘額" + (daily ? "，每天先扣 " + money(daily) + " 的" + (b.guess ? "花費" : "生活費") : "") + "。卡費到繳款日才扣。")),
        m !== now ? btn("m-link is-wide", "回到這個月", ()=> move(null, null, "[tabindex='0']")) : null,
        m === now && unset.length ? h("div", { class: "m-foot" }, has.some((d)=> d > t0) ? null : note("填上日子以後，月曆會排出快要進出的錢。"), btn("m-link is-wide", "填上" + unset.join("和"), daysForm, "calendar")) : null].filter(Boolean));
      if(focus){ const f = el.querySelector(focus); if(f) f.focus({ preventScroll: true }); }
    };
    draw();
    calShow = (day)=>{ M.cal = { m: day.slice(0, 7), day }; draw(); };
    return el;
  }

  // 帳戶裡的數字怎麼給人看：有的卡看剩餘額度，有的看還沒繳多少。shownOf 是畫面上的，backOf 換回資料庫存的
  const byUsed = (a)=> a.kind === "card" && a.card_by === "used";
  const shownOf = (a, v = Number(a.amount))=> byUsed(a) ? cents(C.cardUsed(M.book, a, v)) : v, backOf = (a, v)=> byUsed(a) ? cents(Number(a.card_limit) - C.held(M.book, a) - v) : v;
  const dayOfTime = (iso)=>{ const x = new Date(iso); return x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate()); };
  // 按一下帳戶就能改。有薪水之類的該記還沒記，就帶去對餘額，才不會把薪水當成別的收入
  const tapAcct = (a)=> C.asks(M.book, today()).some((x)=> x.on) ? checkForm({ at: a.id, focus: true }) : oneForm(a.id);
  // 錢在哪裡：每個帳戶一張，寫著幾天沒更新；下面是股票和還沒結清的
  function whereCard(){
    const b = M.book, t = C.totals(b), d = today(), cash = cashAccts().sort((x, y)=> C.cashValue(y, b.prices) - C.cashValue(x, b.prices)), KIND = { owe: "我欠", lent: "欠我", out: "要付", in: "要收" };
    const age = (a)=>{ const n = Math.max(0, C.daysBetween(dayOfTime(a.updated_at), d)); return n ? n + " 天沒更新" : "今天更新"; };
    const box = (a)=> on(h("button", { type: "button", class: "m-acct" + (a.kind === "card" ? " is-card" : "") }, h("span", { text: a.name }), h("b", { text: a.kind === "card" ? money(-C.cardUsed(b, a)) : (a.currency === "TWD" ? "" : CUR[a.currency]) + money(Number(a.amount)) }), h("small", { text: age(a) + (a.kind === "card" && a.due_day ? "，" + a.due_day + " 號繳" : "") })), ()=> tapAcct(a));
    const grid = (l)=> h("div", { class: "m-accts" }, l.map(box)), full = cash.filter((a)=> Number(a.amount)).concat(cardAccts()), zero = cash.filter((a)=> !Number(a.amount));
    const rows = [row({ text: "股票" }, { value: t.stock ? money(t.stock) : "還沒有" }, ()=> openSub("stock")),
      (b.split || []).length ? row({ text: "分帳", sub: b.split.some((s)=> b.split_off.includes(s.group_id)) ? "有群組設定成不算" : "還沒結清的" }, { value: signed(t.split) }, splitForm) : null,
      ...b.items.map((i)=> row({ text: i.name, sub: KIND[i.kind] }, { value: signed(Number(i.amount) * (i.kind === "owe" || i.kind === "out" ? -1 : 1)) }, ()=> itemForm(i)))].filter(Boolean);
    return card(head("錢在哪裡", btn("m-link", "對餘額", ()=> checkForm({ focus: true }), "check")), full.length ? grid(full) : note("帳戶裡都是 0。"), zero.length ? fold("0 元的 " + zero.length + " 個帳戶", "zero", (body)=> body.append(grid(zero))) : null, rows.length ? h("div", { class: "m-foot is-list" }, list(rows)) : null);
  }

  // 一個月的花費
  function monthPage(m0){
    const el = h("div", { class: "m-form" }), now = nowYm(), first = (M.book.checks[0] || { day: today() }).day.slice(0, 7);
    let m = m0 || now;
    const draw = ()=>{
      const b = M.book, a = m + "-01", z = m === now ? today() : C.dayOf(m, 31), s = C.spentIn(b, a, z), g = m === now ? C.budget(here(), today()) : null, est = here().est, guess = g && g.spent.guess >= .5 ? g.spent.guess : 0;
      s.total += guess;
      const step = (cls, label, to, ok)=>{ const x = on(h("button", { type: "button", class: "m-step " + cls, "aria-label": label }, ico("chevron")), ()=>{ m = to; draw(); }); x.disabled = !ok; return x; };
      const mine = b.moves.filter((x)=> x.day >= a && x.day <= z && (x.kind === "spend" || x.kind === "income")).reverse(), spends = mine.filter((x)=> x.kind === "spend" && !x.plan), big = mine.filter((x)=> x.kind === "spend" && x.plan), inc = mine.filter((x)=> x.kind === "income");
      const checks = b.checks.filter((c)=> Math.abs(Number(c.gap)) >= .5 && C.share(c, a, z) > 0).reverse(), edit = (x)=> ()=> swapForm(()=> quickForm(x));
      const line = (x)=> row({ text: x.name || (x.kind === "spend" ? "花費" : "收入"), date: [md(x.day), week(x.day)], sub: acct(x.from_id || x.to_id) ? acct(x.from_id || x.to_id).name : null }, { value: (x.kind === "spend" ? "" : "+") + money(Number(x.twd)), cls: x.kind === "spend" ? null : "m-up" }, edit(x));
      const span = (c)=> (c.from_day < c.day ? ymd(C.addDays(c.from_day, 1)) + "–" : "") + md(c.day);
      const rest = C.lastCheck(b), outs = [guess ? row({ text: "還沒記的，大概", sub: ymd(est.from) + " 對過以後到昨天，照平常估的" }, { value: money(guess) }, ()=> swapForm(()=> checkForm({ focus: true }))) : null, ...spends.map(line),
        ...checks.filter((c)=> c.as_kind === "spend").map((c)=> row({ text: Number(c.gap) < 0 ? "沒記到的花費" : "記多了", sub: span(c) + " 對餘額算出來的" }, { value: money(-Number(c.gap) * C.share(c, a, z)) }, ()=> swapForm(()=> checkPage(c)))),
        s.split ? row({ text: "分帳裡你的份", sub: ymd(rest.day) + " 對過以後的，直接從分帳讀" }, { value: money(s.split) }, ()=> swapForm(splitPage)) : null].filter(Boolean);
      const ins = [...inc.map(line), ...checks.filter((c)=> c.as_kind === "income").map((c)=> row({ text: "沒記到的收入", sub: span(c) + " 對餘額算出來的" }, { value: "+" + money(Number(c.gap) * C.share(c, a, z)), cls: "m-up" }, ()=> swapForm(()=> checkPage(c))))];
      el.replaceChildren(...[
        card(h("div", { class: "m-steps" }, step("is-prev", "上一個月", C.addMonth(m, -1), m > first), h("h2", { text: mName(m, true) }), step("is-next", "下一個月", C.addMonth(m, 1), m < now)),
          h("p", { class: "m-big is-mid", text: (guess ? "大概 " : "") + "NT$" + money(s.total) }), g && g.living ? bar(g.full ? s.total / g.full : 1, g.left < 0 ? "is-over" : "") : null,
          note(g && g.living ? "生活費 " + money(g.full) + (g.part ? "（" + ymd(g.start) + " 開始記，照天數算）" : "") + "，" + (g.due ? "固定支出還有 " + money(g.due) + " 沒付，" : "") + (g.left < 0 ? "多花了 " : "還能花 ") + money(Math.abs(g.left)) : "花掉的", "m-gap")),
        outs.length ? card(head("花在哪裡"), list(outs)) : card(note("還沒有花費。平常不用每筆都記，下次對餘額會自己算出來。")),
        big.length ? card(head("計畫裡的大筆", "不算生活費"), list(big.map(line))) : null, ins.length ? card(head("收入"), list(ins)) : null,
        btn("btn m-go", "記一筆", ()=> swapForm(()=> quickForm()))].filter(Boolean));
    };
    draw();
    openForm("花費", el);
  }
  // 一次對餘額的結果：可以改成不算花費，或刪掉
  function checkPage(c){
    const err = h("p", { class: "m-err", role: "alert" }), neg = Number(c.gap) < 0, days = Math.max(1, C.daysBetween(c.from_day, c.day));
    const pick = async (v)=>{ await commit(sb.from("money_checks").update({ as_kind: v }).eq("id", c.id), "改好了", err); };
    openForm(ymd(c.day) + " 對餘額", h("div", { class: "m-form" }, card(list([row({ text: "對完以後", sub: "存款扣掉卡費，加上沒結清的" }, { value: money(Number(c.net)) }), row({ text: neg ? "比記下來的少" : "比記下來的多", sub: days + " 天" }, { value: money(Math.abs(Number(c.gap))) })])),
      card(h("p", { class: "m-say is-first", text: "這個差額是" }), seg("差額是什麼", neg ? [["spend", "花掉的"], ["skip", "不算花費"]] : [["income", "收入"], ["spend", "花費記多了"], ["skip", "不算"]], c.as_kind, pick)), err,
      delBtn({ text: "刪除這次的紀錄", job: ()=> sb.from("money_checks").delete().eq("id", c.id), done: "刪除了" }, err), note("刪除以後帳戶的餘額不會變，這段時間會併進下一次一起算。")));
  }

  // 一個帳戶：餘額、記過的、設定
  function accountPage(id){
    const b = M.book, a = acct(id), isCard = a.kind === "card", used = isCard ? C.cardUsed(b, a) : 0, hold = isCard ? C.held(b, a) : 0, mine = b.moves.filter((x)=> x.from_id === id || x.to_id === id).reverse();
    const other = (x)=>{ const o = acct(x.from_id === id ? x.to_id : x.from_id); return x.kind === "move" ? (x.from_id === id ? "轉到" : "從") + (o ? o.name : "別的地方") : x.kind === "stock" ? (x.from_id ? "買股票" : "賣股票或股息") : null; };
    openForm(a.name, h("div", { class: "m-form" },
      card(note(isCard ? "還沒繳" : "現在有"), h("p", { class: "m-big is-mid", text: isCard ? "NT$" + money(used) : CUR[a.currency] + money(Number(a.amount)) }), a.currency === "TWD" ? null : note("約 NT$" + money(C.cashValue(a, b.prices))),
        isCard && Number(a.card_limit) ? h("div", null, bar((used + hold) / Number(a.card_limit)), h("p", { class: "m-two" }, h("span", { text: "還能刷 " + money(Number(a.amount)) }), h("span", { text: "額度 " + money(Number(a.card_limit)) + (hold ? "，分期佔 " + money(hold) : "") }))) : null),
      h("div", { class: "m-acts" }, btn("btn", isCard ? "繳卡費" : "記一筆", ()=> swapForm(()=> quickForm(isCard ? { kind: "move", amount: used > 0 ? cents(used) : null, name: "繳卡費", from_id: mainBank(), to_id: id } : { kind: "spend", from_id: id }))), btn("btn secondary", "設定", ()=> swapForm(()=> accountForm(a)))),
      mine.length ? card(head("記過的"), list(mine.slice(0, 60).map((x)=> row({ text: x.name || { spend: "花費", income: "收入", move: "轉帳", stock: "股票", open: "開始" }[x.kind], date: [md(x.day), week(x.day)], sub: other(x) }, { value: x.from_id === id ? money(-Number(x.amount)) : "+" + money(Number(x.to_amount || x.amount)), cls: x.from_id === id ? null : "m-up" },
        x.kind === "open" ? null : x.kind === "stock" ? ()=> swapForm(()=> stockPage(x.name)) : ()=> swapForm(()=> quickForm(x)))))) : note("還沒有記過這個帳戶的進出。")));
  }

  /* ---------- 試算：不會動到計畫，除非按「照這樣改」或「放進計畫」 ---------- */
  const ASK = [["buy", "買東西"], ["save", "每月少花"], ["invest", "每月多投資"], ["goal", "存到一個數字"], ["keep", "先留起來"]];
  function tryCard(){
    const g = M.book.goal, hit = g && hitOf(C.project(view(), today()), g), t = g && C.totals(here()), done = g && (g.on === "cash" ? t.net : t.total) >= Number(g.amount);
    return on(h("button", { type: "button", class: "m-card is-link" }, h("span", { class: "m-h" }, h("b", { text: "試算" }), h("span", { class: "m-note", text: "買得起嗎，少花一點會怎樣" })),
      g ? h("span", { class: "m-two" }, h("span", { text: (g.name || "目標") + " " + money(Number(g.amount)) }), h("span", { text: done ? "已經到了" : hit ? mName(hit, true) + "會到" : "照計畫還不會到" })) : null), ()=> openSub("try"));
  }
  function tryView(){
    const v = { buy: askBuy, save: ()=> askMore("save"), invest: ()=> askMore("invest"), goal: askGoal, keep: askKeep }[M.ask](), chips = h("div", { class: "m-below", role: "group", "aria-label": "想試什麼" }, chipsOf(ASK, M.ask, (k)=>{ if(k === M.ask) return; M.ask = k; M.what = Object.assign({}, NO_IF); M.aim = null; again(); const b = main.querySelector('.m-chip[aria-pressed="true"]'); if(b) b.focus({ preventScroll: true }); }));
    const first = card(chips, ...v.ask);
    return twoCols() ? { a: [first, ...v.list], b: [v.chart, ...(v.more || [])] } : { a: [first, v.chart, ...v.list, ...(v.more || [])] };
  }
  const again = ()=>{ const y = scrollY; render(); window.scrollTo(0, y); };
  const lazy = (job)=>{ let wait = 0; return ()=>{ if(!wait) wait = requestAnimationFrame(()=>{ wait = 0; job(); }); }; };
  const trying = ()=> !!(M.what.save || M.what.invest || (M.what.rate != null && Math.abs(M.what.rate - Number(M.book.annual_return)) > 1e-9));
  // 照試算改的話，哪幾個月會變（rows）、整本會變成怎樣（book）
  function tried(){
    const b = M.book, w = M.what, rows = new Map(), put = (list)=> list.forEach((r)=> rows.set(r.month, r));
    if(w.save || w.invest) b.months.filter((x)=> C.ym(x.month) > nowYm()).forEach((r)=> KEYS_OF(r, w, put));
    const next = Object.assign({}, b, { months: b.months.map((x)=> rows.get(x.month) || x), annual_return: w.rate == null ? b.annual_return : w.rate });
    return { rows: [...rows.values()], book: onward(next, today()) };
  }
  // 之後每個月的線：現在的計畫，和照試算改的。cash 看存款，不然看總資產
  function monthsChart(cash){
    const b = view(), d = today(), base = C.project(b, d), span = C.spread(b, d, base), t = C.totals(b), box = h("section", { class: "m-card m-long" }), val = (p)=> cash ? p.net : p.total;
    let sel = null, then = null, goal = null;
    const draw = (book, aim)=>{
      if(book !== undefined){ then = book; goal = aim || null; }
      const alt = then && C.project(then, d), n = { near: 13, mid: 37, all: base.length }[M.range];
      const cut = (path, sp)=> [{ t: tOf(d), v: cash ? t.net : t.total, when: "now" }].concat(path.map((p, i)=>({ t: tOf(p.month), v: val(p), lo: cash ? sp[i].netLo : sp[i].lo, hi: cash ? sp[i].netHi : sp[i].hi, when: "next", month: p.month })).filter((p)=> p.t > tOf(d)));
      const near = alt && alt.slice(0, n), pts = cut(base.slice(0, n), span), apts = near ? cut(near, C.spread(then, d, near)) : null, label = h("p", { class: "m-hero-k" }), big = h("p", { class: "m-big is-mid", "aria-live": "polite" }), sub = h("p", { class: "m-hero-s" });
      const show = (i)=>{
        sel = pts[i].month || null; const p = (apts || pts)[i];
        label.textContent = (p.month ? mName(p.month, true) + "底" : "今天") + (cash ? "的存款" : "的總資產") + (apts ? "，照試算" : "");
        big.textContent = "NT$" + money(p.v); big.classList.toggle("m-down", p.v < 0);
        sub.textContent = apts ? "現在的計畫是 " + money(pts[i].v) : p.month ? "大概 " + wan(p.lo) + "到 " + wan(p.hi) : cash ? "扣掉卡費" : "存款加股票";
      };
      const i0 = pts.findIndex((p)=> p.month && p.month === sel), i = i0 < 0 ? pts.length - 1 : i0;
      const chart = G.timeline({ w: cardW(), h: 200, pts, alt: apts, axis: true, hide: M.hide, at: i, goal, label: cash ? "之後每個月的存款" : "之後每個月的總資產", pick: show, text: (k)=> (pts[k].month ? mName(pts[k].month, true) : "今天") + "，" + money((apts || pts)[k].v) });
      show(i);
      box.replaceChildren(label, big, sub, chart.el, apts ? h("p", { class: "m-keys" }, h("span", { class: "is-next is-dash", text: "現在的計畫" }), h("span", { class: "is-alt", text: "照試算" })) : "", h("div", { class: "m-segs" }, seg("看多長", [["near", "1 年"], ["mid", "3 年"], ["all", "全部"]], M.range, (v)=>{ M.range = v; sel = null; draw(); })));
      return alt;
    };
    return { el: box, draw, base, span };
  }
  // 拉一拉，線就跟著動
  function slide(key, text, max, step, show, min, moved){
    const rate0 = Number(M.book.annual_return), out = h("output"), el = h("input", { type: "range", class: "m-range", min: String(min), max: String(max), step: String(step), "aria-label": text }), v = ()=> key === "rate" ? (M.what.rate == null ? rate0 : M.what.rate) * 100 : M.what[key];
    const paint = ()=>{ out.textContent = show(v()); el.style.setProperty("--m-at", ((v() - min) / (max - min) * 100).toFixed(2) + "%"); el.setAttribute("aria-valuetext", out.textContent); };
    el.value = String(v()); paint();
    el.addEventListener("input", ()=>{ M.what[key] = key === "rate" ? Number(el.value) / 100 : Number(el.value); paint(); moved(); });
    return h("div", { class: "m-slide" }, h("span", null, h("span", { text }), out), el);
  }
  // 每月少花、每月多投資
  function askMore(kind){
    const save = kind === "save", box = monthsChart(save), result = h("section", { class: "m-card" }), tip = note("拉一下，線會跟著動。不會改到你的計畫。"), plus = (n)=> n ? money(n) : "不變", top = Math.round(Math.max(.3, Math.ceil(Number(M.book.annual_return) * 100 + 1) / 100) * 100);
    const draw = ()=>{ const alt = box.draw(trying() ? tried().book : null); result.hidden = !alt; tip.hidden = !!alt; if(alt) drawResult(result, box.base, alt, save); }, moved = lazy(draw);
    draw();
    return { ask: save ? [slide("save", "每個月少花", 10000, 500, plus, 0, moved), tip] : [slide("invest", "每個月多投資", 30000, 1000, plus, 0, moved), slide("rate", "股票每年", top, 1, (n)=> Number(n.toFixed(2)) + "%", -10, moved), tip], chart: box.el, list: [result] };
  }
  // 存到一個數字：打多少，就算出照計畫哪個月會到
  function askGoal(){
    const g = M.book.goal, A = M.aim || (M.aim = { v: g ? Number(g.amount) : null, on: g ? g.on : "total" }), cash = A.on === "cash", box = monthsChart(cash), el = numIn(A.v == null ? "" : A.v, { class: "m-in is-num is-amount", placeholder: "0", "aria-label": "想存到多少" }), out = h("div", { "aria-live": "polite" }), act = h("section", { class: "m-card" }), t = C.totals(here()), have = cash ? t.net : t.total, till = mName(endOf(box.base).month, true), err = h("p", { class: "m-err", role: "alert" });
    const draw = ()=>{
      const v = C.evalAmount(el.value), ok = v > 0, same = g && ok && Number(g.amount) === v && g.on === A.on; A.v = ok ? v : null; box.draw(null, ok ? v : null);
      act.hidden = !ok && !g;
      if(!ok) out.replaceChildren(note("打一個金額，就會算出照計畫哪個月會到。"));
      else{
        const aim = { amount: v, on: A.on }, hit = hitOf(box.base, aim), at = (k)=> hitOf(box.span.map((x)=> ({ month: x.month, net: x["net" + k], total: x[k.toLowerCase()] })), aim), soon = have < v ? at("Hi") : null, late = have < v ? at("Lo") : null;
        out.replaceChildren(bar(have / v), h("p", { class: "m-two" }, h("span", { text: (cash ? "現在存款 " : "現在總資產 ") + money(have) }), h("span", { text: money(v) })),
          have >= v ? h("p", { class: "m-say", text: "已經到了" + (have - v >= 1 ? "，還多 " + money(have - v) : "") + "。" }) : hit ? h("p", { class: "m-say" }, "照計畫，", h("b", { text: mName(hit, true) }), "會到，還有 " + C.monthsBetween(nowYm(), hit) + " 個月。") : h("p", { class: "m-say", text: "照計畫，到 " + till + "都還不會到。" }),
          soon && soon !== late ? note("順利的話 " + mName(soon, true) + "，不順的話" + (late ? " " + mName(late, true) : "到 " + till + "都還不會到") + "。") : "");
      }
      act.replaceChildren(ok && !same ? btn("btn m-go", g ? "目標改成這個" : "記成我的目標", async (e)=>{
        const b_ = e.currentTarget; b_.disabled = true;
        const r = await settings({ goal: v, goal_name: g ? g.name : null, goal_on: A.on });
        if(r.error){ b_.disabled = false; err.textContent = "沒有存進去，檢查網路後再按一次。"; return; }
        M.aim = null; await load(); again(); say("目標設好了");
      }) : g ? menu([["pencil", "改名字、拿掉目標", goalForm, g.name || null]]) : "", err);
    };
    el.addEventListener("input", lazy(draw)); draw();
    return { ask: [seg("看哪個數字", [["total", "總資產"], ["cash", "只看存款"]], A.on, (v)=>{ A.on = v; again(); }), h("div", { class: "m-amount" }, h("span", { class: "m-unit", text: "NT$" }), el), out], chart: box.el, list: [act] };
  }
  function askKeep(){
    return { ask: [note("為之後的大筆，每個月先存一點，到時候就不用一次拿出來。")], chart: null, list: [keepCard(), card(menu([["plus", "新的一筆，每個月先留", ()=> changeForm(null, { what: "out", save: true })]]))] };
  }

  /* ---------- 計畫：只留會改變的事 ---------- */
  const isOld = (x)=> x.month <= nowYm() && (x.actual != null || x.row.planned != null);
  function planView(){
    const b = view();
    if(!b.months.some((x)=> C.ym(x.month) >= nowYm())) return { a: [card(h("p", { class: "m-say is-first", text: "填上薪水、生活費和投資，就能看到之後每個月會有多少。" }), btn("btn m-go", "開始計畫", planStart))] };
    const monthly = monthlyCard();
    return { a: [whenCard(), pathCard(C.project(b, today()))], b: [monthly, moreCard(!monthly)] };
  }
  // 還沒寫哪一天的：先問最近的三個，選大概的就好
  function whenCard(){
    const b = M.book, all = C.undated(b.months, nowYm());
    if(!all.length) return null;
    const near = all.slice().sort((x, y)=> x.month < y.month ? -1 : 1).slice(0, 3), got = new Map(), box = h("div"), foot = h("div"), err = h("p", { class: "m-err", role: "alert" });
    const save = async (e)=>{
      const l = [...got].map(([line, part])=> ({ line, part })), b_ = e.currentTarget; b_.disabled = true;
      const r = await saveMonths(C.setDays(b.months, l));
      if(r.error){ b_.disabled = false; err.textContent = "沒有存進去，檢查網路後再按一次。"; return; }
      await load(); again(); say(l.length === 1 ? l[0].line.name + "先算在" + PART[l[0].part] + "了" : l.length + " 筆的日子記好了");
    };
    const draw = ()=>{
      box.replaceChildren(...near.map((line, k)=> h("div", { class: "m-ask3" }, h("span", { class: "m-t" }, line.name, h("small", { text: (line.months.length > 1 ? "每年 " + Number(line.month.slice(5)) + " 月" : mName(line.month)) + "，" + signed(line.amount) })),
        h("div", { class: "m-chips", role: "group", "aria-label": line.name + "大概什麼時候" }, [1, 2, 3].filter((p)=> line.month !== nowYm() || C.PARTS[p][1] >= Number(today().slice(8))).map((p)=> on(h("button", { type: "button", class: "m-chip", "aria-pressed": String(got.get(line) === p), text: PART[p] }), ()=>{ if(got.get(line) === p) got.delete(line); else got.set(line, p); draw(); [...box.children[k].querySelectorAll("button")].find((x)=> x.textContent === PART[p]).focus({ preventScroll: true }); }))))));
      foot.replaceChildren(got.size ? btn("btn m-go", "存好", save) : btn("m-link is-wide", all.length > near.length ? "全部 " + all.length + " 筆一起選" : "選確定的一天", whenForm, "calendar"));
    };
    draw();
    return card(head("這" + (near.length > 1 ? " " + near.length + " " : "") + "筆大概什麼時候？", "沒選的花費先當月初"), box, err, foot);
  }
  // 平常用不到的都收在這裡，按了才打開
  function moreCard(bare){
    const b = M.book, g = model(), n = C.forecast(b.months, b.installments, b.fixed).filter(isOld).length + b.worth.length;
    return card(head("其他"), menu([g ? ["chart", "花費怎麼估的", spendPage, "一個月約 " + money(round(g.soon))] : null, ["list", "每個月的數字", numbersPage], n ? ["calendar", "以前的紀錄", oldPage] : null, ["trend", "範圍怎麼算的", howPage], bare ? ["wallet", "加固定支出", ()=> fixedForm(), "電話費、房租"] : null, bare ? ["card", "加分期", ()=> instForm()] : null]));
  }

  const endOf = (path)=> path[path.length - 1];
  const hitOf = (path, g)=> C.reach(path.map((p)=> ({ month: p.month, value: g.on === "cash" ? p.net : p.total })), Number(g.amount));
  // 預測準不準。每次對餘額，資料庫會拿以前存的預測來比（money_scores）；同一天有好幾個，先看最接近一個月前的
  const agoText = (n)=> n >= 26 && n <= 35 ? "一個月前" : n >= 85 && n <= 95 ? "三個月前" : n + " 天前";
  function scored(){
    const by = new Map(); (M.book.scores || []).forEach((x)=>{ const o = by.get(x.day); if(!o || Math.abs(x.ahead - 30) < Math.abs(o.ahead - 30)) by.set(x.day, x); });
    const all = [...by.values()].sort((a, b)=> a.day < b.day ? 1 : -1);
    return all.length ? { list: all, n: all.length, miss: all.reduce((a, x)=> a + Math.abs(Number(x.real) - Number(x.said)), 0) / all.length, last: all[0].day === today() ? all[0] : null, hit: all.filter((x)=> Math.abs(Number(x.real) - Number(x.said)) <= Number(x.wide)).length } : null;
  }
  function scoreCard(){
    const S = scored();
    if(!S) return card(head("預測準不準"), note("每天第一次打開，都會記下當時的預測。之後對餘額，這裡就會列出當時估多少、實際多少。隔三天以上才比得出來。"));
    return card(head("預測準不準", note("對過 " + S.n + " 次")), list(S.list.slice(0, 6).map((x)=>{ const v = Number(x.real) - Number(x.said); return row({ text: agoText(x.ahead) + "估 " + money(Number(x.said)), date: [md(x.day)], sub: "實際 " + money(Number(x.real)) }, { value: Math.abs(v) < 1 ? "剛好" : (v > 0 ? "多 " : "少 ") + money(Math.abs(v)) }, null, "is-tight"); })),
      h("p", { class: "m-say" }, "平均差 ", h("b", { text: money(round(S.miss)) }), "，" + S.n + " 次裡有 " + S.hit + " 次落在當時的範圍裡。"), note("範圍會跟著調整：一直很準就收窄，常常超出就放寬。"));
  }
  // 開始對餘額以前，沒有記到月底結存的月份
  const blankLink = ()=>{ const n = C.blanks(M.book, today()).length; return n ? h("div", { class: "m-foot" }, note("有 " + n + " 個月沒有月底餘額。補上以後，花費會估得比較準。"), btn("m-link is-wide", "一次補上", ()=> M.form ? swapForm(blankForm) : blankForm(), "pencil")) : null; };
  function blankForm(){
    const b = M.book, all = C.blanks(b, today()), els = new Map(), pay = all.some((x)=> x.pay);
    makeForm("補上月底餘額", [card(head("那天有多少", "不知道就空著"), all.map((x)=>{ const el = numIn("", { placeholder: "空著" }); els.set(x.month, el); return field(mName(x.month), el, md(x.day) + (x.pay ? "，發薪前" : "")); })), note("填帳戶加起來、扣掉還沒繳的卡費以後的數字。銀行 App 的交易明細看得到每天的餘額。" + (pay ? "看發薪前一天的，才跟以前的預估對得起來。" : ""))], "存好", async (err)=>{
      const v = {}; let bad = false; els.forEach((el, m)=>{ const x = read(el, { empty: null }); if(x === undefined) bad = true; else if(x != null) v[m] = x; });
      if(bad) return "bad";
      const n = Object.keys(v).length;
      if(!n){ err.textContent = "至少填一個月。"; return "bad"; }
      return commit(saveMonths(C.fill(b, v)), ()=>{ const g = model(); return "補好 " + n + " 個月了" + (g ? "，現在估平常一個月花 " + money(round(g.soon)) : ""); }, err);
    });
  }
  // 花費怎麼估的：以前花多少、之後大概多少、猜得準不準
  function spendPage(){
    const g = model(), b = M.book, d = today(), now = nowYm(), err = h("p", { class: "m-err", role: "alert" });
    if(!g) return;
    const wide = 1.2816 * Math.hypot(g.sd, g.noise) * g.soon / g.level, lo = Math.max(0, g.soon - wide), hi = g.soon + wide, v = round(g.soon), was = round(g.level), from = C.addMonth(now, 1), off = g.segs.filter((s)=> s.off), all = C.foresee(b, d).months, one = all.filter((r)=> C.ym(r.month) > now).slice(0, 12), year = one.reduce((s, r)=> s + Number(r.living), 0) + (g.big ? g.big.planned * one.length : 0);
    const span = (s)=> s.from === s.to ? mName(s.from) : mName(s.from) + "到 " + mName(s.to), G_ = g.big, left = G_ ? Math.max(0, G_.rate - G_.planned) : 0;
    const set = async ()=>{ const rows = C.setFrom(b.months, "living", from, v), x = await saveMonths(rows); if(x.error){ err.textContent = "沒有存進去，檢查網路後再按一次。"; return; } await load(); closeForm(); say("生活費從 " + mName(from) + "起改成 " + money(v) + "了"); };
    openForm("之後會花多少", h("div", { class: "m-form" },
      card(note("接下來一年，大概會花"), h("p", { class: "m-big is-mid", text: "NT$" + money(round(year)) }), note("平常的加上大筆，包含計畫裡已經排的。")),
      scoreCard(),
      card(head("平常的花費", note("一個月")), g.months ? h("div", { class: "m-bleed" }, G.spending({ w: formW(), h: 170, segs: g.segs, now, level: g.soon, lo, hi, plan: g.base, hide: M.hide, label: "以前每個月平常花多少，和之後的預測" })) : null,
        g.months ? h("p", { class: "m-keys" }, h("span", { class: "is-was", text: "以前" }), h("span", { class: "is-next", text: "之後" }), h("span", { class: "is-plan", text: "計畫寫的" })) : null,
        h("p", { class: "m-say" }, "之後一個月大約 ", h("b", { text: money(v) }), "，十次有八次在 " + money(round(lo)) + " 到 " + money(round(hi)) + " 之間。計畫寫 " + money(g.base) + "。"),
        Math.abs(was - v) >= 100 ? note("過去實際一個月大約 " + money(was) + "。你改了計畫，所以之後的跟著改。") : null,
        ...off.map((s)=> note(span(s) + "的結存比算出來的多太多，應該有沒記到的收入，所以沒有拿來算。")), blankLink(),
        Math.abs(v - g.base) >= Math.max(500, g.base * .05) ? h("div", { class: "m-acts" }, sureBtn("把計畫改成 " + money(v), set)) : null, err),
      G_ ? card(head("大筆的花費", note("過去 " + G_.months + " 個月")), list(G_.list.slice().sort((x, y)=> x.month < y.month ? 1 : -1).slice(0, 8).map((x)=> row({ text: x.name, sub: mName(x.month, true) }, { value: money(-x.amount) }, null, "is-tight"))),
        h("p", { class: "m-say" }, G_.months + " 個月裡有 " + G_.hits + " 個月有大筆，平均一個月 ", h("b", { text: money(round(G_.rate)) }), "。"),
        note(left >= 100 ? "計畫之後一年已經排了平均一個月 " + money(round(G_.planned)) + "，還差的 " + money(round(left)) + " 會平均算進每一天。" : "計畫排的已經比以前多，不用再加。"), btn("m-link is-wide", "把知道的大筆排進計畫", ()=> swapForm(()=> changeForm(null, { what: "out" })), "plus")) : null,
      card(head("怎麼估的"), h("p", { class: "m-say is-first", text: "平常的花費：一開始先相信計畫，每多一段結存或對餘額的紀錄，就往實際花的靠，越近的越重要。" }), note("大筆的花費：看以前多久一次、一次多少，再扣掉計畫裡已經排的。"),
        g.proof ? note("拿前面的紀錄猜後面一段，試了 " + g.proof.n + " 次：平均一個月差 " + money(g.proof.model) + "，照計畫寫的會差 " + money(g.proof.plan) + "。" + (g.proof.n < 5 ? "次數還少，參考就好。" : "")) : null,
        note("沒有對餘額的那幾天，用平常的花費加上計畫裡該進出的估到今天，所以不會因為幾天沒記就偏掉。"), note("每次對餘額都會再學一次。滿兩年以後的紀錄，才看得出過年、暑假這種每年固定會多花的月份。"))));
  }

  // 買得起嗎：一次付清和分期一起比，挑最好的日子
  let shop_ = null;
  const shop = ()=>{ const o = look(); if(!shop_ || shop_.look !== o) shop_ = { look: o, at: C.buyer(view(), today(), o) }; return shop_.at; };
  const wayName = (w)=> w.n === 1 ? "一次付清" : "分 " + w.n + " 期", feeRate = ()=>{ const v = C.evalAmount(M.fee); return v > 0 && v <= 100 ? v / 100 : 0; };
  const dayName = (S, i)=> i ? ymd(S.days[i].day) : "今天";
  // 更久以後不夠的那一天：是買了才不夠，還是本來就不夠
  const tightText = (S, c)=> c.was < S.floor ? "注意：照計畫，" + ymd(c.tight.day) + " 本來就會" + (c.was < 0 ? "不夠 " + money(-c.was) : "只剩 " + money(c.was)) + "，買了" + (c.tight.left < 0 ? "會不夠 " + money(-c.tight.left) : "剩 " + money(c.tight.left)) + "。" : "注意：買了以後，" + ymd(c.tight.day) + " 會" + (c.tight.left < 0 ? "不夠 " + money(-c.tight.left) : "只剩 " + money(c.tight.left)) + "。";
  // 買了和不買的兩條線，和最緊的那天
  function buyLines(S, w, i, width){
    const c = S.check(w, i), t = c.tight, d = today(), months = c.usual ? t.left / c.usual : 0, tk0 = C.daysBetween(d, t.day), far0 = Math.min(S.days.length - 1, Math.max(i + 365, i + (w.n > 1 ? w.n * 31 + 45 : 0), tk0 < 900 ? tk0 + 45 : 0)), far = Math.min(S.days.length - 1, far0 + C.daysBetween(S.days[far0].day, C.dayOf(S.days[far0].day.slice(0, 7), 31))), base = S.days.slice(0, far + 1), after = base.map((q)=> q.cash), long = far > 750; S.walk(w, i, (k, v, paid)=>{ after[k] = base[k].cash - paid; }, far);
    const pt = (q, v)=> ({ t: tOf(q.day), v, when: q.day === d ? "now" : "next", day: q.day }), pts = base.map((q)=> pt(q, q.cash)), alt = base.map((q, k)=> pt(q, after[k])), says = h("p", { class: "m-hero-s" }), at = (k)=>{ says.textContent = (k ? ymd(pts[k].day) : "今天") + "：不買 " + money(pts[k].v) + "，買了 " + money(alt[k].v); }, tk = Math.min(far, tk0);
    const chart = G.timeline({ w: width, h: 190, pts, alt, axis: true, hide: M.hide, leap: 30, at: tk, thin: long ? (p)=> p.day === C.dayOf(p.day.slice(0, 7), 31) || p.day === t.day : null, label: "買了和不買，每天的存款", pick: at, text: (k)=> ymd(pts[k].day) + "，買了 " + money(alt[k].v) }); chart.el.classList.add("is-day"); at(tk);
    return [chart.el, h("p", { class: "m-keys" }, h("span", { class: "is-next", text: "不買" }), h("span", { class: "is-alt", text: "買了" })), says,
      h("p", { class: "m-say" }, "最緊的一天是 ", h("b", { text: ymd(t.day) }), t.left < 0 ? "，會不夠 " + money(-t.left) + "。" : "，還有 " + money(t.left) + (months >= .1 ? "，大約 " + (months >= 10 ? Math.round(months) : Math.round(months * 10) / 10) + " 個月的生活費。" : "。")),
      t.left >= 0 && tk0 <= 400 ? note(t.bad < 0 ? "如果花得比預估多，那天可能會不夠 " + money(-t.bad) + "。" : "就算花得比預估多，那天大概也還有 " + money(t.bad) + "。") : null].filter(Boolean);
  }
  // 放進計畫：帶到那張表單，再按「存好」才會改
  const putBuy = (S, w, i)=>{ const q = S.days[i].day, m = q.slice(0, 7); if(w.n === 1) changeForm(null, { what: "out", amount: w.pay, month: m, day: Number(q.slice(8)) }); else instForm(null, { amount: w.total, periods: w.n, start: C.addMonth(m, 1), day: w.card ? w.card.due : Number(q.slice(8)) }); };
  function askBuy(){
    const S = shop(), el = numIn(C.evalAmount(M.want), { class: "m-in is-num is-amount", placeholder: "0", "aria-label": "要花多少" }), fee = numIn(C.evalAmount(M.fee), { placeholder: "0" }), out = h("div", { "aria-live": "polite" }), chart = h("section", { class: "m-card" }), ways = h("section", { class: "m-card" }), feeBox = field("分期一年的利率", fee, "%，零利率就空著");
    let sel = null;   // 自己點過的那一種：{ n, now 今天就買 }
    const draw = ()=>{
      const v = C.evalAmount(el.value); M.want = el.value; M.fee = fee.value; feeBox.hidden = chart.hidden = ways.hidden = !(v > 0);
      if(!(v > 0)){
        const soon = Array.from({ length: Math.min(45, S.last) + 1 }, (_, i)=> i).reduce((x, i)=> S.room(i) > S.room(x) + 500 ? i : x, 0);
        out.replaceChildren(h("p", { class: "m-say" }, "今天最多可以花 ", h("b", { text: money(S.room(0)) }), ...(soon ? ["，" + ymd(S.days[soon].day) + " 可以花到 ", h("b", { text: money(S.room(soon)) })] : []), "。"),
          S.calm(soon) < S.room(soon) - 1 ? note("花超過 " + money(S.calm(soon)) + " 的話，" + ymd(S.low(soon)) + " 那天會" + (S.floor ? "低於要留的。" : "不夠。")) : ""); return;
      }
      const all = S.ways(v, feeRate()), best = S.best(all), w = best && best.way, lines = [], first = (f)=> all.filter(f).sort((x, y)=> x.ok - y.ok || x.n - y.n)[0];
      if(best){
        const c = S.check(w, best.at), early = first((x)=> x.ok >= 0 && x.ok < best.at), calm = all.filter((x)=> x.sure >= 0).sort((x, y)=> x.sure - y.sure || x.n - y.n)[0];
        lines.push(h("p", { class: "m-say" }, best.at ? "最好的時機是 " : "", h("b", { text: best.at ? ymd(S.days[best.at].day) : "今天就可以買" }), "，" + wayName(w) + (w.n > 1 ? "，每期 " + money(w.pay) : "") + (best.at ? "。還要等 " + best.at + " 天。" : "。")));
        if(early) lines.push(note("想早一點，" + dayName(S, early.ok) + (early.ok ? " " : "") + wayName(early) + "也可以" + (early.n > 1 ? "，每期 " + money(early.pay) : "") + (early.extra >= 1 ? "，總共多付 " + money(early.extra) : "") + "。"));
        if(w.n > 1 && all[0].ok >= 0){ const one = all[0], t = S.check(one, one.ok).tight; lines.push(note((one.ok > best.at ? "想一次付清，等到 " + dayName(S, one.ok) : "一次付清也可以") + (best.safe && one.ok !== one.sure ? "，但 " + ymd(t.day) + " 會" + (t.left < 0 ? "不夠 " + money(-t.left) : "只剩 " + money(t.left)) : "") + "。")); }
        if(!best.safe) lines.push(note(tightText(S, c) + (calm ? (c.was < S.floor ? "" : "想要之後都夠，" + (calm.sure === best.at ? "可以改成" : calm.sure ? "等到 " + dayName(S, calm.sure) + "，" : "今天就買，") + wayName(calm) + "。") : ""), c.tight.left < 0 ? "m-down" : ""));
      }else lines.push(h("p", { class: "m-say" }, "照計畫，之後都不符合條件。最多的一天是 " + dayName(S, S.top) + "，可以花 ", h("b", { text: money(S.room(S.top)) }), "，還差 " + money(v - S.room(S.top)) + "。"));
      out.replaceChildren(...lines);
      // 每一種買法，按了上面的線就換成那一種
      const opts = all.map((x)=> ({ w: x, n: x.n, i: w === x ? best.at : x.ok >= 0 ? x.ok : S.top, text: wayName(x) + (w === x ? "，推薦" : ""), sub: x.n === 1 ? "" : "每期 " + money(x.pay) + (x.extra >= 1 ? "，總共多付 " + money(x.extra) : ""), value: x.full ? "額度不夠" : x.ok < 0 ? "買不起" : x.ok ? ymd(S.days[x.ok].day) + " 起" : "今天可以", good: !x.full && x.ok >= 0 }));
      if(all[0].ok !== 0) opts.unshift({ w: all[0], n: 1, now: true, i: 0, text: "今天就買", sub: "", value: S.check(all[0], 0).tight.left < 0 ? "會不夠" : "太緊", good: false });
      const cur = opts.find((x)=> sel && x.n === sel.n && !!x.now === !!sel.now && !x.w.full) || opts.find((x)=> x.w === w && !x.now) || opts[0], left = (x)=>{ const t = S.check(x.w, x.i).tight; return t.left < 0 ? ymd(t.day) + " 會不夠 " + money(-t.left) : "最緊的時候剩 " + money(t.left); };
      const pick = (x)=>{ sel = { n: x.n, now: !!x.now }; draw(); const b = ways.querySelector('[aria-pressed="true"]'); if(b) b.focus({ preventScroll: true }); };
      ways.replaceChildren(head("怎麼買", "按了就看那條線"), list(opts.map((x)=>{ const r = row({ text: x.text, sub: x.w.full ? x.sub : [x.sub, left(x)].filter(Boolean).join("，") }, { value: x.value, cls: x.good ? "m-up" : "m-soft" }, x.w.full ? null : ()=> pick(x), "is-pick"); if(!x.w.full) r.setAttribute("aria-pressed", String(x === cur)); return r; })),
        h("div", { class: "m-acts" }, btn("btn secondary", "看怎麼算的", ()=> buyPage(cur.w, cur.i)), btn("btn", "放進計畫", ()=> putBuy(S, cur.w, cur.i))));
      chart.replaceChildren(head(dayName(S, cur.i) + (cur.i ? " " : "") + "買，" + wayName(cur.w)), ...buyLines(S, cur.w, cur.i, cardW()));
    };
    const later = lazy(draw);
    [el, fee].forEach((x)=> x.addEventListener("input", later)); draw();
    return { ask: [h("div", { class: "m-amount" }, h("span", { class: "m-unit", text: "NT$" }), el), feeBox, out], chart, list: [ways], more: [card(note("條件：買完付得出下個月的生活費和大筆，之外還能再撐 " + C.HOLD + " 個月，都不靠之後的薪水。分期的話，繳完以前每天也都要夠。"), h("div", { class: "m-foot is-list" }, list([row({ text: "帳戶至少要留", sub: "買完以後也不低於這個" }, { value: S.floor ? money(S.floor) : "沒有設" }, floorForm)])))] };
  }
  // 一種付法的細節：哪一天買、買完剩多少、之後最緊的是哪天
  function buyPage(w, i0){
    const S = shop(), d = today(), end = S.days[S.last].day, box = h("div", { class: "m-form" }), day = dateIn(S.days[i0].day, end); day.min = d; day.setAttribute("aria-label", "哪一天買");
    const step = (text, v, cls)=> row({ text }, { value: v, cls: cls === "is-sum" ? null : cls }, null, "is-tight" + (cls === "is-sum" ? " is-sum" : "")), top = h("div");
    const pass = (ok, text)=> h("li", { class: ok ? "is-ok" : "is-no" }, ico(ok ? "check" : "x"), h("span", { text }));
    const draw = (i)=>{
      const c = S.check(w, i), x = c.need, t = c.tight, good = c.next && c.hold && c.soon, best = w.ok;
      top.replaceChildren(...[h("p", { class: "m-say is-first" }, h("b", { text: good ? (c.later ? "這天可以買" : "這天可以買，但之後會" + (t.left < 0 ? "不夠" : "緊")) : "這天還不行" }), best >= 0 && best !== i ? "。" + wayName(w) + "最早是 " + dayName(S, best) + "。" : "。"),
        h("ul", { class: "m-pass" }, pass(c.next, "付得出下個月的生活費和大筆"), pass(c.hold, "之外還能再撐 " + C.HOLD + " 個月"), pass(c.soon, (w.n > 1 ? "繳完以前" : "這三個月") + (S.floor ? "每天都不低於 " + money(S.floor) : "每天都夠"))), c.later ? null : note(tightText(S, c), c.tight.left < 0 ? "m-down" : "")].filter(Boolean));
      while(box.children.length > 1) box.lastChild.remove();
      box.append(
        card(head("買了以後的存款"), ...buyLines(S, w, i, formW())),
        card(head(dayName(S, i) + (i ? " " : "") + "買，夠不夠"), list([step("那天的存款", money(c.have)), c.kept >= 1 ? step("先留起來的", money(-c.kept)) : null, c.now ? step("付清", money(-c.now)) : step("前 " + Math.min(w.n, 1 + C.HOLD) + " 期", money(-c.rest)), step("下個月的生活費", money(-x.live)), x.big >= 1 ? step("下個月的大筆", money(-x.big)) : null, x.bill >= 1 ? step("下個月的固定支出、分期、卡費", money(-x.bill)) : null, step("再撐 " + C.HOLD + " 個月", money(-x.hold)), step(c.over < 0 ? "還差" : "還多", money(Math.abs(c.over)), "is-sum")].filter(Boolean)), note("沒有算之後的薪水；每個月的投資可以先停，也沒有算。", "m-foot")),
        btn("btn m-go", "放進計畫", ()=> swapForm(()=> putBuy(S, w, i))));
    };
    day.addEventListener("change", ()=>{ if(day.value) draw(S.at(day.value)); });
    box.append(card(h("div", { class: "m-two is-top" }, h("b", { text: money(w.n === 1 ? w.pay : w.total) }), h("span", { text: wayName(w) + (w.n > 1 ? "，每期 " + money(w.pay) : "") })), field("哪一天買", day), top));
    openForm("買得起嗎", box); draw(i0);
  }
  function floorForm(){
    const el = numIn(Number(M.book.floor) || "", { placeholder: "0" });
    makeForm("帳戶至少要留", [card(field("金額", el, "台幣"))], "存好", async (err)=>{ const v = read(el, { empty: 0, min: 0 }); return v === undefined ? "bad" : commit(settings({ floor: v }), "改好了", err); }, null, "試算「買東西」的時候，買完也不會低於這個數字；月曆上哪一天會低於它，那天的餘額會變紅。");
  }

  // 先留起來：為之後的大筆，每個月先存一點
  function keepCard(){
    const b = M.book, d = today(), all = C.keeps(b, d), now = nowYm();
    if(!all.length){
      const row_ = b.months.find((x)=> C.ym(x.month) === now), min = Math.max(5000, row_ ? Number(row_.living) : 0), l = C.changes(b.months, now).flatMap((x)=> x.lines).find((x)=> x.type === "event" && -x.amount >= min && !x.save && x.month > C.addMonth(now, 1));
      if(!l) return null;
      const due = C.dayOf(l.month, l.day || 1);
      return card(head(l.name), h("p", { class: "m-say is-first" }, mName(l.month, true) + "的" + l.name + "要 " + money(-l.amount) + "。從今天開始每個月留 ", h("b", { text: money(-l.amount / (C.daysBetween(d, due) / 30.44)) }), "，到時候就不用一次拿出來。"), btn("m-link is-wide", "每個月先留一點", ()=> changeForm(l, { save: true })));
    }
    const low = look().days.slice(0, 366).map((x)=> ({ day: x.day, left: x.cash - C.keptAt(all, x.day) })).reduce((x, y)=> y.left < x.left ? y : x), kept = C.keptAt(all, d), lines = C.changes(b.months, now).flatMap((x)=> x.lines).filter((x)=> x.type === "event" && x.save);
    return card(head("先留起來"), all.map((x)=> on(h("button", { type: "button", class: "m-hold is-keep" }, h("span", { class: "m-hold-a" }, h("b", { text: x.name }), h("b", { text: "每月 " + money(x.month) })), bar(x.saved / x.amount), h("span", { class: "m-two" }, h("span", { text: "已經留 " + money(x.saved) + "／" + money(x.amount) }), h("span", { text: ymd(x.due) + " 要付" }))), ()=>{ const l = lines.find((y)=> y.name === x.name && -y.amount === x.amount); if(l) changeForm(l); })),
      h("p", { class: "m-say" }, "扣掉先留的，現在可以動用 ", h("b", { text: money(C.totals(here()).cash - kept) }), "。"),
      low.left < 0 ? note("注意：照計畫，" + ymd(low.day) + " 會留不出來，少 " + money(-low.left) + "。", "m-down") : null);
  }

  function drawResult(box, base, alt, cash){
    const b = M.book, g = b.goal, a = endOf(base), z = endOf(alt), d = cash ? z.net - a.net : z.total - a.total, low = alt.reduce((x, p)=> p.net < x.net ? p : x), err = h("p", { class: "m-err", role: "alert" }), out = [];
    out.push(h("p", { class: "m-say" }, "到 " + mName(a.month, true) + (cash ? "，存款會" : "，總資產會"), h("b", { class: d >= 0 ? "m-up" : "m-down", text: (d >= 0 ? "多 " : "少 ") + wan(Math.abs(d)) }), "，變成 " + wan(cash ? z.net : z.total) + "。"));
    if(g){
      const was = hitOf(base, g), hit = hitOf(alt, g), k = was && hit ? C.monthsBetween(hit, was) : 0, name = g.name || "目標";
      out.push(h("p", { class: "m-say", text: hit && was ? (k ? "「" + name + "」會" + (k > 0 ? "早 " : "晚 ") + Math.abs(k) + " 個月，" + mName(hit, true) + "到。" : "「" + name + "」到的月份不變。") : hit ? "「" + name + "」變成 " + mName(hit, true) + "會到。" : was ? "「" + name + "」就到不了了。" : "「" + name + "」還是到不了。" }));
    }
    if(low.net < 0) out.push(h("p", { class: "m-say m-down", text: "注意：" + mName(low.month, true) + "的存款會不夠 " + money(-low.net) + "。" }));
    const apply = sureBtn("照這樣改計畫", async ()=>{
      const w = M.what, rows = tried().rows, r1 = rows.length ? await saveMonths(rows) : {}, r2 = !r1.error && w.rate != null ? await settings({ annual_return: w.rate }) : {};
      if(r1.error || r2.error){ err.textContent = "沒有存進去，檢查網路後再按一次。"; return; }
      M.what = Object.assign({}, NO_IF); await load(); render(); say("計畫改好了");
    });
    out[0].classList.add("is-first");
    box.replaceChildren(...out, err, h("div", { class: "m-acts" }, btn("btn secondary", "還原", ()=>{ M.what = Object.assign({}, NO_IF); again(); }), apply));
  }
  function KEYS_OF(r, w, put){
    let x = C.setFrom([r], "living", C.ym(r.month), Math.max(0, w.save && M.guess && model() ? Math.round(model().expect(Number(r.living)) - w.save) : Number(r.living) - w.save))[0] || r;
    x = C.setFrom([x], "invest", C.ym(r.month), Math.max(0, Number(r.invest) + w.invest))[0] || x;
    if(x !== r) put([x]);
  }

  // 計畫：由上往下的一條線，只有變化的月份才出現
  function pathCard(base){
    const b = M.book, now = nowYm(), nodes = new Map(C.changes(b.months, now).map((x)=> [x.month, x.lines.slice()])), at = new Map(base.map((p)=> [p.month, p])), keeps = C.keeps(b, today()), add = (m, l)=>{ if(m < now || !at.has(m)) return; if(!nodes.has(m)) nodes.set(m, []); nodes.get(m).push(l); };
    b.installments.forEach((i)=>{ const a = C.ym(i.start_month); if(a > now) add(a, { type: "inst", i, start: true }); if(C.instEnd(i) >= now) add(C.addMonth(C.instEnd(i), 1), { type: "inst", i }); });
    const line = (l, first, at_)=>{
      const to = !l.until ? "" : l.until === at_ ? "只有這個月" : "到 " + (l.until.slice(0, 4) === at_.slice(0, 4) ? "" : l.until.slice(0, 4) + " 年 ") + Number(l.until.slice(5)) + " 月";
      const b_ = (icon, text, value, sub, go, cls)=> on(h("button", { type: "button", class: "m-pl" }, h("span", { class: "m-pl-i" }, ico(icon)), h("span", { class: "m-t" }, text, sub ? h("small", { text: sub }) : null), h("span", { class: "m-v " + (cls || ""), text: value })), go);
      const icon = { salary: "wallet", living: "utensils", invest: "trend" };
      if(l.type === "set"){ const d = l.from == null ? 0 : l.to - l.from; return b_(icon[l.key], l.to || first ? WORD[l.key] : WORD[l.key] + "沒有了", l.to || first ? money(l.to) : "", first ? to || null : (d > 0 ? "多 " : "少 ") + money(Math.abs(d)) + (to && "，" + to), ()=> changeForm(l)); }
      if(l.type === "event") return b_(l.amount < 0 ? "bag" : "coins", l.name, signed(l.amount), [l.months.length > 1 ? "每年 " + Number(l.month.slice(5)) + (l.part ? " " + PART[l.part] : l.day ? "/" + l.day : " 月") + "，到 " + endOf(l.months).slice(0, 4) + " 年" : (l.part ? PART[l.part] + "，" : l.day ? md(C.dayOf(l.month, l.day)) + "，" : "") + "一次", ...keeps.filter((k)=> l.save && k.name === l.name && k.due.slice(0, 7) === l.month).map((k)=> "每月先留 " + money(k.month))].join("，"), ()=> changeForm(l), l.amount > 0 ? "m-up" : "");
      return b_("card", l.i.name + (l.start ? "分期開始" : "分期繳完"), signed((l.start ? -1 : 1) * C.instPay(l.i)), l.start ? "每月扣，共 " + l.i.periods + " 期" : "每月多出來的", ()=> instForm(l.i), l.start ? "" : "m-up");
    };
    let year = now.slice(0, 4);
    const items = [...nodes].sort((x, y)=> x[0] < y[0] ? -1 : 1).map(([m, lines])=>{
      const y = m.slice(0, 4), p = at.get(m), top = h("div", { class: "m-path-h" }, h("b", { text: (m === now ? "現在" : (y !== year ? y + " 年 " : "") + Number(m.slice(5)) + " 月") }), h("span", { class: p.net < 0 ? "m-down" : null, text: "月底存款 " + wan(p.net) })); year = y;
      return h("li", { class: m === now ? "is-now" : null }, top, lines.map((l)=> line(l, m === now, m)));
    });
    // 先看最近的；後面的收起來
    const near = items.length > 6 ? 4 : items.length, ol = h("ol", { class: "m-path" }, items.slice(0, near)), later = items.slice(near);
    const low = base.slice(1).reduce((a, p)=> !a || p.net < a.net ? p : a, null), end = endOf(base).month;
    return card(head("計畫", btn("m-link", "加一個變化", ()=> changeForm(), "plus")), low && low.net < C.totals(here()).net ? h("p", { class: "m-say is-first" }, "存款最少的時候是 " + mName(low.month, true) + "，", low.net < 0 ? h("b", { class: "m-down", text: "會不夠 " + money(-low.net) }) : h("b", { text: "剩 " + money(low.net) }), "。") : null, ol, later.length ? fold("之後還有 " + later.length + " 個月份有變化", "path", (body)=> body.append(h("ol", { class: "m-path" }, later))) : null,
      h("div", { class: "m-h m-foot" }, note("計畫到 " + mName(end, true)), btn("m-link", "再加一年", async (e)=>{ const x = e.currentTarget; x.disabled = true; const r = await saveMonths(C.extend(b.months, 12)); if(r.error){ x.disabled = false; say("沒有存進去，檢查網路後再按一次。", true); return; } await load(); const y = scrollY; render(); window.scrollTo(0, y); say("計畫到 " + mName(C.addMonth(end, 12), true) + "了"); }, "plus")));
  }
  // 每個月要付的：固定支出和分期放在一起，右邊都是一個月的金額
  function monthlyCard(){
    const b = M.book, now = nowYm(), insts = b.installments, open = insts.filter((i)=> C.instEnd(i) >= now), live = fixedList().filter((f)=> !f.end_month || C.ym(f.end_month) >= now), old = insts.filter((i)=> !open.includes(i)).concat(fixedList().filter((f)=> !live.includes(f)));
    const rest = insts.reduce((a, i)=> a + C.instLeft(i, now), 0), sum = C.fixedAt(b, now).reduce((a, f)=> a + Number(f.amount), 0) + C.instsAt(insts, now).reduce((a, i)=> a + i.pay, 0);
    const fix = (f)=> row({ text: f.name, sub: [f.day ? "每月 " + f.day + " 號" : "沒有指定日子", C.ym(f.start_month) > now ? mName(C.ym(f.start_month)) + "開始" : f.end_month ? "到 " + mName(C.ym(f.end_month)) : "", f.in_living ? "" : "生活費以外"].filter(Boolean).join("，") }, { value: money(Number(f.amount)) }, ()=> fixedForm(f));
    const inst = (i)=>{ const at = C.instAt(i, now); return row({ text: i.name, sub: at ? "分期，第 " + at.no + "／" + at.of + " 期" : C.instEnd(i) < now ? i.periods + " 期，繳完了" : "分期，" + mName(C.ym(i.start_month)) + "開始，共 " + i.periods + " 期" }, { value: money(at ? at.pay : C.instPay(i)), sub: C.instLeft(i, now) ? "之後還有 " + money(C.instLeft(i, now)) : null }, ()=> instForm(i)); };
    if(!live.length && !open.length && !old.length) return null;   // 沒用過就不放卡片，要加的話在「其他」裡
    return card(head("每個月要付的"), live.length || open.length ? list([...live.map(fix), ...open.map(inst), live.length + open.length > 1 && sum ? row({ text: "這個月一共" }, { value: money(sum) }, null, "is-sum") : null]) : note("電話費、房租、訂閱這種每個月都一樣的，填一次就會自己排進月曆。"),
      rest ? note("分期之後還要繳 " + money(rest) + "，沒有算進總資產。", "m-foot") : null, old.length ? h("div", { class: "m-foot" }, fold("已經結束的 " + old.length + " 個", "ended", (body)=> body.append(list(old.map((x)=> x.periods ? inst(x) : fix(x)))))) : null,
      h("div", { class: "m-acts" }, btn("btn secondary", "加固定支出", ()=> fixedForm()), btn("btn secondary", "加分期", ()=> instForm())));
  }
  // 圖上的每個數字這裡都查得到；只想改某一個月也從這裡
  const three = (cells)=> h("p", { class: "m-mhead", "aria-hidden": "true" }, cells.map((text)=> h("span", { text }))), line3 = (a, b, c, go)=> on(h("button", { type: "button", class: "m-row is-tight m-mrow" }, h("span", { text: a }), h("span", { text: b }), h("span", { text: c })), ()=> swapForm(go));
  function numbersPage(){
    const base = C.project(view(), today());
    openForm("每個月的數字", h("div", { class: "m-form" }, [...new Set(base.map((p)=> p.month.slice(0, 4)))].map((y)=> card(head(y + " 年"), three(["月底", "存款", "總資產"]), list(base.filter((p)=> p.month.startsWith(y)).map((p)=> line3(Number(p.month.slice(5)) + " 月", money(p.net), money(p.total), ()=> monthForm(p))))))));
  }
  function oldPage(){
    const b = M.book, old = C.forecast(b.months, b.installments, b.fixed).filter(isOld).reverse(), worth = b.worth.slice().reverse();
    openForm("以前的紀錄", h("div", { class: "m-form" },
      old.length ? card(head("每個月的結存"), three(["月底", "原本預估", "實際"]), list(old.map((x)=> line3(mName(x.month), money(x.est), x.actual == null ? "–" : money(x.actual), ()=> monthForm(x))))) : null,
      worth.length ? card(head("每天的總資產"), three(["日期", "", "總資產"]), list(worth.map((w)=> line3(ymd(w.day), "", money(Number(w.cash) + Number(w.stock)), ()=> worthDay(w))))) : null));
  }
  function howPage(){
    const b = M.book, n = C.misses(b, today()).length, g = M.guess && model(), hasStock = C.totals(b).stock > 0;
    openForm("範圍怎麼算的", h("div", { class: "m-form" }, card(h("p", { class: "m-say is-first", text: (g ? "線是照計畫走、花費照過去估的結果。" : "線是照計畫走的結果。") + "淡色的範圍，是用下面的起伏把之後試算 400 次，去掉最好和最差的各一成，剩下的都落在裡面。" }), list([
      row({ text: "股票每年", sub: "你設定的" }, { value: rateText(Number(b.annual_return)) }, ()=> swapForm(returnForm)),
      row({ text: "股票一年的起伏", sub: hasStock ? "你每次買的價格，加上一般的情況" : "一般的 ETF" }, { value: "±" + Math.round(C.stockSwing(b) * 100) + "%" }),
      g ? row({ text: "一個月花多少", sub: "平常的加上大筆" }, { value: "約 " + money(round(g.soon + (g.big ? g.big.rate : 0))) }, ()=> swapForm(spendPage)) : row({ text: "存款一個月的誤差", sub: n >= 3 ? "以前的結存和計畫差多少" : "紀錄還不夠，先抓生活費的三成" }, { value: "±" + money(C.cashSwing(b, today())) })]),
      note("起伏是從過去算的，之後可能更大。換工作、生病這些沒發生過的，這裡不會知道。", "m-foot"))));
  }
  function worthDay(w){
    const err = h("p", { class: "m-err", role: "alert" });
    openForm(w.day.replace(/-/g, "/"), h("div", { class: "m-form" }, card(list([
      row({ text: "存款，扣掉卡費", sub: "還沒結清的也算在裡面" }, { value: money(Number(w.cash)) }), row({ text: "股票" }, { value: money(Number(w.stock)) }), row({ text: "總資產" }, { value: money(Number(w.cash) + Number(w.stock)) }, null, "is-sum")])),
      note("那天最後一次更新的樣子。數字不對的話可以刪掉這一天。"), err,
      delBtn({ text: "刪除這一天的紀錄", job: ()=> sb.from("money_worth").delete().eq("day", w.day), done: "刪除了" }, err)));
  }

  /* ---------- 股票 ---------- */
  function stockView(){
    const b = M.book, all = C.holdings(b.trades, b.prices, b.dividends), held = all.filter((x)=> x.shares > 0), gone = all.filter((x)=> !x.shares);
    if(!all.length) return { a: [card(h("p", { class: "m-say is-first", text: "還沒有買賣紀錄。記第一筆，就會算出現值和均價。" }), btn("btn m-go", "記一筆買賣", ()=> tradeForm()))] };
    const add = (f, l = held)=> l.reduce((a, x)=> a + f(x), 0), value = add((x)=> x.value), cost = add((x)=> x.cost), div = add((x)=> x.dividends, all), gain = add((x)=> x.gainAll), real = add((x)=> x.realized + (x.shares ? 0 : x.dividends), all), sold = all.some((x)=> x.trades.some((t)=> t.side === "sell"));
    const top = h("section", { class: "m-hero" }, h("p", { class: "m-hero-k", text: held.length ? "現在值，" + ymd(held[0].priceDate) + " 收盤" : "現在值" }), h("p", { class: "m-big", text: "NT$" + money(value) }),
      h("p", { class: "m-hero-s" }, "投入 " + money(cost) + "，", Math.abs(gain) < .5 ? "剛好打平" : h("b", { class: gain > 0 ? "m-up" : "m-down", text: (gain > 0 ? "賺 " : "賠 ") + money(Math.abs(gain)) + "（" + pct(gain / cost) + "）" })));
    // 每一支：條的長度是現值，直線是投入的錢。條超過直線就是賺
    const max = Math.max(...held.map((x)=> Math.max(x.value, x.cost)), 1);
    const one = (x)=> on(h("button", { type: "button", class: "m-hold" }, h("span", { class: "m-hold-a" }, h("b", { text: x.symbol }), h("b", { text: money(x.value) })),
      h("span", { class: "m-hold-bar", "aria-hidden": "true" }, h("i", { style: "width:" + (x.value / max * 100).toFixed(1) + "%" }), h("u", { style: "left:" + (x.cost / max * 100).toFixed(1) + "%" })),
      h("span", { class: "m-two" }, h("span", { text: shares(x.shares) + " 股，均價 " + CUR[x.cur] + fmt(x.avg, 2) }), h("span", { class: Math.abs(x.gainAll) < .5 ? null : x.gainAll > 0 ? "m-up" : "m-down", text: Math.abs(x.gainAll) < .5 ? "打平" : signed(x.gainAll) + "（" + pct(x.pct) + "）" }))), ()=> stockPage(x.symbol));
    const hold = card(head("持股", btn("m-link", "記買賣", ()=> tradeForm(), "plus")), list(held.map(one)), held.length ? h("p", { class: "m-legend" }, h("span", null, h("i", { class: "is-stock" }), "現值"), h("span", null, h("i", { class: "is-tick" }), "投入的錢")) : null,
      gone.length ? note("已經賣完", "m-foot") : null, gone.length ? list(gone.map((x)=> row({ text: x.symbol }, { value: signed(x.realized + x.dividends), sub: x.trades.length + " 筆" }, ()=> stockPage(x.symbol)))) : null);
    const extra = div || sold ? card(head("已經拿到的"), list([div ? row({ text: "股息", sub: "已經算進賺賠" }, { value: "+" + money(div), cls: "m-up" }) : null, sold ? row({ text: "賣掉的部分" }, { value: signed(real), cls: real >= 0 ? "m-up" : "m-down" }) : null])) : null;
    // 買進價格圖：買過 3 次以上的才畫；有好幾支就可以切換
    const many = held.filter((x)=> x.trades.length >= 3).sort((x, y)=> y.trades.length - x.trades.length);
    let chart = null;
    if(many.length){ const cur = many.find((x)=> x.symbol === M.sym) || many[0]; chart = card(head(cur.symbol + " 每次買進的價格", "圓越大，股數越多"), many.length > 1 ? h("div", { class: "m-below" }, chipsOf(many.map((x)=> [x.symbol, x.symbol]), cur.symbol, (v)=>{ M.sym = v; const y = scrollY; render(); window.scrollTo(0, y); })) : null, ...priceChart(cur)); }
    return { top, a: [hold, extra], b: [chart] };
  }
  function priceChart(x){
    const read = h("p", { class: "m-read", "aria-live": "polite" });
    const pick = (t)=> read.replaceChildren(...(t ? [h("b", { text: t.traded_on.replace(/-/g, "/") + (t.side === "sell" ? " 賣出 " : " 買進 ") + shares(t.shares) + " 股" }), h("span", { text: "每股 " + CUR[x.cur] + fmt(Number(t.price), 2) })] : [h("span", { text: "點圓點，看那一次的日期和股數" })]));
    pick(null);
    return [read, G.trades({ w: cardW(), s: x, today: today(), hide: M.hide, pick }), x.trades.some((t)=> t.side === "sell") ? h("p", { class: "m-legend" }, h("span", null, h("i", { class: "is-ring" }), "賣出")) : null];
  }
  function stockPage(symbol){
    const b = M.book, x = C.holdings(b.trades, b.prices, b.dividends).find((s)=> s.symbol === symbol), divs = b.dividends.filter((d)=> d.symbol === symbol);
    if(!x) return;
    const all = x.trades.slice().reverse(), near = all.length > 11 ? 8 : all.length;
    const one = (t)=> row({ text: t.traded_on.replace(/-/g, "/"), sub: (t.side === "sell" ? "賣 " : "買 ") + shares(t.shares) + " 股，每股 " + CUR[x.cur] + fmt(Number(t.price), 2) }, { value: (t.side === "sell" ? "+" : "") + money(Number(t.total)) }, ()=> swapForm(()=> tradeForm(t)));
    openForm(symbol, h("div", { class: "m-form" },
      card(note(x.shares ? "現在值，每股 " + CUR[x.cur] + fmt(x.price, 2) + "（" + ymd(x.priceDate) + "）" : "已經賣完"), h("p", { class: "m-big is-mid", text: "NT$" + money(x.value) }), x.shares ? h("p", { class: "m-two" }, h("span", { text: shares(x.shares) + " 股，投入 " + money(x.cost) }), h("span", { class: x.gainAll >= 0 ? "m-up" : "m-down", text: signed(x.gainAll) + "（" + pct(x.pct) + "）" })) : null),
      h("div", { class: "m-acts" }, btn("btn", "買賣", ()=> swapForm(()=> tradeForm(null, { symbol }))), btn("btn secondary", "股息", ()=> swapForm(()=> dividendForm(null, { symbol }))), x.market === "US" && x.shares ? btn("btn secondary", "現價", ()=> swapForm(()=> priceForm(x))) : null),
      divs.length ? card(head("股息"), list(divs.slice().reverse().map((d)=> row({ text: d.paid_on.replace(/-/g, "/"), sub: x.cur === "USD" ? "US$" + money(Number(d.amount), 2) : null }, { value: "+" + money(Number(d.total)), cls: "m-up" }, ()=> swapForm(()=> dividendForm(d)))))) : null,
      card(head("買賣", "共 " + all.length + " 筆"), list(all.slice(0, near).map(one)), all.length > near ? h("div", { class: "m-foot" }, fold("更早的 " + (all.length - near) + " 筆", "trades-" + symbol, (body)=> body.append(list(all.slice(near).map(one))))) : null)));
  }

  /* ---------- 設定 ---------- */
  function setView(){
    const b = M.book, cash = cashAccts(), cards = cardAccts(), held = C.holdings(b.trades, b.prices).filter((x)=> x.shares > 0), usd = held.some((x)=> x.market === "US") || cash.some((a)=> a.currency === "USD"), jpy = cash.some((a)=> a.currency === "JPY");
    const fxRow = (k, text)=>{ const p = b.prices[k]; return row({ text, sub: "自動更新" }, { value: p ? fmt(Number(p.price), k === "JPYTWD" ? 4 : 2) : "還沒有", sub: p ? ymd(p.price_date) : null }); };
    const day = (d)=> d ? "每月 " + d + " 號" : "還沒填";
    return { a: [
      card(head("帳戶", btn("m-link", "新增", ()=> accountForm(null, "cash"), "plus")), cash.length ? list(cash.map((a)=> row({ text: a.name }, { value: (a.currency === "TWD" ? "" : CUR[a.currency]) + money(Number(a.amount)) }, ()=> accountPage(a.id)))) : note("還沒有帳戶")),
      card(head("信用卡", btn("m-link", "新增", ()=> accountForm(null, "card"), "plus")), cards.length ? list(cards.map((a)=> row({ text: a.name, sub: a.due_day ? "每月 " + a.due_day + " 號繳" : "還沒填繳款日" }, { value: money(-C.cardUsed(b, a)), sub: "還沒繳" }, ()=> accountPage(a.id)))) : note("還沒有信用卡"))
    ], b: [
      card(head("每個月固定的日子", btn("m-link", "修改", daysForm, "pencil")), list([row({ text: "發薪日" }, { value: day(b.pay_day) }), row({ text: "投資的日子" }, { value: day(b.invest_day) }), ...cards.map((a)=> row({ text: a.name + "繳款" }, { value: day(a.due_day) }))])),
      card(head("計算的方式"), list([row({ text: "股票每年報酬率", sub: "推估之後的股票用" }, { value: rateText(Number(b.annual_return)) }, returnForm), row({ text: "帳戶至少要留", sub: "低於這個就會提醒" }, { value: Number(b.floor) ? money(Number(b.floor)) : "沒有設" }, floorForm), (b.split || []).length ? row({ text: "分帳", sub: "選哪些群組要算進來" }, { value: signed(C.splitTotal(b)) }, splitForm) : null])),
      card(head("股價和匯率"), list(held.map((x)=> x.market === "TW" ? row({ text: x.symbol, sub: "每天收盤後自動更新" }, { value: fmt(x.price, 2), sub: x.priced ? ymd(x.priceDate) : "還沒更新，先用成交價" }) : row({ text: x.symbol, sub: "美股，按一下更新" }, { value: "US$" + fmt(x.price, 2), sub: ymd(x.priceDate) + (x.priced ? "" : " 的成交價") }, ()=> priceForm(x))).concat(usd ? fxRow("USDTWD", "1 美元") : null, jpy ? fxRow("JPYTWD", "1 日圓") : null))),
      note("這一頁只有你的帳號打得開。金額存在資料庫裡，不會留在這台裝置上。")
    ] };
  }

  /* ---------- 數字鍵盤：手機上填金額用，有加減、可以直接跳下一格 ---------- */
  const Pad = (()=>{
    let box = null, cur = null;
    const touch = ()=> window.matchMedia("(pointer: coarse)").matches;
    const fields = ()=> [...document.querySelectorAll(".m-form input.is-num")].filter((x)=> x.offsetParent && !x.disabled && !x.closest("details:not([open])"));
    const press = (k)=>{
      if(!cur) return;
      const a = cur.selectionStart, z = cur.selectionEnd;
      if(k === "next"){ const all = fields(), n = all[all.indexOf(cur) + 1]; if(n) n.focus(); else cur.blur(); return; }
      if(k === "del") cur.setRangeText("", a === z ? Math.max(0, a - 1) : a, z, "end"); else cur.setRangeText(k, a, z, "end");
      cur.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const close = ()=>{ if(box){ box.remove(); box = null; document.body.classList.remove("has-pad"); } cur = null; };
    const open = (el)=>{
      cur = el;
      if(!box){
        const KEYS = ["7", "8", "9", "del", "4", "5", "6", "+", "1", "2", "3", "-", "0", "00", ".", "next"], NAME = { del: "刪一個字", "+": "加", "-": "減", ".": "小數點", next: "下一格" };
        box = h("div", { class: "m-pad", role: "group", "aria-label": "數字鍵盤" }, KEYS.map((k)=>{ const b = h("button", { type: "button", tabindex: "-1", "aria-label": NAME[k] || null, class: k === "next" ? "is-next" : /\d|\./.test(k) ? null : "is-op" }, k === "del" ? "⌫" : k === "next" ? "下一格" : k === "-" ? "−" : k); b.addEventListener("pointerdown", (e)=>{ e.preventDefault(); press(k); }); b.addEventListener("click", (e)=>{ if(!e.detail) press(k); }); return b; }));
        document.body.append(box); document.body.classList.add("has-pad");
      }
      const all = fields(); box.lastChild.textContent = all[all.length - 1] === el || !all.includes(el) ? "好了" : "下一格";
      requestAnimationFrame(()=>{ if(cur === el && box && el.getBoundingClientRect().bottom > box.getBoundingClientRect().top - 16) el.scrollIntoView({ block: "center" }); });
    };
    return { attach(el){ if(!touch()) return; el.setAttribute("inputmode", "none"); el.addEventListener("focus", ()=> open(el)); el.addEventListener("blur", ()=>{ setTimeout(()=>{ if(cur === el) close(); }, 0); }); }, close };
  })();

  /* ---------- 表單 ---------- */
  function input(attrs){ return h("input", Object.assign({ type: "text", class: "m-in", autocomplete: "off" }, attrs)); }
  // 12345.5 → "12,345.5"（小數照原樣，不補 0）
  const group = (v)=>{ const n = Number(v); if(!Number.isFinite(n)) return ""; const [a, b] = String(Math.abs(n)).split("."); return (n < 0 ? "-" : "") + a.replace(/\B(?=(\d{3})+$)/g, ",") + (b ? "." + b : ""); };
  function numIn(value, attrs){
    const el = input(Object.assign({ inputmode: "decimal", class: "m-in is-num", value: value == null || value === "" ? "" : group(value) }, attrs));
    el.addEventListener("focus", ()=> el.select());
    el.addEventListener("input", ()=> el.removeAttribute("aria-invalid"));
    el.addEventListener("blur", ()=>{ const v = C.evalAmount(el.value); if(v != null) el.value = group(v); });
    Pad.attach(el);
    return el;
  }
  const textIn = (attrs)=>{ const el = input(attrs); el.addEventListener("input", ()=> el.removeAttribute("aria-invalid")); return el; };
  const dateIn = (value, max)=> h("input", { type: "date", value, max: max === undefined ? today() : max, required: "" });
  let fid = 0;
  function field(text, el, sub, full){
    const id = "mf" + (++fid);
    el.id = id;
    return h("div", { class: "m-f" + (full ? " is-full" : "") }, h("label", { for: id }, text, sub ? h("small", { text: sub }) : null), h("div", null, el));
  }
  const check = (text, el, cls = "")=> h("label", { class: "m-check " + cls }, el, h("span", { text }));
  const accSelect = (accounts, cur, none)=> h("select", null, accounts.map((a)=> h("option", { value: a.id, text: a.name, selected: a.id === cur ? "" : null })).concat(none ? h("option", { value: "", text: none, selected: cur ? null : "" }) : []));
  // 讀一格數字：空白時用 empty；不對就標紅、回傳 undefined
  function read(el, { empty, min, above } = {}){
    const raw = el.value.trim(), v = raw === "" ? empty : C.evalAmount(raw);
    if(v === undefined || (v === null && raw !== "") || (v != null && ((min != null && v < min) || (above != null && v <= above)))){ el.setAttribute("aria-invalid", "true"); return undefined; }
    return v;
  }
  function needText(el){ const v = el.value.trim(); if(!v){ el.setAttribute("aria-invalid", "true"); return undefined; } return v; }
  // 整張表單：save 回傳 commit(...) 的結果；欄位不對就回傳 "bad"
  function makeForm(title, kids, go, save, remove, hint){
    const err = h("p", { class: "m-err", role: "alert" }), submit = h("button", { type: "submit", class: "btn m-go", text: go });
    const form = h("form", { class: "m-form", novalidate: "" }, kids, hint ? note(hint) : null, err, submit, remove ? delBtn(remove, err) : null);
    form.addEventListener("submit", async (e)=>{
      e.preventDefault();
      if(submit.disabled) return;
      err.textContent = ""; submit.disabled = true;
      try{
        const r = await save(err);
        if(r === "bad"){ if(!err.textContent) err.textContent = "紅框的格子要填對才能存。"; const b = form.querySelector('[aria-invalid="true"]'); if(b) b.focus(); }
      }catch(x){ err.textContent = "沒有存進去，檢查網路後再按一次。"; }
      submit.disabled = false;
    });
    openForm(title, form);
    return { form, submit, err };
  }
  function delBtn({ text, job, done, sure }, err){
    let timer = 0;
    const b = on(h("button", { type: "button", class: "m-del", text }), async ()=>{
      if(!b.classList.contains("is-sure")){ b.classList.add("is-sure"); b.textContent = sure || "再按一次就刪除"; timer = setTimeout(()=>{ b.classList.remove("is-sure"); b.textContent = text; }, 4000); return; }
      clearTimeout(timer); b.disabled = true;
      await commit(job(), done, err).catch(()=> false);
      b.disabled = false; b.classList.remove("is-sure"); b.textContent = text;
    });
    return b;
  }

  /* ---------- 記一筆 ---------- */
  const coinAcct = ()=> cashAccts().find((a)=> /現金/.test(a.name) && a.currency === "TWD");
  // 平常用的銀行：發薪的帳戶；沒設的話就是錢最多的那個
  const mainBank = ()=>{ const a = acct(M.book.pay_to) || cashAccts().filter((x)=> x.currency === "TWD" && x !== coinAcct()).sort((x, y)=> y.amount - x.amount)[0] || cashAccts()[0]; return a ? a.id : null; };
  const lastFrom = ()=>{ const m = M.book.moves.slice().sort((a, b)=> a.created_at < b.created_at ? 1 : -1).find((x)=> x.kind === "spend" && x.from_id && !x.plan); return m ? m.from_id : null; };
  const words = (text, flat)=> C.parseWords(text, { flat, accounts: M.book.accounts, symbols: [...new Set(M.book.trades.map((t)=> t.symbol))], today: today(), bank: mainBank(), payTo: M.book.pay_to, spendFrom: lastFrom() });

  // x：要改的那一筆（有 id），或先填好的內容；都沒有就從「一句話」開始
  function quickForm(x){
    const b = M.book, old = x && x.id ? x : null, fresh = !x, first = coinAcct() || cashAccts()[0];
    if(!b.accounts.length){ accountForm(null, "cash"); return; }
    const s = Object.assign({ kind: "spend", amount: null, day: today(), name: "", plan: false, from_id: lastFrom() || (first ? first.id : null), to_id: mainBank() }, x || {});
    let other = null, flat = false;   // other：這句話其實是買股票、股息、分期、借錢或對餘額，換到那張表單。flat：說了不是對餘額
    const ask = fresh ? input({ class: "m-in m-ask", placeholder: "午餐 120 現金", "aria-label": "打一句話", enterkeyhint: "go", maxlength: "80" }) : null;
    const kinds = h("div"), amount = numIn(s.amount == null ? "" : s.amount, { class: "m-in is-num is-amount", placeholder: "0", "aria-label": "金額" }), got = numIn(s.to_amount || ""), name = textIn({ value: s.name || "", maxlength: "60", placeholder: "可以不填" }), date = dateIn(s.day);
    const from = accSelect(b.accounts, s.from_id, "不動到帳戶"), to = accSelect(b.accounts, s.to_id, "不動到帳戶"), plan = h("input", { type: "checkbox", checked: s.plan ? "" : null }), unit = h("span", { class: "m-unit" }), after = note("", "m-foot"), guess = h("div"), body = h("div", { class: "m-form" });
    const fFrom = field("從哪裡", from), fTo = field("到哪裡", to), fGot = field("換到多少", got, " "), fPlan = check("計畫裡的大筆，不算生活費", plan, "m-foot");
    const A = (el)=> acct(el.value), curOf = ()=> s.kind === "income" ? A(to) : A(from) || A(to);
    const draw = ()=>{
      putSame(kinds, seg("記什麼", [["spend", "花費"], ["income", "收入"], ["move", "轉帳"]], s.kind, (v)=>{ s.kind = v; draw(); }));
      const a = s.kind === "income" ? null : A(from), z = s.kind === "spend" ? null : A(to), v = C.evalAmount(amount.value), two = a && z && a.currency !== z.currency, g = two ? C.evalAmount(got.value) : null;
      fFrom.hidden = s.kind === "income"; fTo.hidden = s.kind === "spend"; fGot.hidden = !two; fPlan.hidden = s.kind !== "spend";
      fTo.querySelector("label").textContent = s.kind === "income" ? "進哪個帳戶" : "到哪裡";
      unit.textContent = CUR[(curOf() || { currency: "TWD" }).currency]; if(two) fGot.querySelector("small").textContent = UNIT[z.currency];
      const was = (p)=> old ? (old.from_id === p.id ? Number(old.amount) : 0) - (old.to_id === p.id ? Number(old.to_amount || old.amount) : 0) : 0;
      const line = (p, d)=> p.kind === "card" ? p.name + "還沒繳 " + money(C.cardUsed(b, p)) + " → " + money(C.cardUsed(b, p, Number(p.amount) + was(p) + d)) : p.name + " " + money(Number(p.amount)) + " → " + money(Number(p.amount) + was(p) + d);
      after.textContent = v > 0 ? [a ? line(a, -v) : "", z ? line(z, two ? g || 0 : v) : ""].filter(Boolean).join("，") : ""; after.hidden = !after.textContent;
    };
    // 這句話是別的東西：先說看懂了什麼，再換到那張表單
    const drawGuess = ()=>{
      body.hidden = !!other; guess.hidden = !other; ui.submit.textContent = other ? "下一步" : old ? "存好" : "記下來";
      if(!other) return;
      const o = other;
      if(o.kind === "balance"){
        guess.replaceChildren(card(h("p", { class: "m-say is-first", text: "這看起來是現在的餘額" }), list(o.list.map((x)=>{ const a = acct(x.id), v = shownOf(a); return row({ text: a.name, sub: a.kind === "card" ? byUsed(a) ? "還沒繳的金額" : "剩餘額度" : "原本 " + money(v) }, { value: money(x.amount), sub: Math.abs(x.amount - v) < .005 ? "沒變" : signed(cents(x.amount - v)) }, null, "is-tight"); })),
          o.list.length === 1 ? btn("m-link is-wide", "不是，是花了 " + money(o.list[0].amount), ()=>{ flat = true; fill(words(ask.value, true)); ask.focus({ preventScroll: true }); }) : null));
        return;
      }
      const t = { trade: ()=> (o.side === "sell" ? "賣出 " : "買進 ") + o.symbol + (o.shares ? "，" + shares(o.shares) + " 股" : "") + (o.price ? "，每股 " + group(o.price) : ""), dividend: ()=> o.symbol + " 股息" + (o.amount ? " " + fmt(o.amount, 2).replace(/\.00$/, "") : ""), inst: ()=> (o.name || "分期") + "，分 " + o.periods + " 期" + (o.amount ? "，共 " + fmt(o.amount) : ""), item: ()=> (o.as === "lent" ? (o.name || "別人") + "欠我" : "我欠" + (o.name || "別人")) + (o.amount ? " " + fmt(o.amount) : ""), fixed: ()=> "每月" + (o.dom ? " " + o.dom + " 號" : "") + "固定付" + (o.name || "一筆") + (o.amount ? " " + fmt(o.amount) : "") }[o.kind]();
      guess.replaceChildren(card(h("p", { class: "m-say is-first", text: "這看起來是" }), h("p", { class: "m-mid is-guess", text: t })));
    };
    const nextForm = ()=>{ const o = other; swapForm(()=> ({ balance: ()=> checkForm({ typed: new Map(o.list.map((x)=> [x.id, x.amount])) }), trade: ()=> tradeForm(null, o), dividend: ()=> dividendForm(null, o), inst: ()=> instForm(null, o), item: ()=> itemForm(null, o), fixed: ()=> fixedForm(null, o) })[o.kind]()); };
    const fill = (r)=>{
      other = ["trade", "dividend", "inst", "item", "fixed", "balance"].includes(r.kind) ? r : null;
      if(!other && r.kind){ s.kind = r.kind; amount.value = r.amount == null ? (r.card && acct(r.to_id) ? group(cents(Math.max(0, C.cardUsed(b, acct(r.to_id))))) : "") : group(r.amount); amount.removeAttribute("aria-invalid"); name.value = r.name || ""; date.value = r.day; if(r.from_id !== undefined) from.value = r.from_id || ""; if(r.to_id !== undefined) to.value = r.to_id || ""; plan.checked = !!r.plan; s.plan = !!r.plan; }
      s.name0 = r.name || ""; drawGuess(); draw();
    };
    body.append(kinds, card(h("div", { class: "m-amount" }, unit, amount), field("是什麼", name), fFrom, fTo, fGot, field("哪一天", date), fPlan, after));
    const top = fresh ? h("div", { class: "m-askbox" }, ask, tips()) : null;
    function tips(){
      const seen = new Map(); b.moves.filter((m)=> m.name && !m.plan && (m.kind === "spend" || m.kind === "income") && m.day >= C.addDays(today(), -120)).forEach((m)=>{ const k = m.kind + m.name, o = seen.get(k) || { n: 0 }; seen.set(k, { n: o.n + 1, m }); });
      const often = [...seen.values()].sort((p, q)=> q.n - p.n).slice(0, 6);
      if(often.length) return h("div", { class: "m-tips" }, note("常記的"), h("div", { class: "m-chips" }, often.map(({ m })=> on(h("button", { type: "button", class: "m-chip", text: m.name + " " + money(Number(m.amount)) }), ()=>{ ask.value = ""; fill(Object.assign({}, m, { day: today(), amount: Number(m.amount) })); }))));
      const sym = b.trades.length ? b.trades[b.trades.length - 1].symbol : "0050";
      return h("div", { class: "m-tips" }, note("像傳訊息一樣打就好，也可以用鍵盤上的麥克風說。例如："), h("div", { class: "m-chips" }, ["午餐 120", "現金剩 800", "昨天 加油 900 刷卡", "領 3000", "買 " + sym + " 10股 90", "電話費 599 每月 15 號"].map((t)=> on(h("button", { type: "button", class: "m-chip", text: t }), ()=>{ ask.value = t; fill(words(t)); }))));
    }
    const more = fresh ? card(head("還可以記"), list([["check", "對餘額", ()=> checkForm({ focus: true })], ["chart", "買賣股票", ()=> tradeForm()], b.trades.length ? ["coins", "股息", ()=> dividendForm()] : null, ["calendar", "每月固定支出", ()=> fixedForm()], ["card", "分期付款", ()=> instForm()], ["swap", "欠款或待付", ()=> itemForm()], ["trend", "計畫的變化", ()=> changeForm()]].filter(Boolean).map(([icon, text, go_])=> on(h("button", { type: "button", class: "m-row is-menu" }, ico(icon), h("span", { class: "m-t", text })), ()=> swapForm(go_))))) : null;
    const ui = makeForm(old ? "修改這一筆" : "記一筆", [top, guess, body], old ? "存好" : "記下來", async (err)=>{
      if(other){ nextForm(); return; }
      const a = s.kind === "income" ? null : A(from), z = s.kind === "spend" ? null : A(to), v = read(amount, { above: 0 }), two = a && z && a.currency !== z.currency, g = two ? read(got, { above: 0 }) : null;
      if(v === undefined || g === undefined || !date.value) return "bad";
      if(s.kind === "move" && (!a || !z || a === z)){ err.textContent = a && a === z ? "兩邊是同一個帳戶。" : "轉帳要選從哪個帳戶、到哪個帳戶。"; return "bad"; }
      const r = C.rate(b.prices, (a || z || { currency: "TWD" }).currency) || 0, n = name.value.trim();
      const p = { id: old ? old.id : null, day: date.value, kind: s.kind, amount: v, to_amount: g, twd: cents(v * r), from_id: a ? a.id : null, to_id: z ? z.id : null, name: n, plan: s.kind === "spend" ? plan.checked : s.kind === "income" && s.plan && n === s.name0 };
      return commit(sb.rpc("money_move_save", { p }), ()=>{ const k = a || z, q = k && acct(k.id); return (old ? "改好了" : (n || { spend: "花費", income: "收入", move: "轉帳" }[s.kind]) + "記好了") + (q ? "，" + q.name + (q.kind === "card" ? "還沒繳 " + money(C.cardUsed(M.book, q)) : "剩 " + money(Number(q.amount))) : ""); }, err);
    }, old ? { text: "刪除這一筆", job: ()=> sb.rpc("money_move_save", { p: { id: old.id, del: true } }), done: "刪除了，餘額也改回來了" } : null);
    if(more) ui.form.append(more);
    // 薪水和計畫裡的收入記過以後，月曆上就不再出現。名字改掉就不算
    s.name0 = s.name;
    [amount, got].forEach((el)=>{ el.addEventListener("input", draw); el.addEventListener("blur", draw); }); [from, to].forEach((el)=> el.addEventListener("change", draw));
    if(ask) ask.addEventListener("input", ()=>{ if(!ask.value.trim()) flat = false; const r = words(ask.value, flat); fill(r.kind ? r : { kind: "spend", amount: null, day: today(), name: "" }); });
    drawGuess(); draw();
    if(ask) ask.focus({ preventScroll: true });
  }

  /* ---------- 對餘額：只改有變的，差額就是這段時間沒記到的花費 ---------- */
  // pre：{ typed 一句話裡講到的帳戶 → 數字, at 先列哪個帳戶, focus 打開就直接填第一格 }
  function checkForm(pre = {}){
    const b = M.book, d = today(), last = C.lastCheck(b), month = C.closing(b, d), inputs = new Map(), asks = C.asks(b, d), ticks = new Map(), days = last ? Math.max(1, C.daysBetween(last.day, d)) : 0, typed = pre.typed || new Map(), hoped = here().est ? C.totals(here()).cash : null;
    if(!b.accounts.length){ accountForm(null, "cash"); return; }
    const amounts = ()=>{ const o = {}; inputs.forEach(({ el }, a)=>{ const v = C.evalAmount(el.value); if(v != null) o[a.id] = backOf(a, v); }); return o; };
    const total = h("b"), sum = h("p", { class: "m-say is-first" }), kindBox = h("div"), tail = note("", "m-foot"), live = note("");
    let as = null;
    const extra = ()=> asks.filter((x)=> ticks.get(x).checked).map((x)=> ({ kind: x.kind, twd: x.amount, amount: x.amount, day: x.day, name: x.name }));
    const state = ()=>{ const o = amounts(), t = C.totals(b, o), gap = C.gap(b, t.net, extra()); return { net: t.net, cash: t.cash, gap: gap == null ? 0 : gap }; };
    const draw = ()=>{
      const o = amounts(), { net, cash, gap } = state(), none = Math.abs(gap) < .5;
      total.textContent = "NT$" + fmt(net); live.textContent = "一共 " + fmt(cash);
      inputs.forEach(({ sub }, a)=>{
        const v = o[a.id] == null ? Number(a.amount) : o[a.id], diff = v - Number(a.amount), same = Math.abs(diff) < .005;
        sub.replaceChildren(a.kind === "card" ? (byUsed(a) ? "還沒繳的金額" : "剩餘額度（還沒繳 " + fmt(C.cardUsed(b, a, v)) + "）") : a.currency === "TWD" ? "" : UNIT[a.currency], same ? "" : h("b", { class: diff > 0 ? "m-up" : "m-down", text: (a.kind === "card" || a.currency !== "TWD" ? "，" : "") + (diff > 0 ? "+" : "") + fmt(diff) }));
      });
      const opts = gap < 0 ? [["spend", "花掉的"], ["skip", "不算花費"]] : [["income", "收入"], ["spend", "花費記多了"], ["skip", "不算"]];
      if(!opts.some((x)=> x[0] === as)) as = opts[0][0];
      const off = hoped == null || M.hide ? "" : Math.abs(cash - hoped) < 1 ? "跟估的一樣。" : "原本估帳戶裡有 " + fmt(hoped) + "，" + (cash > hoped ? "多" : "少") + "了 " + fmt(Math.abs(cash - hoped)) + "。";
      if(!last) sum.textContent = "這是第一次對餘額，下次就會算出這段時間花了多少。";
      else if(none) sum.textContent = "跟記下來的一樣，沒有漏掉的。";
      else sum.replaceChildren(off, off ? h("br") : "", "從 " + ymd(last.day) + " 到現在，", h("b", { text: gap < 0 ? "有 " + fmt(-gap) + " 沒記到" : "多出 " + fmt(gap) }), gap < 0 && as === "spend" && days > 1 ? "，一天大約花 " + fmt(-gap / days) + "。" : "。", h("br"), "這是");
      putSame(kindBox, !last || none ? null : seg("差額是什麼", opts, as, (v)=>{ as = v; draw(); }));
      tail.textContent = month ? "會一起記成 " + mName(month) + "的結存。" : ""; tail.hidden = !month;
    };
    const one = (a)=>{ const el = numIn(typed.has(a.id) ? typed.get(a.id) : shownOf(a)), w = field(a.name, el, " "); inputs.set(a, { el, sub: w.querySelector("small") }); el.addEventListener("input", draw); el.addEventListener("blur", draw); return w; };
    // 常變動的先列。0 元的、連續兩次對都沒變而且最近也沒記過的，收在下面，當作沒變
    const since = C.addDays(d, -45), moved = new Set(b.moves.filter((x)=> x.day >= since).flatMap((x)=> [x.from_id, x.to_id])), first = (a)=> a.id === pre.at || typed.has(a.id);
    const often = (a)=> first(a) || (moved.has(a.id) || (Number(a.same) || 0) < 2) && (a.kind === "card" || !!Number(a.amount)), all = cashAccts().concat(cardAccts()), top = all.filter(often).sort((x, y)=> first(y) - first(x)), rest = all.filter((a)=> !top.includes(a));
    if(!top.length) top.push(...rest.splice(0));
    const kids = [card(head("現在各有多少", live), top.map(one), rest.length ? h("details", { class: "m-all m-foot" }, h("summary", null, "其他 " + rest.length + " 個，當作沒變", ico("chevron")), h("div", null, rest.map(one))) : null)];
    if(asks.length) kids.push(card(head("這段時間有沒有", "有的打勾"), asks.map((x)=>{ const c = h("input", { type: "checkbox", checked: x.on ? "" : null }); ticks.set(x, c); c.addEventListener("change", draw); return check((x.month !== nowYm() || x.name !== "薪水" ? mName(x.month) + "的" : "") + x.name + "　" + signed(x.kind === "spend" ? -x.amount : x.amount), c); })));
    kids.push(card(h("p", { class: "m-live" }, h("span", null, "存款扣掉卡費", h("small", { text: "還沒結清的也算在裡面" })), total), h("div", { class: "m-foot" }, sum, kindBox), tail));
    makeForm("對餘額", kids, "存好", async (err)=>{
      let bad = false; const out = [];
      inputs.forEach(({ el }, a)=>{ const v = read(el); if(v === undefined) bad = true; else out.push({ id: a.id, amount: backOf(a, v) }); });
      if(bad){ const x = document.querySelector('[aria-invalid="true"]'), dd = x && x.closest("details"); if(dd) dd.open = true; return "bad"; }
      const { net, gap } = state(), moves = extra(), row_ = month && C.forecast(b.months, b.installments, b.fixed).find((x)=> x.month === month);
      // 月初補記上個月：這個月已經進出的先扣回去
      const inMonth = month && month !== nowYm() ? b.moves.concat(moves).filter((x)=> x.day > month + "-31").reduce((a, x)=> a + (x.kind === "income" ? 1 : x.kind === "spend" ? -1 : 0) * Number(x.twd), 0) : 0;
      const ok = await commit(sb.rpc("money_check", { p: { day: d, accounts: out, moves: moves.map(({ day, kind, amount, name })=> ({ day, kind, amount, name })), month: month ? month + "-01" : null, actual: month ? cents(net - inMonth) : null, planned: row_ ? row_.est : null, net: cents(net), gap, as_kind: as || "spend" } }),
        ()=>{ const S = scored(), s = S && S.last; return "對好了" + (s ? "。" + agoText(s.ahead) + "估 " + money(Number(s.said)) + "，實際 " + money(Number(s.real)) : last && gap < -.5 && as === "spend" ? "，這 " + days + " 天沒記到的花費是 " + money(-gap) : ""); }, err);
      if(ok) keepGuess(true);
      return ok;
    });
    draw();
    if(pre.focus && inputs.size) [...inputs.values()][0].el.focus({ preventScroll: true });
  }
  // 只改一個帳戶：差多少就記成一筆，其他帳戶不動，也不算對過餘額
  function oneForm(id){
    const b = M.book, a = acct(id), isCard = a.kind === "card", coin = coinAcct() && coinAcct().id === id, el = numIn(shownOf(a)), kindBox = h("div"), text = h("p", { class: "m-say is-first" }), same = cashAccts().filter((x)=> x.id !== id && x.currency === a.currency), bank = mainBank();
    const to = accSelect(same, same.some((x)=> x.id === bank) ? bank : coinAcct() && !coin ? coinAcct().id : null), fTo = field("從哪裡", to), more = card(text, kindBox, fTo);
    let as = null, chose = null;   // chose：自己按過的，沒按過就照差額的方向猜
    const diff = ()=>{ const v = C.evalAmount(el.value); return v == null ? 0 : cents(backOf(a, v) - Number(a.amount)); };
    const draw = ()=>{
      const n = diff(), fix = ["open", "改數字"], swap = same.length ? [["move", isCard ? "繳了卡費" : n < 0 ? "轉走了" : "轉進來的"]] : [];
      const opts = isCard ? n < 0 ? [["spend", "刷卡花的"], fix] : [...swap, fix] : n < 0 ? [["spend", "花掉的"], ...swap, fix] : [["income", "收入"], ...swap, fix];
      as = opts.some((x)=> x[0] === chose) ? chose : coin && n > 0 && swap.length ? "move" : opts[0][0];
      more.hidden = Math.abs(n) < .005; fTo.hidden = as !== "move"; fTo.querySelector("label").textContent = n < 0 ? "轉到哪裡" : isCard ? "從哪裡繳" : "從哪裡來";
      text.textContent = isCard ? (n < 0 ? "多刷了 " : "少了 ") + fmt(Math.abs(n)) + "，這是" : (n < 0 ? "少了 " : "多了 ") + fmt(Math.abs(n)) + "，這是";
      putSame(kindBox, seg("差額是什麼", opts, as, (v)=>{ chose = v; draw(); }));
    };
    const ui = makeForm(a.name, [card(field(isCard ? byUsed(a) ? "還沒繳多少" : "剩餘額度" : "現在有多少", el, a.currency === "TWD" ? "" : UNIT[a.currency])), more], "存好", async (err)=>{
      if(read(el) === undefined) return "bad";
      const n = diff(), r = C.rate(b.prices, a.currency) || 0, v = Math.abs(n), out = n < 0;
      if(v < .005){ closeForm(); say("沒有變"); return true; }
      const p = { id: null, day: today(), kind: as, amount: v, to_amount: null, twd: cents((as === "open" ? n : v) * r), from_id: out ? id : as === "move" ? to.value : null, to_id: out ? (as === "move" ? to.value : null) : id, name: as === "open" ? "改數字" : as !== "move" ? "" : isCard ? "繳卡費" : coin && !out ? "領錢" : "", plan: false };
      return commit(sb.rpc("money_move_save", { p }), a.name + "改好了", err);
    });
    ui.form.append(card(list([["check", "其他帳戶也一起對", ()=> checkForm({ at: id })], ["list", "紀錄和設定", ()=> accountPage(id)]].map(([icon, text_, go]) => on(h("button", { type: "button", class: "m-row is-menu" }, ico(icon), h("span", { text: text_ })), ()=> swapForm(go))))));
    el.addEventListener("input", draw); el.addEventListener("blur", draw);
    draw(); el.focus({ preventScroll: true });
  }

  function monthPick(value, min, max, change){
    const box = h("div", { class: "m-mp" }); let m = value, y = Number(value.slice(0, 4));
    const draw = ()=>{
      const step = (cls, label, to, ok)=>{ const x = on(h("button", { type: "button", class: "m-step " + cls, "aria-label": label }, ico("chevron")), ()=>{ y = to; draw(); }); x.disabled = !ok; return x; };
      box.replaceChildren(h("div", { class: "m-steps" }, step("is-prev", "前一年", y - 1, y > Number(min.slice(0, 4))), h("b", { text: y + " 年" }), step("is-next", "後一年", y + 1, y < Number(max.slice(0, 4)))),
        h("div", { class: "m-mp-g", role: "group", "aria-label": "月份" }, Array.from({ length: 12 }, (_, i)=>{ const v = y + "-" + pad(i + 1), b = on(h("button", { type: "button", "aria-pressed": String(v === m), text: i + 1 + " 月" }), ()=>{ m = v; draw(); change(m); }); b.disabled = v < min || v > max; return b; })));
    };
    draw();
    return { el: box, get: ()=> m };
  }
  // 選幾號：平常收成一列，按了才打開
  function dayRow(text, value, none, change){
    const box = h("div", { class: "m-dayset" }); let d = value || null, open = false, name = text;
    const draw = ()=> box.replaceChildren(on(h("button", { type: "button", class: "m-dayrow" + (d ? "" : " is-empty"), "aria-expanded": String(open) }, h("span", { text: name }), h("span", { text: d ? d + " 號" + (d > 28 ? "，小月是月底" : "") : none })), ()=>{ open = !open; draw(); box.firstChild.focus({ preventScroll: true }); }), open ? dayPick(d, (n)=>{ d = n; open = !n; draw(); change(); }) : "");
    draw();
    return { el: box, get: ()=> d, name(t){ if(t !== name){ name = t; draw(); } } };
  }
  // 大概什麼時候：月初、月中、月底，或確定的一天；再按一次就拿掉
  function whenPick(title, v0, none, change){
    const box = h("div", { class: "m-dayset m-when3" }); let day = v0.part ? null : v0.day || null, part = v0.part || null, open = false, name = title, empty = none;
    const draw = (focus)=>{
      box.replaceChildren(h("p", { class: "m-f-t" }, name, part || day ? null : h("small", { text: empty })), seg(name, [[1, PART[1]], [2, PART[2]], [3, PART[3]], ["day", day ? day + " 號" : "選一天"]], part || (day || open ? "day" : 0), (v)=>{
        if(v === "day"){ open = !open; part = null; } else { part = part === v ? null : v; day = null; open = false; }
        draw(v); change();
      }, true), open ? dayPick(day, (n)=>{ day = n; open = !n; draw("day"); change(); }) : "");
      if(focus) box.querySelectorAll(".m-seg button")[focus === "day" ? 3 : focus - 1].focus({ preventScroll: true });
    };
    draw();
    return { el: box, get: ()=> ({ day, part }), dom: ()=> part ? [1, 11, 21][part - 1] : day, name(t, e){ if(t !== name || e !== empty){ name = t; empty = e; draw(); } } };
  }
  // l：從計畫點進來的那一條（C.changes 的 line）；pre：先填好的 { what, amount, month, day, save }
  function changeForm(l, pre){
    const b = M.book, months = b.months, now = nowYm(), end = months.map((x)=> C.ym(x.month)).sort().pop();
    const p0 = pre || {}; let what = !l ? p0.what || "salary" : l.type === "set" ? l.key : l.amount < 0 ? "out" : "in", all = false, every = !!(l && l.type === "event" && l.months.length > 1);
    const amount = numIn(l ? Math.abs(l.type === "set" ? l.to : l.amount) : p0.amount || "", { class: "m-in is-num is-amount", placeholder: "0", "aria-label": "金額" }), name = textIn({ value: l && l.type === "event" ? l.name : "", maxlength: "40", placeholder: "保險、學費、年終…" }), kinds = h("div"), box = h("div"), hint = note("", "m-foot");
    const isSet = ()=> ["salary", "living", "invest"].includes(what), pick = monthPick(l ? l.month : p0.month || now, now, end, ()=> draw()), rowAt = (m)=> months.find((x)=> C.ym(x.month) === m);
    const fName = field("名稱", name), dayR = whenPick("什麼時候付", l && l.type === "event" ? l : p0, "沒選就先當月初", ()=> draw()), keep = h("input", { type: "checkbox", checked: p0.save || (l && l.save) ? "" : null }), fKeep = check("每個月先留一點", keep), since = (l && l.save) || today(), title = h("p", { class: "m-f-t m-foot" });
    keep.addEventListener("change", ()=> draw());
    const later = (m)=> months.filter((x)=> C.ym(x.month) > m).sort((x, y)=> x.month < y.month ? -1 : 1).reduce((a, x)=> Number(x[what]) === a.v ? a : { v: Number(x[what]), n: a.n + 1 }, { v: Number(rowAt(m)[what]), n: 0 }).n;
    const draw = ()=>{
      kinds.replaceChildren(l ? "" : chipsOf([["salary", "薪水"], ["living", "生活費"], ["invest", "投資"], ["out", "花一筆"], ["in", "收一筆"]], what, (v)=>{ what = v; draw(); }));
      const m = pick.get(), v = C.evalAmount(amount.value); fName.hidden = dayR.el.hidden = isSet(); fKeep.hidden = what !== "out"; dayR.name(what === "in" ? "什麼時候進來" : "什麼時候付", what === "in" ? "沒選就算在月底" : "沒選就先當月初"); title.textContent = isSet() ? "哪個月開始" : "哪個月";
      if(isSet()){
        const part = C.setFrom(months, what, m, -1).map((x)=> C.ym(x.month)), stop = part[part.length - 1], after = stop < end ? rowAt(C.addMonth(stop, 1)) : null, was = Number(rowAt(m)[what]);
        putSame(box, after ? h("div", { class: "m-foot" }, seg("改到什麼時候", [[false, stop === m ? "只有這個月" : "到 " + mName(stop, true)], [true, "之後全部"]], all, (x)=>{ all = x; draw(); })) : null); if(!after) all = false;
        hint.textContent = "原本是每月 " + money(was) + (v != null && v !== was ? "，改成 " + money(v) : "") + "。" + (!after ? "" : all ? "之後原本的 " + later(m) + " 次變化會拿掉，都變成這個數字。" : mName(C.addMonth(stop, 1), true) + "起本來就會變成 " + money(Number(after[what])) + "，那邊不動。");
      }else{
        const list_ = every ? C.yearly(months, m) : [m];
        putSame(box, h("div", { class: "m-foot" }, seg("多久一次", [[false, "只有一次"], [true, "每年這個月"]], every, (x)=>{ every = x; draw(); })));
        hint.textContent = list_.length > 1 ? "每年 " + Number(m.slice(5)) + " 月，從 " + m.slice(0, 4) + " 到 " + endOf(list_).slice(0, 4) + "，共 " + list_.length + " 次。" : mName(m, true) + "一次。";
        const days = C.daysBetween(since, C.dayOf(m, dayR.dom() || 1));
        if(what === "out" && keep.checked && v > 0) hint.textContent += days > 0 ? "從" + (since === today() ? "今天" : " " + ymd(since) + " ") + "起每個月留 " + money(v / Math.max(1, days / 30.44)) + "，試算「買東西」會先扣掉。" : "這個月就要付，來不及先留。";
      }
    };
    const remove = !l ? null : l.type === "set" ? (l.from == null ? null : { text: "拿掉這個變化，維持 " + money(l.from), job: ()=> saveMonths(C.setFrom(months, l.key, l.month, l.from)), done: "拿掉了" }) : { text: l.months.length > 1 ? "每一年的都刪除" : "刪除", job: ()=> saveMonths(C.setEvent(months, l, null)), done: "刪除了" };
    makeForm(l ? (l.type === "set" ? "改" + WORD[l.key] : l.name) : "計畫的變化", [kinds, card(h("div", { class: "m-amount" }, h("span", { class: "m-unit", text: "NT$" }), amount), fName, title, pick.el, box, dayR.el, fKeep, hint)], "存好", async (err)=>{
      const v = read(amount, isSet() ? { min: 0 } : { above: 0 }), m = pick.get();
      if(v === undefined) return "bad";
      let rows;
      if(isSet()){
        // 變化的月份往後移：中間空出來的月份維持原本的數字；往前移就是提早開始
        let cur = months; rows = new Map(); const put = (list_)=>{ list_.forEach((r)=> rows.set(r.month, r)); cur = months.map((x)=> rows.get(x.month) || x); };
        if(l && l.from != null && m > l.month) put(C.setFrom(cur, what, l.month, l.from).filter((r)=> C.ym(r.month) < m));
        if(l && m < l.month) put(C.setFrom(cur, what, m, v, true).filter((r)=> C.ym(r.month) < l.month).concat(C.setFrom(cur, what, l.month, v, all))); else put(C.setFrom(cur, what, m, v, all));
        rows = [...rows.values()];
      }else rows = C.setEvent(months, l || null, { name: name.value.trim() || (what === "out" ? "大筆花費" : "大筆收入"), amount: what === "out" ? -v : v, months: every ? C.yearly(months, m) : [m], ...dayR.get(), save: what === "out" && keep.checked ? since : null });
      if(!rows.length){ closeForm(); return true; }
      return commit(saveMonths(rows), "計畫改好了", err);
    }, remove);
    amount.addEventListener("input", draw); amount.addEventListener("blur", draw); draw();
  }
  // 還沒有計畫：從這個月開始，先排三年
  function planStart(){
    const f = { salary: numIn(""), living: numIn(""), invest: numIn("") };
    makeForm("開始計畫", [card(field("每月薪水", f.salary), field("每月生活費", f.living), field("每月投資", f.invest, "沒有就空著")), note("先照這樣排三年，之後有變化再加上去就好。")], "存好", async (err)=>{
      const v = {}; let bad = false;
      Object.entries(f).forEach(([k, el])=>{ const n = read(el, { empty: 0, min: 0 }); if(n === undefined) bad = true; v[k] = n; });
      if(bad) return "bad";
      const m0 = { month: nowYm() + "-01", items: [], planned: null, actual: null, inst: null, ...v };
      return commit(saveMonths([m0].concat(C.extend([m0], 36))), "計畫排好了", err);
    });
  }
  // 只改某一個月（從「每個月的數字」進來）
  function monthForm(p){
    const b = M.book, v_ = p.row, m = b.months.find((x)=> C.ym(x.month) === C.ym(v_.month)) || v_, month = C.ym(m.month), past = month <= nowYm(), f = C.forecast(b.months, b.installments, b.fixed).find((x)=> x.month === month), due = cents(C.instsAt(b.installments, month).reduce((a, e)=> a + e.pay, 0)), over = C.lead(b, m, month).over;
    const base = { salary: numIn(m.salary || 0), living: numIn(m.living || 0), invest: numIn(m.invest || 0) }, actual = numIn(m.actual == null ? "" : m.actual, { placeholder: "還沒記" }), step = (text, v, cls)=> v ? row({ text }, { value: signed(v) }, null, "is-tight " + (cls || "")) : null;
    const how = p.start == null ? null : card(head("怎麼算的"), list([row({ text: p.parts ? "現在" : mName(C.addMonth(month, -1)) + "底" }, { value: money(p.start) }, null, "is-tight"), ...(p.parts ? p.parts.map((x)=> step(x.n, x.a)) : [step("薪水", Number(m.salary)), step("生活費", -(Number(v_.living) - Number(v_.big || 0))), step("大筆花費，照過去估", -Number(v_.big || 0)), step("投資", -Number(m.invest)), ...(m.items || []).map((e)=> step(e.n, Number(e.a))), ...(p.more || []).map((e)=> step(e.n, e.a)), ...(p.insts || []).map((e)=> step(e.name + "分期（" + e.no + "／" + e.of + "）", -e.pay))]), row({ text: mName(month) + "底的存款" }, { value: money(p.net) }, null, "is-tight is-sum")]));
    makeForm(mName(month, true), [how, card(head("只改這個月"), field("薪水", base.salary), field("生活費", base.living), field("投資", base.invest), past ? field("實際結存", actual, "沒有就空著") : null)], "存好", async (err)=>{
      const v = {}; let bad = false;
      Object.entries(base).forEach(([k, el])=>{ const n = read(el, { empty: 0, min: 0 }); if(n === undefined) bad = true; v[k] = n; });
      const a = past ? read(actual, { empty: null }) : m.actual == null ? null : Number(m.actual);
      if(bad || a === undefined) return "bad";
      const next = Object.assign({ month: m.month, items: m.items || [], planned: m.planned == null ? null : Number(m.planned), inst: m.inst == null ? null : Number(m.inst), actual: a }, v);
      // 有實際以後，原本的預估就固定下來；之後改了哪一項就只加減那一項
      if(next.planned != null) next.planned = cents(next.planned + C.flow(next) - C.flow(m));
      else if(a != null){ next.planned = cents((f && f.prev != null ? f.prev : 0) + C.flow(next) - due - over); next.inst = due || null; }
      return commit(saveMonths(next), mName(month) + "改好了", err);
    }, null, (m.items || []).length ? "大筆的花費和收入，到「計畫」裡點那一條修改。" : null);
  }

  /* ---------- 股票、股息、分期、欠款 ---------- */
  // 帳戶要扣或要進多少：照那個帳戶的幣別
  const inCur = (a, twd, usd)=>{ const r = C.rate(M.book.prices, a.currency); return a.currency === "TWD" ? twd : a.currency === "USD" && usd != null ? cents(usd) : r ? cents(twd / r) : 0; };
  const linkOf = (id)=> M.book.moves.find((m)=> m.ref === id) || null, lastLink = ()=>{ const m = M.book.moves.filter((x)=> x.kind === "stock").pop(); return m ? m.from_id || m.to_id : null; };

  // t：要改的那一筆；pre：先填好的 { symbol, side, shares, price, total, day, from 哪個帳戶, skip 這是哪一次定期定額 }
  function tradeForm(t, pre){
    const b = M.book, usd = C.rate(b.prices, "USD"), p0 = pre || {}, link = t ? linkOf(t.id) : null, held = C.holdings(b.trades, b.prices).map((x)=> x.symbol);
    let side = t ? t.side : p0.side || "buy", touched = !!t || !!p0.total;
    const date = dateIn(t ? t.traded_on : p0.day || today()), code = textIn({ value: t ? t.symbol : p0.symbol || held[0] || "", maxlength: "12", autocapitalize: "characters", spellcheck: "false" });
    const q = numIn(t ? t.shares : p0.shares || ""), p = numIn(t ? t.price : p0.price || ""), total = numIn(t ? t.total : p0.total || ""), acc = accSelect(cashAccts(), link ? link.from_id || link.to_id : t ? null : p0.from !== undefined ? p0.from : lastLink(), "先不動帳戶");
    const sym = ()=> code.value.normalize("NFKC").trim().toUpperCase(), sideBox = h("div"), chips = h("div", { class: "m-chips" }), totalF = field("總金額", total, " "), accF = field("從哪裡付", acc);
    const auto = ()=>{
      const us = C.marketOf(sym()) === "US" && sym();
      p.placeholder = us ? "美元" : "台幣"; accF.querySelector("label").textContent = side === "sell" ? "錢進哪裡" : "從哪裡付";
      totalF.querySelector("small").textContent = "台幣，" + (side === "sell" ? "扣掉手續費和稅" : "含手續費") + (us && usd ? "，1 美元算 " + fmt(usd, 2) : "");
      chips.querySelectorAll("button").forEach((c)=> c.setAttribute("aria-pressed", String(c.textContent === sym())));
      if(touched) return;
      const v = C.tradeTotal(us ? "US" : "TW", side, C.evalAmount(q.value), C.evalAmount(p.value), usd);
      total.value = v ? group(v) : "";
    };
    const drawSide = ()=> sideBox.replaceChildren(seg("買還是賣", [["buy", "買進"], ["sell", "賣出"]], side, (v)=>{ side = v; drawSide(); auto(); }));
    chips.append(...held.slice(0, 6).map((s)=> on(h("button", { type: "button", class: "m-chip", text: s }), ()=>{ code.value = s; code.removeAttribute("aria-invalid"); auto(); })));
    [code, q, p].forEach((el)=> el.addEventListener("input", auto));
    total.addEventListener("input", ()=>{ touched = total.value.trim() !== ""; });
    makeForm(t ? "修改這一筆" : "買賣股票", [sideBox, card(field("代號", code), held.length > 1 || (held.length && sym() !== held[0]) ? h("div", { class: "m-below" }, chips) : null, field("股數", q), field("每股價格", p), totalF, accF, field("日期", date))], "存好", async (err)=>{
      const s = sym(), okSym = /^[A-Z0-9.]{1,12}$/.test(s), vq = read(q, { above: 0 }), vp = read(p, { above: 0 }), vt = read(total, { min: 0 });
      if(!okSym) code.setAttribute("aria-invalid", "true");
      if(!okSym || vq === undefined || vp === undefined || vt === undefined || !date.value) return "bad";
      if(side === "sell"){
        const rest = C.holdings(b.trades.filter((x)=> x !== t), b.prices).find((x)=> x.symbol === s), have = rest ? rest.shares : 0;
        if(vq > have + 1e-9){ q.setAttribute("aria-invalid", "true"); err.textContent = have ? "手上只有 " + shares(have) + " 股。" : "手上沒有這支股票。"; return "bad"; }
      }
      const market = C.marketOf(s), a = acct(acc.value), pay = a ? { account: a.id, amount: inCur(a, vt, market === "US" ? vq * vp : null) } : null;
      return commit(sb.rpc("money_stock_save", { p: { what: "trade", id: t ? t.id : null, row: { traded_on: date.value, symbol: s, market, side, shares: vq, price: vp, total: vt }, pay } }), t ? "改好了" : (side === "buy" ? "買進" : "賣出") + "記好了", err);
    }, !t && p0.skip ? { text: "這次沒買", sure: "再按一次，這次就不再問", job: ()=> settings({ skips: (b.skips || []).filter((k)=> k.slice(-10) > C.addDays(today(), -60)).concat(p0.skip) }), done: "好，這次不再問了" } : t ? { text: "刪除這一筆", job: ()=> sb.rpc("money_stock_save", { p: { what: "trade", id: t.id, del: true } }), done: "刪除了" } : null);
    drawSide(); auto();
  }

  function dividendForm(d, pre){
    const b = M.book, held = C.holdings(b.trades, b.prices), usd = C.rate(b.prices, "USD"), p0 = pre || {}, link = d ? linkOf(d.id) : null;
    let sym = d ? d.symbol : held.some((x)=> x.symbol === p0.symbol) ? p0.symbol : held[0].symbol;
    const date = dateIn(d ? d.paid_on : p0.day || today()), amount = numIn(d ? d.amount : p0.amount || ""), hint = note("", "m-foot"), acc = accSelect(cashAccts(), link ? link.to_id : d ? null : lastLink(), "先不動帳戶"), box = h("div"), f = field("實際收到", amount, " ");
    const us = ()=> C.marketOf(sym) === "US";
    const draw = ()=>{
      box.replaceChildren(held.length > 1 ? chipsOf(held.map((x)=> [x.symbol, x.symbol]), sym, (v)=>{ sym = v; draw(); }) : "");
      f.querySelector("small").textContent = (us() ? "美元" : "台幣") + "，扣掉稅和手續費";
      const q = date.value ? C.sharesOn(b.trades, sym, date.value) : 0, v = C.evalAmount(amount.value);
      hint.textContent = !q ? "那天手上還沒有 " + sym + "，日期或代號再看一下。" : v > 0 ? "那天手上 " + shares(q) + " 股，等於每股 " + CUR[us() ? "USD" : "TWD"] + fmt(v / q, 2) + (us() && usd ? "，約 NT$" + fmt(v * usd) : "") + "。" : "那天手上 " + shares(q) + " 股。";
    };
    makeForm(d ? "修改這筆股息" : "股息", [box, card(f, field("錢進哪裡", acc), field("入帳日", date), hint)], "存好", async (err)=>{
      const v = read(amount, { above: 0 });
      if(v === undefined || !date.value || (us() && !usd)) return "bad";
      const total = !us() ? v : d && d.symbol === sym && Number(d.amount) === v ? Number(d.total) : cents(v * usd), a = acct(acc.value);
      return commit(sb.rpc("money_stock_save", { p: { what: "dividend", id: d ? d.id : null, row: { paid_on: date.value, symbol: sym, amount: v, total }, pay: a ? { account: a.id, amount: inCur(a, total, us() ? v : null) } : null } }), d ? "改好了" : "股息記好了", err);
    }, d ? { text: "刪除這筆股息", job: ()=> sb.rpc("money_stock_save", { p: { what: "dividend", id: d.id, del: true } }), done: "刪除了" } : null);
    amount.addEventListener("input", draw); date.addEventListener("change", draw); draw();
  }

  function instForm(i, pre){
    const b = M.book, cards = cardAccts(), p0 = pre || {}, now = nowYm(), name = textIn({ value: i ? i.name : p0.name || "", maxlength: "40", placeholder: "買了什麼" }), total = numIn(i ? i.total : p0.amount || ""), periods = numIn(i ? i.periods : p0.periods || "", { inputmode: "numeric" }), hint = note("", "m-foot");
    const acc = accSelect(cards, i ? i.account_id : cards.length && !p0.start ? cards[0].id : null, p0.start ? "還沒刷" : "不是刷卡"), startM = i ? C.ym(i.start_month) : p0.start || now, pick = monthPick(startM, C.addMonth(startM < now ? startM : now, -24), C.addMonth(startM > now ? startM : now, 24), ()=> draw());
    const dayR = dayRow("每個月幾號扣", i ? i.day : p0.day || null, "不指定，算在月底", ()=>{}), drawDay = ()=>{ dayR.el.hidden = !!(cards.length && acc.value); };
    const draft = ()=>{ const t = C.evalAmount(total.value), n = C.evalAmount(periods.value); return t > 0 && Number.isInteger(n) && n >= 2 && n <= 360 ? { total: t, periods: n, start_month: pick.get() + "-01" } : null; };
    const draw = ()=>{
      const x = draft();
      if(!x){ hint.textContent = "填好以後，這裡會算出每期多少、哪個月繳完。"; return; }
      const left = C.instLeft(x, b.now);
      hint.textContent = "每期 " + fmt(C.instPay(x), Number.isInteger(C.instPay(x)) ? 0 : 2) + "，" + mName(C.instEnd(x), true) + "繳完" + (left ? "。下個月起還要繳 " + fmt(left) + "。" : "，都繳完了。");
    };
    makeForm(i ? "修改分期" : "分期付款", [card(field("名稱", name), field("總金額", total, "含手續費"), field("分幾期", periods), cards.length ? field("刷哪張卡", acc) : null, dayR.el, h("p", { class: "m-f-t m-foot", text: "第一期在哪個月" }), pick.el, hint)], "存好", async (err)=>{
      const n = needText(name), t = read(total, { above: 0 }), k = read(periods, { above: 0 }), x = draft();
      if(t !== undefined && k !== undefined && !x){ periods.setAttribute("aria-invalid", "true"); err.textContent = "期數要填 2 到 360 的整數。"; return "bad"; }
      if(n === undefined || t === undefined || k === undefined) return "bad";
      const v = Object.assign(x, { name: n, account_id: cards.length && acc.value ? acc.value : null, day: cards.length && acc.value ? null : dayR.get() });
      return commit(i ? sb.from("money_installments").update(v).eq("id", i.id) : sb.from("money_installments").insert(v), i ? "改好了" : "分期記好了", err);
    }, i ? { text: "刪除這筆分期", job: ()=> sb.from("money_installments").delete().eq("id", i.id), done: "刪除了" } : null, p0.start ? "先照繳款日排進計畫。真的刷了以後，再回來選刷哪張卡。" : "之後每個月會自動扣這一期，卡片被佔住的額度也會跟著減少。");
    acc.addEventListener("change", drawDay); [total, periods].forEach((el)=> el.addEventListener("input", draw)); drawDay(); draw();
  }

  // 每月固定支出。pre：一句話裡看懂的 { name, amount, dom }
  function fixedForm(f, pre){
    const b = M.book, p0 = pre || {}, now = nowYm(), name = textIn({ value: f ? f.name : p0.name || "", maxlength: "40", placeholder: "電話費、房租、訂閱…" }), amount = numIn(f ? f.amount : p0.amount || ""), acc = accSelect(b.accounts, f ? f.account_id : null, "不指定"), hint = note("", "m-foot"), box = h("div", { class: "m-foot" }), span = h("div");
    const s0 = f ? C.ym(f.start_month) : now, z0 = f && f.end_month ? C.ym(f.end_month) : null, low = s0 < now ? s0 : now, from = monthPick(s0, low, C.addMonth(now, 36), ()=> draw()), to = monthPick(z0 || C.addMonth(now, 11), low, C.addMonth(now, 120), ()=> draw());
    let inn = f ? f.in_living : true, some = !!z0 || s0 > now;
    const dayR = dayRow("每個月幾號付", f ? f.day : p0.dom, "不指定，算在月底", ()=> draw());
    const val = ()=> ({ start_month: (some ? from.get() : s0 > now ? now : s0) + "-01", end_month: some ? to.get() + "-01" : null });
    const draw = ()=>{
      box.replaceChildren(seg("算在哪裡", [[true, "包在生活費裡"], [false, "生活費以外"]], inn, (v)=>{ inn = v; draw(); }), h("div", { class: "m-foot" }, seg("付多久", [[false, "一直付"], [true, "選開始和結束"]], some, (v)=>{ some = v; draw(); })));
      span.replaceChildren(...(some ? [h("p", { class: "m-f-t m-foot", text: "從哪個月" }), from.el, h("p", { class: "m-f-t m-foot", text: "到哪個月" }), to.el] : []));
      const v = C.evalAmount(amount.value), m = some && from.get() > now ? from.get() : C.addMonth(now, 1), at = b.months.find((x)=> C.ym(x.month) === m), living = at ? Number(at.living) : 0;
      const all = fixedList().filter((x)=> x !== f).concat(v > 0 ? Object.assign({ name: "", amount: v, in_living: inn }, val()) : []), sum = C.fixedAt({ fixed: all }, m).filter((x)=> x.in_living).reduce((a, x)=> a + Number(x.amount), 0), x = C.lead({ fixed: all }, at, m);
      hint.textContent = !inn ? "每個月會另外從存款扣，不佔生活費。" : !living ? "" : sum > living ? "生活費 " + money(living) + "，固定的就要 " + money(sum) + "，多的會另外扣。" : "生活費 " + money(living) + " 裡，固定的 " + money(sum) + "，其他的一天 " + money(x.spread / C.daysIn(m)) + "。";
    };
    makeForm(f ? "修改固定支出" : "每月固定支出", [card(field("名稱", name), field("一個月多少", amount, "台幣"), dayR.el, field("從哪裡付", acc), box, span, hint)], "存好", async (err)=>{
      const n = needText(name), v = read(amount, { above: 0 }), t = val();
      if(n === undefined || v === undefined) return "bad";
      if(t.end_month && t.end_month < t.start_month){ err.textContent = "結束的月份比開始早。"; return "bad"; }
      const x = Object.assign({ name: n, amount: v, day: dayR.get(), account_id: acc.value || null, in_living: inn }, t);
      return commit(f ? sb.from("money_fixed").update(x).eq("id", f.id) : sb.from("money_fixed").insert(x), f ? "改好了" : n + "排好了" + (x.day ? "，每月 " + x.day + " 號" : ""), err);
    }, f ? { text: "刪除", job: ()=> sb.from("money_fixed").delete().eq("id", f.id), done: "刪除了" } : null, "付了以後，到月曆按那一筆就會記起來；對過餘額也會當作付了。");
    amount.addEventListener("input", draw); draw();
  }

  function itemForm(i, pre){
    const p0 = pre || {}; let kind = i ? i.kind : p0.as || "lent";
    const name = textIn({ value: i ? i.name : p0.name || "", maxlength: "60", placeholder: "誰、什麼事" }), amount = numIn(i ? i.amount : p0.amount || ""), box = h("div");
    const draw = ()=> box.replaceChildren(chipsOf([["lent", "別人欠我"], ["owe", "我欠別人"], ["out", "快要付的"], ["in", "快要收的"]], kind, (v)=>{ kind = v; draw(); }));
    makeForm(i ? "修改這一筆" : "欠款或待付", [box, card(field("名稱", name), field("金額", amount, "台幣"))], "存好", async (err)=>{
      const n = needText(name), a = read(amount, { above: 0 });
      if(n === undefined || a === undefined) return "bad";
      const v = { kind, name: n, amount: a };
      return commit(i ? sb.from("money_items").update(v).eq("id", i.id) : sb.from("money_items").insert(v), "記好了", err);
    }, i ? { text: "已經結清，刪除", job: ()=> sb.from("money_items").delete().eq("id", i.id), done: "刪除了" } : null, "會算進總資產。結清以後刪掉就好。");
    draw();
  }

  /* ---------- 設定的表單 ---------- */
  function goalForm(){
    const g = M.book.goal;
    let on_ = g ? g.on : "total";
    const name = input({ value: g && g.name ? g.name : "", maxlength: "40", placeholder: "可以不填" }), amount = numIn(g ? g.amount : "", { class: "m-in is-num is-amount", placeholder: "0", "aria-label": "金額" }), box = h("div");
    const draw = ()=> box.replaceChildren(seg("看哪個數字", [["total", "總資產"], ["cash", "只看存款"]], on_, (v)=>{ on_ = v; draw(); }));
    makeForm("目標", [box, card(h("div", { class: "m-amount" }, h("span", { class: "m-unit", text: "NT$" }), amount), field("名稱", name))], "存好", async (err)=>{
      const v = read(amount, { above: 0 });
      if(v !== undefined) M.aim = null;
      return v === undefined ? "bad" : commit(settings({ goal: v, goal_name: name.value.trim() || null, goal_on: on_ }), "目標設好了", err);
    }, g ? { text: "拿掉這個目標", job: ()=>{ M.aim = null; return settings({ goal: null, goal_name: null }); }, done: "拿掉了" } : null);
    draw();
  }

  // 幾號：直接點，不用打字
  function dayPick(value, change){
    const box = h("div", { class: "m-days", role: "group" }); let d = value;
    const draw = ()=> box.replaceChildren(...Array.from({ length: 31 }, (_, i)=> on(h("button", { type: "button", "aria-pressed": String(i + 1 === d), "aria-label": i + 1 + " 號", text: i + 1 }), ()=>{ d = d === i + 1 ? null : i + 1; draw(); change(d); })));
    draw();
    return box;
  }
  // 好幾個日子一次選：一次開一格，選好就跳到下一個還沒選的。sets：[{ text, get, set }]
  function dayList(sets, say_, none){
    const box = h("div"); let open = sets.findIndex((x)=> !x.get());
    const draw = ()=> box.replaceChildren(...sets.map((x, i)=>{
      const d = x.get(), b_ = on(h("button", { type: "button", class: "m-dayrow" + (d ? "" : " is-empty"), "aria-expanded": String(i === open) }, h("span", { text: x.text }), h("span", { text: d ? say_(d) + (d > 28 ? "，小月是月底" : "") : none })), ()=>{ open = i === open ? -1 : i; draw(); box.children[i].firstChild.focus({ preventScroll: true }); });
      return h("div", { class: "m-dayset" }, b_, i === open ? dayPick(d, (n)=>{ x.set(n); if(n){ const k = sets.findIndex((y, q)=> q > i && !y.get()); open = d ? -1 : k; } draw(); }) : null);
    }));
    draw();
    return box;
  }
  // 計畫裡還沒寫哪一天的大筆，一次選好
  function whenForm(){
    const b = M.book, all = C.undated(b.months, nowYm()).map((line)=>({ line, at: whenPick(line.name + "，" + (line.months.length > 1 ? "每年 " + Number(line.month.slice(5)) + " 月" : mName(line.month)) + "，" + signed(line.amount), {}, "", ()=>{}) }));
    if(!all.length) return;
    makeForm("大概什麼時候", [card(all.map((x)=> x.at.el)), note("沒選的先當月初，剩下的錢才不會看起來比較多；收入先算月底。")], "存好", async (err)=>{
      const list_ = all.map((x)=> Object.assign({ line: x.line }, x.at.get())).filter((x)=> x.day || x.part);
      if(!list_.length){ err.textContent = "至少選一個。"; return "bad"; }
      return commit(saveMonths(C.setDays(b.months, list_)), list_.length + " 筆的日子記好了", err);
    });
  }
  function daysForm(){
    const b = M.book, v = { pay: b.pay_day || null, invest: b.invest_day || null }, cards = new Map(cardAccts().map((a)=> [a, a.due_day || null])), to = accSelect(cashAccts(), b.pay_to || mainBank());
    const sets = [{ text: "發薪日", get: ()=> v.pay, set: (d)=>{ v.pay = d; } }, ...[...cards.keys()].map((a)=> ({ text: a.name + "繳款", get: ()=> cards.get(a), set: (d)=>{ cards.set(a, d); } })), { text: "投資的日子", get: ()=> v.invest, set: (d)=>{ v.invest = d; } }];
    makeForm("每個月固定的日子", [card(dayList(sets, (d)=> "每月 " + d + " 號", "選一天")), cashAccts().length ? card(field("薪水進哪個帳戶", to)) : null], "存好", async (err)=>{
      const jobs = [settings({ pay_day: v.pay, invest_day: v.invest, pay_to: to.value || null }), ...[...cards].filter(([a, d])=> (a.due_day || null) !== d).map(([a, d])=> sb.from("money_accounts").update({ due_day: d }).eq("id", a.id))];
      const r = await Promise.all(jobs);
      return commit(Promise.resolve(r.find((x)=> x.error) || r[0]), "日子記好了", err);
    });
  }

  // 分帳：每個群組還沒結清的應收應付，可以選哪些群組要算
  const curSign = (c)=>{ const x = typeof CURRENCIES !== "undefined" && CURRENCIES.find((y)=> y.code === c); return CUR[c] || (x ? x.symbol : c + " "); };
  function splitForm(){
    const b = M.book, groups = new Map(), checks = new Map();
    b.split.forEach((s)=>{ if(!groups.has(s.group_id)) groups.set(s.group_id, []); groups.get(s.group_id).push(s); });
    makeForm("分帳", [...groups].map(([id, rows])=>{
      const c = h("input", { type: "checkbox", checked: b.split_off.includes(id) ? null : "" }); checks.set(id, c);
      return card(head(rows[0].name), list(rows.map((s)=>{ const n = Number(s.balance), r = C.rate(b.prices, s.currency); return row({ text: n > 0 ? "別人欠我" : "我欠別人" }, { value: curSign(s.currency) + money(Math.abs(n)), sub: s.currency === "TWD" ? null : r == null ? "還沒有匯率，先不算" : "約 NT$" + money(Math.abs(n * r)) }); })), check("算進總資產", c, "m-foot"));
    }).concat(note("數字直接從分帳讀，那邊記了還款，這裡就會跟著變。")), "存好", async (err)=> commit(settings({ split_off: [...checks].filter(([, c])=> !c.checked).map(([id])=> id) }), "改好了", err));
  }

  function accountForm(a, kind){
    const b = M.book, isCard = (a ? a.kind : kind) === "card", name = textIn({ value: a ? a.name : "", maxlength: "40", placeholder: isCard ? "哪張卡" : "哪家銀行，或現金" }), amount = numIn(""), limit = numIn(a && a.card_limit != null ? a.card_limit : ""), inst = numIn(a ? a.installment_left : 0);
    const cur = h("select", null, Object.entries(UNIT).map(([v, text])=> h("option", { value: v, text }))), dayBox = h("div"), byBox = h("div"), now = note("");
    let due = a ? a.due_day || null : null, by = a ? a.card_by || "left" : "left";
    const show = ()=>{ now.textContent = due ? "每月 " + due + " 號" : "還沒選"; }, drawBy = ()=> byBox.replaceChildren(seg("對餘額時填什麼", [["left", "剩餘額度"], ["used", "還沒繳的金額"]], by, (v)=>{ by = v; drawBy(); }));
    if(isCard){ dayBox.append(dayPick(due, (d)=>{ due = d; show(); })); show(); drawBy(); }
    makeForm(a ? a.name : isCard ? "新增信用卡" : "新增帳戶", isCard
      ? [card(field("名稱", name), field("總額度", limit), a ? null : field("還沒繳多少", amount), a && Number(a.installment_left) ? field("另外佔住的額度", inst, "不算進還沒繳的卡費") : null), card(h("div", { class: "m-h" }, h("h2", { text: "哪天繳款" }), now), dayBox), card(head("對餘額時，你的銀行 App 看得到"), byBox)]
      : [card(field("名稱", name), a ? null : field("幣別", cur), a ? null : field("現在有多少", amount))], "存好", async (err)=>{
      const p = { id: a ? a.id : null, kind: isCard ? "card" : "cash", name: needText(name), currency: a ? a.currency : isCard ? "TWD" : cur.value }, v = a ? 0 : read(amount, { empty: 0 });
      if(isCard){ p.card_limit = read(limit, { above: 0 }); p.installment_left = a ? read(inst, { empty: 0, min: 0 }) : 0; p.due_day = due; p.card_by = by; }
      if(v === undefined || Object.values(p).includes(undefined)) return "bad";
      if(!a){ p.amount = isCard ? cents(p.card_limit - v) : v; p.opening = isCard ? -v : cents(v * (C.rate(b.prices, p.currency) || 0)); }
      return commit(sb.rpc("money_account_save", { p }), a ? "改好了" : "加好了", err);
    }, a ? { text: isCard ? "刪除這張卡" : "刪除這個帳戶", job: ()=> sb.rpc("money_account_save", { p: { id: a.id, del: true, name: a.name, opening: cents(isCard ? C.cardUsed(b, a) : -C.cashValue(a, b.prices)) } }), done: "刪除了" } : null, a && !isCard ? "餘額到「對餘額」改。" : null);
  }

  function priceForm(x){
    const p = numIn(x.price);
    makeForm(x.symbol + " 現價", [card(field("每股價格", p, "美元"))], "存好", async (err)=>{
      const v = read(p, { above: 0 });
      return v === undefined ? "bad" : commit(sb.from("money_prices").upsert({ symbol: x.symbol, price: v, price_date: today(), auto: false, updated_at: new Date().toISOString() }, { onConflict: "symbol" }), "現價更新了", err);
    });
  }
  function returnForm(){
    const el = numIn(Number((Number(M.book.annual_return) * 100).toFixed(2)));
    makeForm("股票每年報酬率", [card(field("每年", el, "%，虧損可以填負的")), note("只用來推估之後的股票，不影響現在的現值。")], "存好", async (err)=>{
      const v = read(el, { min: -90 });
      if(v === undefined || v > 200){ el.setAttribute("aria-invalid", "true"); return "bad"; }
      return commit(settings({ annual_return: v / 100 }), "改好了", err);
    });
  }

  let rz = 0, lastW = window.innerWidth;
  window.addEventListener("resize", ()=>{ if(window.innerWidth === lastW) return; lastW = window.innerWidth; clearTimeout(rz); rz = setTimeout(()=>{ if(M.book && !M.form) render(); }, 150); });
  start().catch(fail);
})();
