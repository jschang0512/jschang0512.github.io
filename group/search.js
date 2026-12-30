/* search.js — 搜尋（/group/search.html?g=群組）：一個框找整個群組的帳目、還款、活動、投票、想去清單和行程。
   查詢在資料庫做（group_search，只有成員查得到）；同時打好幾個字詞時，每個都要符合。
   打過的字只記在這個分頁裡（點進結果再返回還在），不寫進網址。顯示的文字一律用 textContent。 */
(function(){
  const SB_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
  const SB_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const { h, ico, dayLabel } = window.GPoll;
  const T = (k, v)=> (typeof t === "function" ? t(k, v) : k);
  const $ = (id)=> document.getElementById(id);
  const main = $("main"), input = $("q"), clear = $("qClear"), status = $("qStatus"), enc = encodeURIComponent;
  const UUID = /^[0-9a-f-]{36}$/i, SAFE_PATH = /^\/trip\/([a-z0-9_-]+\/schedule\.html|shared\/schedule\.html\?t=[a-z0-9-]+)$/;
  const KINDS = { expense: ["receipt", "green"], event: ["calendar", "orange"], poll: ["list", "blue"], wish: ["pin", "pink"], trip: ["plane", "indigo"], repay: ["coins", "teal"] };
  const FEW = 5;
  let sb = null, gid = null, turn = 0, timer = 0, words = [];
  const opened = new Set();

  const keep = (v)=>{ try{ v ? sessionStorage.setItem("g-search", JSON.stringify({ gid, v })) : sessionStorage.removeItem("g-search"); }catch(e){} };
  const kept = ()=>{ try{ const o = JSON.parse(sessionStorage.getItem("g-search")); return o && o.gid === gid ? String(o.v || "") : ""; }catch(e){ return ""; } };
  const note = (title, text)=> h("div", { class: "p-empty" }, title ? h("p", { class: "p-empty-t", text: title }) : null, text ? h("p", { text }) : null);
  function show(...els){ main.setAttribute("aria-busy", "false"); main.replaceChildren(...els); }

  // 今年的日期只寫月日，其他年份把年份寫出來
  function day(iso){
    if(!iso) return "";
    const d = String(iso).slice(0, 10);
    return (Number(d.slice(0, 4)) === new Date().getFullYear() ? "" : d.slice(0, 4) + "/") + dayLabel(d, false);
  }
  function localDay(ts){ const d = new Date(ts); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function money(amount, code){
    const c = CURRENCIES.find((x)=> x.code === code);
    return (c ? c.symbol : (code || "") + " ") + sbAmt(Number(amount) || 0, code);
  }
  // 符合的字標出來
  function marked(text){
    const s = String(text || ""), low = s.toLowerCase(), out = [];
    if(low.length !== s.length) return [s];   // 少數字母轉小寫長度會變，位置對不上就不標
    let i = 0;
    while(i < s.length){
      let at = -1, len = 0;
      for(const w of words){ const k = low.indexOf(w, i); if(k >= 0 && (at < 0 || k < at || (k === at && w.length > len))){ at = k; len = w.length; } }
      if(at < 0) break;
      if(at > i) out.push(s.slice(i, at));
      out.push(h("mark", { class: "s-hit", text: s.slice(at, at + len) }));
      i = at + len;
    }
    if(i < s.length) out.push(s.slice(i));
    return out;
  }
  const has = (s)=> !!s && words.some((w)=> String(s).toLowerCase().includes(w));
  // 太長的字，從符合的地方附近開始顯示
  function near(s){
    s = String(s || "").replace(/\s+/g, " ").trim();
    const at = Math.min(...words.map((w)=> s.toLowerCase().indexOf(w)).filter((k)=> k >= 0));
    return isFinite(at) && at > 16 ? "…" + s.slice(at - 8) : s;
  }

  function look(x){
    if(x.t === "expense") return {
      href: "/splitbill/currency.html?c=" + enc(x.currency || "TWD") + "&openExpense=" + enc(x.id), title: x.title || T("search.noName"), side: money(x.amount, x.currency),
      sub: [day(x.day), x.who, has(x.note) ? near(x.note) : x.comment ? T("search.comment", { x: near(x.comment) }) : ""] };
    if(x.t === "repay") return {
      href: "/splitbill/currency.html?c=" + enc(x.currency || "TWD") + "&openRepayment=" + enc(x.id), title: T("search.repay", { a: x.from || "?", b: x.to || "?" }), side: money(x.amount, x.currency),
      sub: [day(x.day), has(x.note) ? near(x.note) : ""] };
    if(x.t === "event") return {
      href: "/group/events.html?open=" + enc(x.id), title: x.title,
      sub: [day(x.day), x.status === "cancelled" ? T("search.cancelled") : "", x.place, has(x.note) ? near(x.note) : ""] };
    if(x.t === "poll") return {
      href: "/group/poll.html?id=" + enc(x.id), title: x.title,
      sub: [day(localDay(x.at)), T(x.ended ? "search.ended" : "search.open"), has(x.options) ? near(x.options) : has(x.note) ? near(x.note) : ""] };
    if(x.t === "wish") return { href: "/group/wish.html?g=" + enc(gid), title: x.title, sub: [x.done ? T("search.been") : "", x.place] };
    if(x.t === "trip" && SAFE_PATH.test(x.path || "")) return x.day_no == null
      ? { href: x.path, title: x.title, sub: [day(x.day)] }
      : { href: x.path + "#day-" + Number(x.day_no), title: x.spot ? near(x.spot) : x.theme || x.title, sub: [x.title, T("search.dayN", { n: Number(x.day_no) + 1 }), x.spot ? x.theme : ""] };
    return null;
  }
  function row(x){
    const v = look(x);
    if(!v) return null;
    const [icon, color] = KINDS[x.t], sub = v.sub.filter(Boolean).join(" · ");
    return h("li", { class: "p-row-li" }, h("a", { class: "sbs-row sbs-nav p-row", href: v.href },
      h("span", { class: "sbs-ico", "data-c": color, "aria-hidden": "true" }, ico(icon)),
      h("span", { class: "sbs-body" }, h("span", { class: "sbs-title" }, marked(v.title)), sub ? h("span", { class: "sbs-hint" }, marked(sub)) : null),
      v.side ? h("span", { class: "s-amt", text: v.side }) : h("span", { class: "g-go", "aria-hidden": "true", text: "›" })));
  }
  function section(kind, list){
    const rows = list.map(row).filter(Boolean), total = Number(list[0].n) || rows.length;
    if(!rows.length) return null;
    const ul = h("ul", { class: "p-list sbs-list s-list" }, rows), open = opened.has(kind);
    if(!open) rows.slice(FEW).forEach((r)=>{ r.hidden = true; });
    const foot = h("div", { class: "s-foot" });
    const rest = ()=> total > rows.length ? foot.replaceChildren(h("p", { class: "s-more-note", text: T("search.tooMany", { n: rows.length }) })) : foot.remove();
    if(!open && rows.length > FEW){
      const b = h("button", { type: "button", class: "g-poll-all g-act-more", text: T("search.showAll", { n: rows.length }) });
      b.addEventListener("click", ()=>{ opened.add(kind); rows.forEach((r)=>{ r.hidden = false; }); rows[FEW].querySelector("a").focus({ preventScroll: true }); rest(); });
      foot.append(b);
    }
    const sec = h("section", { "aria-labelledby": "s-" + kind }, h("h2", { class: "sbs-label", id: "s-" + kind, text: T("search.k_" + kind) + " " + total }), ul, foot);
    if(open || rows.length <= FEW) rest();
    return sec;
  }
  function idle(){ words = []; status.textContent = ""; show(note("", T("search.hint"))); }
  async function run(){
    const v = input.value.trim(), my = ++turn;
    clear.hidden = !input.value;
    keep(v);
    if(!v){ idle(); return; }
    main.setAttribute("aria-busy", "true");
    const { data, error } = await sb.rpc("group_search", { p_group_id: gid, p_q: v });
    if(my !== turn) return;   // 又打了別的字：舊答案不要蓋掉新的
    if(error || !Array.isArray(data)){ status.textContent = ""; show(note("", T("group.loadFailed"))); return; }
    words = v.slice(0, 60).toLowerCase().split(/[\s　]+/).filter(Boolean).slice(0, 6);
    const secs = Object.keys(KINDS).map((k)=>{ const l = data.filter((x)=> x.t === k); return l.length ? section(k, l) : null; }).filter(Boolean);
    if(!secs.length){ status.textContent = T("search.none"); show(note(T("search.none"), T("search.noneHint"))); return; }
    status.textContent = T("search.found", { n: data.filter((x, i)=> data.findIndex((y)=> y.t === x.t) === i).reduce((a, x)=> a + Number(x.n), 0) });
    show(...secs);
  }

  async function start(){
    if(!window.supabase){ show(note("", T("group.loadFailed"))); return; }
    sb = window.supabase.createClient(SB_URL, SB_KEY);
    const { data } = await sb.auth.getSession();
    if(!data || !data.session){
      try{ localStorage.setItem("splitbill-post-login-redirect", "../group/search.html" + location.search.replace(/[^?&=\w-]/g, "")); }catch(e){}
      location.replace("/group/index.html"); return;
    }
    gid = new URLSearchParams(location.search).get("g");
    if(!gid || !UUID.test(gid)){
      const r = await sb.rpc("my_group_id");
      if(r.error){ if(window.sbNet && sbNet.lost()) sbNet.screen(); else show(note("", T("group.loadFailed"))); return; }
      gid = r.data;
    }
    if(!gid){ show(note("", T("poll.noGroup"))); return; }
    // 還沒載好就先打的字優先；沒有的話放回上次找的
    if(!input.value) input.value = kept();
    const soon = ()=>{ clearTimeout(timer); clear.hidden = !input.value; timer = setTimeout(()=>{ opened.clear(); run(); }, 250); };
    input.addEventListener("input", (e)=>{ if(!e.isComposing) soon(); });   // 注音、拼音還沒選字時先不找
    input.addEventListener("compositionend", soon);
    $("searchForm").addEventListener("submit", (e)=>{ e.preventDefault(); clearTimeout(timer); opened.clear(); run(); input.blur(); });
    clear.addEventListener("click", ()=>{ clearTimeout(timer); input.value = ""; opened.clear(); run(); input.focus(); });
    run();
  }
  start();
})();
