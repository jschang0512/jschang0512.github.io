/* money.js — /group/money.html，只有本人打得開的那一頁。
   誰打得開由資料庫決定：money_all() 對其他帳號一律回 null，這裡收到 null 就直接回群組首頁。
   這個檔案是公開的：不要把信箱、帳號 id 或任何金額寫在這裡。金額也不存在這台裝置上，每次打開都重新讀。
   計算在 money-calc.js；顯示的文字一律用 textContent（圖是自己組的 SVG，裡面只有數字和月份）。 */
(function(){
  const SB_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
  const SB_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const HOME = "/group/index.html";
  const { h, ico } = window.GPoll, C = window.MoneyCalc;
  const $ = (id)=> document.getElementById(id), main = $("main");
  const M = { book: null, tab: "home", form: null, hide: false, zeros: false, sym: null, sel: null, mode: "cash", range: "near", open: {} };
  let sb = null, sayTimer = 0;
  try{ M.hide = localStorage.getItem("money-hide") === "1"; }catch(e){}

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
  const CUR = { TWD: "NT$", USD: "US$", JPY: "JP¥" };
  const pad = (n)=> String(n).padStart(2, "0");
  function today(){ const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  const nowYm = ()=> today().slice(0, 7);
  const md = (iso)=> Number(iso.slice(5, 7)) + "/" + Number(iso.slice(8, 10));
  const ymd = (iso)=> (iso.slice(0, 4) === today().slice(0, 4) ? "" : iso.slice(0, 4) + "/") + md(iso);
  const mName = (ym, year)=> (year || ym.slice(0, 4) !== nowYm().slice(0, 4) ? ym.slice(0, 4) + " 年 " : "") + Number(ym.slice(5)) + " 月";
  const local = (ts)=> { const d = new Date(ts); return (d.getMonth() + 1) + "/" + d.getDate(); };

  function say(text, bad){ const el = $("saved"); el.textContent = text; el.classList.toggle("is-bad", !!bad); el.classList.add("is-on"); clearTimeout(sayTimer); sayTimer = setTimeout(()=>{ el.classList.remove("is-on"); }, 2600); }
  const on = (el, go)=>{ el.addEventListener("click", go); return el; };
  const btn = (cls, text, go, icon)=> on(h("button", { type: "button", class: cls }, icon ? ico(icon) : null, h("span", { text })), go);
  const card = (...kids)=> h("section", { class: "m-card" }, ...kids);
  const head = (title, right)=> h("div", { class: "m-h" }, h("h2", { text: title }), typeof right === "string" ? h("p", { class: "m-note", text: right }) : right || null);
  const note = (text, cls = "")=> h("p", { class: "m-note " + cls, text });
  const list = (rows)=> h("ul", { class: "m-list" }, rows.filter(Boolean).map((r)=> h("li", null, r)));
  // 一列：左邊 {text, sub, key}，右邊 {value, sub, cls}；有 go 就整列可以按
  function row(left, right, go, cls = ""){
    const kids = [
      h("span", null, left.key ? h("i", { class: "m-k is-" + left.key, "aria-hidden": "true" }) : null, left.text, left.sub ? h("small", { text: left.sub }) : null),
      h("span", { class: "m-v" }, h("span", { class: right.cls || null, text: right.value }), right.sub ? h("small", { text: right.sub }) : null)
    ];
    return go ? on(h("button", { type: "button", class: "m-row " + cls }, ...kids), go) : h("div", { class: "m-row " + cls }, ...kids);
  }
  const three = (cells)=> h("dl", { class: "m-three" }, cells.map(([k, v, cls])=> h("div", null, h("dt", { text: k }), h("dd", { class: cls || null, text: v }))));
  const seg = (label, options, cur, pick)=> h("div", { class: "m-seg", role: "group", "aria-label": label },
    options.map(([v, text])=> on(h("button", { type: "button", "aria-pressed": String(v === cur), text }), ()=>{ if(v !== cur) pick(v); })));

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
    $("eye").hidden = false;
    M.sel = nowYm();
    buildNav();
    render();
    if(new URLSearchParams(location.search).get("do") === "balances"){ history.replaceState(null, "", location.pathname); balancesForm(); }   // 從月底提醒點進來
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
  const forecast = ()=> C.forecast(M.book.months, M.book.installments);
  // 存一筆：成功就重讀、關掉表單、說一聲；失敗就留在表單上
  async function commit(job, done, err){
    const { data, error } = await job;
    if(error || data === "NO"){ err.textContent = "沒有存進去，檢查網路後再按一次。"; return false; }
    await load();
    closeForm();
    say(done);
    return true;
  }

  /* ---------- 整頁 ---------- */
  const TABS = [["home", "wallet", "首頁"], ["stock", "trend", "股票"], ["add", "plus", "新增"], ["plan", "calendar", "預測"], ["set", "gear", "設定"]];
  function buildNav(){
    const nav = h("nav", { class: "sb-bottom-nav m-nav", "aria-label": "個人帳本" }, TABS.map(([k, icon, text])=>
      on(h("button", { type: "button", "data-k": k, class: k === "add" ? "sb-nav-add" : null, "aria-haspopup": k === "add" ? "dialog" : null }, h("span", { class: "sb-nav-ico" }, ico(icon)), h("span", { text })),
        ()=>{ if(k === "add") addMenu(); else go(k); })));
    main.before(nav);
    document.body.classList.add("has-bottom-nav");
  }
  function go(tab){ M.tab = tab; render(); window.scrollTo(0, 0); }
  function render(){
    main.setAttribute("aria-busy", "false");
    document.body.classList.toggle("m-form-open", !!M.form);
    $("pageTitle").textContent = M.form ? M.form.title : { home: "個人帳本", stock: "股票", plan: "預測", set: "設定" }[M.tab];
    const back = $("back"), eye = $("eye");
    back.setAttribute("aria-label", M.form ? "返回" : "群組首頁");
    eye.replaceChildren(ico(M.hide ? "eyeoff" : "eye"));
    eye.setAttribute("aria-label", M.hide ? "顯示金額" : "隱藏金額");
    eye.style.visibility = M.form ? "hidden" : "";
    document.querySelectorAll(".m-nav button").forEach((b)=>{
      const cur = b.dataset.k === M.tab; b.classList.toggle("active", cur);
      if(cur) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    if(M.form){ main.replaceChildren(M.form.el); return; }
    const [a, b] = { home: homeView, stock: stockView, plan: planView, set: setView }[M.tab]();
    main.replaceChildren(h("div", { class: "m-cols" + (b && b.length ? " is-two" : "") }, h("div", { class: "m-col" }, a), b && b.length ? h("div", { class: "m-col" }, b) : null));
    main.classList.add("is-still");
  }
  $("eye").addEventListener("click", ()=>{ M.hide = !M.hide; try{ localStorage.setItem("money-hide", M.hide ? "1" : "0"); }catch(e){} render(); });

  // 表單佔滿整頁；手機的返回鍵、左上角的箭頭都是關掉表單
  function openForm(title, el){
    const y = window.scrollY;
    M.form = { title, el, y };
    history.pushState({ m: 1 }, "");
    render();
    window.scrollTo(0, 0);
  }
  function closeForm(){ if(M.form) history.back(); }
  window.addEventListener("popstate", ()=>{ if(!M.form) return; const y = M.form.y; M.form = null; render(); window.scrollTo(0, y); });
  $("back").addEventListener("click", (e)=>{ if(M.form){ e.preventDefault(); closeForm(); } });

  /* ---------- 首頁 ---------- */
  function homeView(){
    const b = M.book, t = C.totals(b), f = forecast(), cur = f.find((x)=> x.month === nowYm()), next = f.find((x)=> x.month > nowYm());
    const owing = [["owe", "我欠別人", -t.owe], ["lent", "別人欠我", t.lent], ["out", "快要付的", -t.out], ["in", "快要收的", t.in]].filter((x)=> x[2]);
    const top = card(
      note("總資產"), h("p", { class: "m-big", text: "NT$" + money(t.total) }),
      t.cash > 0 && t.stock > 0 ? h("div", { class: "m-bar", "aria-hidden": "true" }, h("i", { style: "flex:" + t.cash + ";background:var(--m-cash)" }), h("i", { style: "flex:" + t.stock + ";background:var(--m-stock)" })) : null,
      list([
        row({ text: "存款和現金", key: "cash" }, { value: money(t.cash) }),
        row({ text: "股票", key: "stock" }, { value: money(t.stock) }, ()=> go("stock")),
        b.accounts.some((a)=> a.kind === "card") ? row({ text: "還沒繳的卡費", key: "none" }, { value: money(-t.card) }) : null,
        (b.split || []).length ? row({ text: "分帳還沒結清", key: "none", sub: b.split.some((s)=> b.split_off.includes(s.group_id)) ? "有群組設定成不算" : null }, { value: signed(t.split) }, splitForm) : null,
        ...owing.map(([, text, v])=> row({ text, key: "none" }, { value: signed(v) }))
      ]));

    let month = null;
    if(cur){
      const done = cur.actual != null, have = done ? cur.actual : t.net, d = have - cur.est, even = Math.abs(d) < .5;
      month = card(head(mName(cur.month) + "結存", "扣掉卡費，不含股票"),
        three([["原本預估", money(cur.est)], [done ? "實際" : "目前", money(have)], [even ? "跟預估一樣" : d > 0 ? "比預估多" : "比預估少", even ? "0" : money(Math.abs(d)), even ? null : d > 0 ? "m-up" : "m-down"]]),
        next ? note("預估 " + mName(next.month) + "結存 " + money(next.est) + (Number(next.row.salary) ? "，薪水 " + money(Number(next.row.salary)) : ""), "m-foot") : null);
    }

    const cash = b.accounts.filter((a)=> a.kind === "cash"), zero = cash.filter((a)=> !Number(a.amount)), cards = b.accounts.filter((a)=> a.kind === "card");
    const at = b.accounts.map((a)=> a.updated_at).sort().pop();
    const acct = b.accounts.length ? card(
      head("帳戶", btn("m-link", "更新餘額", balancesForm, "pencil")),
      list((M.zeros ? cash : cash.filter((a)=> Number(a.amount))).map((a)=> row({ text: a.name }, { value: (a.currency === "TWD" ? "" : CUR[a.currency]) + money(Number(a.amount)), sub: a.currency === "TWD" ? null : "約 NT$" + money(C.cashValue(a, b.prices)) }))
        .concat(cards.map((a)=> row({ text: a.name, sub: "信用卡，還沒繳" }, { value: money(-C.cardUsed(b, a)) })))),
      zero.length ? btn("m-link is-wide", M.zeros ? "收起沒有錢的帳戶" : "還有 " + zero.length + " 個是 0 的帳戶", ()=>{ M.zeros = !M.zeros; render(); }) : null,
      note(local(at) + " 更新", "m-foot"))
      : card(h("p", { class: "m-say", text: "還沒有帳戶。先加一個，總資產就會算出來。" }), btn("btn m-go", "新增帳戶", ()=> accountForm(null, "cash")));

    const KIND = { owe: "我欠", lent: "欠我", out: "要付", in: "要收" };
    const items = b.items.length ? card(head("欠款和待付", btn("m-link", "記一筆", ()=> itemForm(), "plus")),
      list(b.items.map((i)=> row({ text: i.name, sub: KIND[i.kind] }, { value: signed(Number(i.amount) * (i.kind === "owe" || i.kind === "out" ? -1 : 1)) }, ()=> itemForm(i))))) : null;
    return [[top, month, worthCard()].filter(Boolean), [acct, items].filter(Boolean)];
  }

  // 總資產走勢：每次更新餘額，資料庫就記下那天的總資產（一天一筆）
  function worthCard(){
    const pts = M.book.worth.map((w)=> ({ day: w.day, cash: Number(w.cash), stock: Number(w.stock), total: Number(w.cash) + Number(w.stock) })), n = pts.length;
    if(!M.book.accounts.length) return null;
    if(n < 2) return card(head("總資產走勢"), note(n ? ymd(pts[0].day) + " 開始記了。換一天再更新餘額，這裡就會畫出線。" : "更新一次餘額，就會開始記。"));
    const read = h("p", { class: "m-read", "aria-live": "polite" }), d = pts[n - 1].total - pts[n - 2].total;
    const pick = (i)=>{ const p = pts[i]; read.replaceChildren(h("b", { text: ymd(p.day) + "　" + money(p.total) }), h("span", { text: "存款 " + money(p.cash) + "，股票 " + money(p.stock) })); };
    const svg = worthChart(pts, pick);
    pick(n - 1);
    return card(head("總資產走勢", "更新餘額時記下的"), read, svg,
      h("p", { class: "m-say" }, "比上次（" + ymd(pts[n - 2].day) + "）", Math.abs(d) < .5 ? "一樣。" : h("b", { text: (d > 0 ? "多 " : "少 ") + money(Math.abs(d)) })),
      h("div", { class: "m-foot" }, fold("每次的紀錄", "worth", (body)=> body.append(list(pts.slice().reverse().map((p)=> row({ text: p.day.replace(/-/g, "/") }, { value: money(p.total) }, ()=> worthDay(p), "is-tight")))))));
  }
  function worthDay(p){
    const err = h("p", { class: "m-err", role: "alert" });
    openForm(p.day.replace(/-/g, "/"), h("div", { class: "m-form" }, card(list([
      row({ text: "存款，扣掉卡費", sub: "分帳和欠款也算在裡面" }, { value: money(p.cash) }), row({ text: "股票" }, { value: money(p.stock) }), row({ text: "總資產" }, { value: money(p.total) }, null, "is-sum")])),
      note("那天最後一次更新餘額的樣子。數字打錯的話可以刪掉這一天。"), err,
      delBtn({ text: "刪除這一天的紀錄", job: ()=> sb.from("money_worth").delete().eq("day", p.day), done: "刪除了" }, err)));
  }
  // 可以展開的清單；重畫以後記得是開還是關
  function fold(text, key, build){
    const body = h("div"), d = h("details", { class: "m-all" }, h("summary", null, text, ico("chevron")), body), fill = ()=>{ if(!body.firstChild) build(body); };
    d.addEventListener("toggle", ()=>{ M.open[key] = d.open; if(d.open) fill(); });
    if(M.open[key]){ fill(); d.open = true; }
    return d;
  }

  /* ---------- 股票 ---------- */
  function stockView(){
    const all = C.holdings(M.book.trades, M.book.prices, M.book.dividends), held = all.filter((x)=> x.shares > 0), gone = all.filter((x)=> !x.shares);
    if(!all.length) return [[card(h("p", { class: "m-say", text: "還沒有買賣紀錄。記第一筆，就會算出現值和均價。" }), btn("btn m-go", "記一筆買賣", ()=> tradeForm()))]];
    const value = held.reduce((a, x)=> a + x.value, 0), cost = held.reduce((a, x)=> a + x.cost, 0), div = all.reduce((a, x)=> a + x.dividends, 0), gain = held.reduce((a, x)=> a + x.gainAll, 0), real = all.reduce((a, x)=> a + x.realized + (x.shares ? 0 : x.dividends), 0), sold = all.some((x)=> x.trades.some((t)=> t.side === "sell"));
    const date = held.length ? held[0].priceDate : null;
    const top = card(note("現值" + (date ? "（" + ymd(date) + " 收盤）" : "")), h("p", { class: "m-big", text: "NT$" + money(value) }),
      h("p", { class: "m-say" }, "投入 " + money(cost) + "，", Math.abs(gain) < .5 ? "現在剛好打平" : h("b", { text: (div ? "加上股息" : "目前") + (gain > 0 ? "多 " : "少 ") + money(Math.abs(gain)) + "（" + pct(gain / cost) + "）" })),
      div ? note("領過的股息 " + money(div) + "，每一支的賺賠都已經算進去。", "m-foot") : null,
      sold ? note("已經賣掉的部分：" + (real >= 0 ? "賺 " : "賠 ") + money(Math.abs(real)), "m-foot") : null);

    // 買進價格圖：買過 3 次以上的才畫；有好幾支就可以切換
    const many = held.filter((x)=> x.trades.length >= 3).sort((a, b)=> b.trades.length - a.trades.length);
    let chart = null;
    if(many.length){
      const cur = many.find((x)=> x.symbol === M.sym) || many[0];
      const read = h("p", { class: "m-read", "aria-live": "polite" }), box = h("div");
      const pick = (t)=> read.replaceChildren(...(t ? [h("b", { text: t.traded_on.replace(/-/g, "/") + (t.side === "sell" ? " 賣出 " : " 買進 ") + shares(t.shares) + " 股" }), h("span", { text: "每股 " + CUR[cur.cur] + fmt(Number(t.price), 2) })] : [h("span", { text: "點圓點，看那一次的日期和股數" })]));
      pick(null);
      buyChart(box, cur, pick);
      chart = card(head(cur.symbol + " 每次買進的價格", "圓越大，股數越多"),
        many.length > 1 ? h("div", { class: "m-chips", style: "margin-bottom:10px" }, many.map((x)=> on(h("button", { type: "button", class: "m-chip", "aria-pressed": String(x === cur), text: x.symbol }), ()=>{ M.sym = x.symbol; render(); }))) : null,
        read, box, cur.trades.some((t)=> t.side === "sell") ? h("p", { class: "m-legend" }, h("span", null, h("i", { class: "is-ring" }), "賣出")) : null);
    }
    const one = (x)=> row({ text: x.symbol, sub: shares(x.shares) + " 股，均價 " + CUR[x.cur] + fmt(x.avg, 2) },
      { value: money(x.value), sub: (Math.abs(x.gainAll) < .5 ? "打平" : signed(x.gainAll) + "（" + pct(x.pct) + "）") }, ()=> tradesForm(x.symbol));
    const hold = card(head("持股", btn("m-link", "記一筆", ()=> tradeForm(), "plus")), list(held.map(one)), gone.length ? note("已經賣完", "m-foot") : null,
      gone.length ? list(gone.map((x)=> row({ text: x.symbol }, { value: signed(x.realized + x.dividends), sub: x.trades.length + " 筆" }, ()=> tradesForm(x.symbol)))) : null,
      note("按一下看每一筆，也可以修改。", "m-foot"));
    return [[top, hold], chart ? [chart] : []];
  }

  /* ---------- 圖 ---------- */
  const chartW = ()=>{
    const w = main.clientWidth || 340, two = window.matchMedia("(min-width: 900px)").matches;
    return Math.max(250, Math.round((two ? (w - 16) / 2 : w) - 34));
  };
  const yText = (v)=> Math.abs(v) >= 1e4 || v === 0 ? (v === 0 ? "0" : fmt(v / 1e4, Number.isInteger(v / 1e4) ? 0 : 1) + "萬") : fmt(v);
  const svgEl = (w, hh, label, inner)=>{
    const box = document.createElement("div");
    box.innerHTML = `<svg class="m-chart" viewBox="0 0 ${w} ${hh}" role="img">${inner}</svg>`;
    box.firstChild.setAttribute("aria-label", label);
    return box.firstChild;
  };
  // 點或滑過圖：回傳在圖裡的座標
  function track(svg, w, move){
    const at = (e)=>{ const r = svg.getBoundingClientRect(), k = w / r.width; move((e.clientX - r.left) * k, (e.clientY - r.top) * k); };
    svg.addEventListener("pointerdown", at);
    svg.addEventListener("pointermove", (e)=>{ if(e.pointerType === "mouse" || e.buttons) at(e); });
  }

  // 每次買賣的價格：橫軸是日期，圓的大小是股數
  function buyChart(box, s, pick){
    const W = chartW(), H = 208, L = 34, R = 34, T = 12, B = 26;
    const list = s.trades, ps = list.map((t)=> Number(t.price)).concat(s.price, s.avg);
    const tk = C.ticks(Math.min(...ps), Math.max(...ps)), lo = tk[0], hi = tk[tk.length - 1];
    const t0 = Date.parse(list[0].traded_on) - 6 * 864e5, t1 = Math.max(Date.parse(today()), t0 + 30 * 864e5) + 6 * 864e5;
    const X = (d)=> L + (Date.parse(d) - t0) / (t1 - t0) * (W - L - R), Y = (p)=> T + (hi - p) / (hi - lo) * (H - T - B);
    const big = Math.max(...list.map((t)=> Number(t.shares)));
    const months = []; for(let m = C.addMonth(list[0].traded_on.slice(0, 7), 1); Date.parse(m + "-01") < t1; m = C.addMonth(m, 1)) months.push(m);
    const step = Math.max(1, Math.ceil(months.length / 6));
    let a = Y(s.price), v = Y(s.avg);   // 兩條線太近時，把旁邊的字推開
    if(Math.abs(a - v) < 13){ const mid = (a + v) / 2, up = a <= v ? -1 : 1; a = mid + up * 6.5; v = mid - up * 6.5; }
    const svg = svgEl(W, H, `${s.symbol} 的買賣價格，現價 ${fmt(s.price, 2)}，均價 ${fmt(s.avg, 2)}`,
      tk.map((p)=> `<line class="ln" x1="${L}" x2="${W - R}" y1="${Y(p)}" y2="${Y(p)}"/><text x="${L - 6}" y="${Y(p) + 4}" text-anchor="end">${fmt(p, Number.isInteger(p) ? 0 : 1)}</text>`).join("")
      + months.filter((_, i)=> i % step === 0).map((m)=> `<text x="${X(m + "-01")}" y="${H - 6}" text-anchor="middle">${Number(m.slice(5)) === 1 ? m.slice(2, 4) + "年" : Number(m.slice(5)) + "月"}</text>`).join("")
      + `<line class="avg" x1="${L}" x2="${W - R}" y1="${Y(s.avg)}" y2="${Y(s.avg)}"/><line class="price" x1="${L}" x2="${W - R}" y1="${Y(s.price)}" y2="${Y(s.price)}"/>`
      + `<text class="is-strong" x="${W - R + 5}" y="${a + 4}">現價</text><text x="${W - R + 5}" y="${v + 4}">均價</text>`
      + list.map((t)=> `<circle class="${t.side === "sell" ? "sell" : "buy"}" cx="${X(t.traded_on).toFixed(1)}" cy="${Y(Number(t.price)).toFixed(1)}" r="${(M.hide ? 5 : 4 + Math.sqrt(Number(t.shares) / big) * 4).toFixed(1)}"/>`).join(""));
    const dots = [...svg.querySelectorAll("circle")];
    track(svg, W, (x, y)=>{
      let best = -1, d = 900;
      dots.forEach((c, i)=>{ const q = (c.cx.baseVal.value - x) ** 2 + (c.cy.baseVal.value - y) ** 2; if(q < d){ d = q; best = i; } });
      if(best < 0) return;
      dots.forEach((c, i)=> c.classList.toggle("is-on", i === best));
      svg.append(dots[best]);   // 選到的那顆放最上面，才不會被旁邊的蓋住
      pick(list[best]);
    });
    box.replaceChildren(svg);
  }

  // 總資產走勢：橫軸照日期，直軸不從 0 開始（看的是變化）
  function worthChart(pts, pick){
    const W = chartW(), H = 176, R = 12, T = 10, B = 26, n = pts.length, vs = pts.map((p)=> p.total), a = Math.min(...vs), z = Math.max(...vs);
    const room = Math.max((z - a) * .08, Math.abs(z) * .01, 10), tk = C.ticks(a - room, z + room, 3), lo = tk[0], hi = tk[tk.length - 1], big = Math.max(Math.abs(lo), Math.abs(hi)) >= 1e4;
    const dg = [0, 1, 2].find((d)=> Number.isInteger(Number(((tk[1] - tk[0]) / 1e4 * 10 ** d).toFixed(6)))), lab = (v)=> big ? fmt(v / 1e4, dg == null ? 2 : dg) + "萬" : fmt(v);
    const L = M.hide ? 10 : 14 + 6.5 * Math.max(...tk.map((v)=> lab(v).replace("萬", "萬萬").length));
    const t0 = Date.parse(pts[0].day), t1 = Date.parse(pts[n - 1].day), days = (t1 - t0) / 864e5, X = (t)=> L + (t - t0) / (t1 - t0) * (W - L - R), Y = (v)=> T + (hi - v) / (hi - lo) * (H - T - B);
    const xs = pts.map((p)=> X(Date.parse(p.day))), c = Math.min(4, days + 1);
    const dates = Array.from({ length: c }, (_, i)=>{ const t = t0 + Math.round(days * i / (c - 1)) * 864e5, iso = new Date(t).toISOString().slice(0, 10); return `<text x="${X(t).toFixed(1)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === c - 1 ? "end" : "middle"}">${days > 300 ? iso.slice(2, 4) + "/" + Number(iso.slice(5, 7)) : md(iso)}</text>`; });
    const svg = svgEl(W, H, M.hide ? "總資產走勢" : `總資產走勢，${ymd(pts[0].day)} ${fmt(vs[0])}，${ymd(pts[n - 1].day)} ${fmt(vs[n - 1])}`,
      tk.map((v)=> `<line class="ln" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/>` + (M.hide ? "" : `<text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${lab(v)}</text>`)).join("") + dates.join("")
      + `<path class="worth" d="M${pts.map((p, i)=> xs[i].toFixed(1) + " " + Y(p.total).toFixed(1)).join("L")}"/>`
      + (n <= 24 ? pts.map((p, i)=> `<circle class="worth-dot" cx="${xs[i].toFixed(1)}" cy="${Y(p.total).toFixed(1)}" r="3.5"/>`).join("") : "") + `<line class="pick" y1="${T}" y2="${H - B}"/><circle class="pick-dot" r="6"/>`);
    const pl = svg.querySelector(".pick"), pd = svg.querySelector(".pick-dot");
    const show = (i)=>{ pl.setAttribute("x1", xs[i]); pl.setAttribute("x2", xs[i]); pd.setAttribute("cx", xs[i]); pd.setAttribute("cy", Y(vs[i])); };
    show(n - 1);
    track(svg, W, (x)=>{ let best = 0; xs.forEach((v, i)=>{ if(Math.abs(v - x) < Math.abs(xs[best] - x)) best = i; }); show(best); pick(best); });
    return svg;
  }

  // 每月結存：實線是原本的預估，虛線是之後的預估，圓點是實際
  function monthChart(pts, sel, pick, dotted){
    const W = chartW(), H = 212, R = 14, T = 22, B = 26, n = pts.length, cur = pts.findIndex((p)=> p.month === nowYm());
    const vals = pts.flatMap((p)=> [p.est, p.value].concat(p.actual == null ? [] : [p.actual]));
    const tk = C.ticks(Math.min(0, ...vals), Math.max(1, ...vals)), lo = tk[0], hi = tk[tk.length - 1];
    const L = M.hide ? 10 : 14 + 6.5 * Math.max(...tk.map((v)=> yText(v).replace("萬", "萬萬").length));   // 左邊留給最長的刻度
    const X = (i)=> L + (n < 2 ? .5 : i / (n - 1)) * (W - L - R), Y = (v)=> T + (hi - v) / (hi - lo) * (H - T - B);
    const line = (arr)=> "M" + arr.map(([i, v])=> X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("L");
    const c = cur < 0 ? (pts[0].month > nowYm() ? 0 : n - 1) : cur, every = n > 30 ? 12 : 3;
    let top = c, low = c;
    for(let i = c + 1; i < n; i++){ if(pts[i].value > pts[top].value) top = i; if(pts[i].value < pts[low].value) low = i; }
    const tag = (i, up)=> `<text class="is-strong" x="${Math.min(W - R, Math.max(L + 16, X(i))).toFixed(1)}" y="${(Y(pts[i].value) + (up ? -8 : 16)).toFixed(1)}" text-anchor="${X(i) > W - R - 30 ? "end" : "middle"}">${yText(Math.round(pts[i].value / 1000) * 1000)}</text>`;
    const svg = svgEl(W, H, M.hide ? "每月結存的走勢" : `每月結存，${mName(pts[c].month)} ${fmt(pts[c].value)}，${mName(pts[n - 1].month, true)} ${fmt(pts[n - 1].value)}`,
      tk.map((v)=> `<line class="ln" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/>` + (M.hide ? "" : `<text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${yText(v)}</text>`)).join("")
      + pts.map((p, i)=> ((Number(p.month.slice(5)) - 1) % every) ? "" : `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${Number(p.month.slice(5)) === 1 ? p.month.slice(2, 4) + "年" : Number(p.month.slice(5)) + "月"}</text>`).join("")
      + (cur > 0 ? `<line class="now" x1="${X(cur)}" x2="${X(cur)}" y1="${T - 4}" y2="${H - B}"/><text x="${X(cur)}" y="${T - 9}" text-anchor="middle">現在</text>` : "")
      + (dotted && c > 0 ? `<path class="est" d="${line(pts.slice(0, c + 1).map((p, i)=> [i, p.est]))}"/>` : "")
      + `<path class="est is-next" d="${line(pts.slice(c).map((p, i)=> [i + c, p.value]))}"/>`
      + `<line class="pick" y1="${T - 4}" y2="${H - B}"/>`
      + (dotted ? pts.map((p, i)=> p.actual == null ? "" : `<circle class="act" cx="${X(i).toFixed(1)}" cy="${Y(p.actual).toFixed(1)}" r="5"/>`).join("") : "")
      + `<circle class="pick-dot" r="5"/>`
      + (M.hide ? "" : (top !== c ? tag(top, true) : "") + (low !== c && low !== n - 1 && Math.abs(X(low) - X(top)) > 40 ? tag(low, false) : "")));
    const pl = svg.querySelector(".pick"), pd = svg.querySelector(".pick-dot");
    const show = (ym)=>{
      const i = pts.findIndex((p)=> p.month === ym), vis = i < 0 ? "hidden" : "visible";
      pl.style.visibility = pd.style.visibility = vis;
      if(i < 0) return;
      pl.setAttribute("x1", X(i)); pl.setAttribute("x2", X(i)); pd.setAttribute("cx", X(i)); pd.setAttribute("cy", Y(pts[i].value));
    };
    show(sel);
    track(svg, W, (x)=>{ const i = Math.max(0, Math.min(n - 1, Math.round((x - L) / (W - L - R) * (n - 1)))); pick(pts[i].month); });
    return { svg, show };
  }

  /* ---------- 預測 ---------- */
  function planView(){
    const b = M.book, f = forecast(), now = nowYm();
    if(!f.length) return [[card(h("p", { class: "m-say", text: "還沒有每個月的預估。" }), btn("btn m-go", "從這個月開始", ()=> monthForm({ month: now })))]];
    const yearly = Number(b.annual_return), stock = C.totals(b).stock, later = f.filter((x)=> x.month > now);
    const path = C.stockPath(stock, later.map((x)=> x.row), yearly);
    // 總資產只能從現在開始算（以前的股票現值沒有記錄）
    const total = [f.find((x)=> x.month === now)].filter(Boolean).map((x)=> Object.assign({}, x, { est: x.value + stock, value: x.value + stock, actual: null }))
      .concat(later.map((x, i)=> Object.assign({}, x, { est: x.value + path[i], value: x.value + path[i], actual: null })));
    const isCash = M.mode === "cash", src = isCash ? f : total;
    const pts = M.range === "all" ? src : src.filter((x)=> x.month >= C.addMonth(now, isCash ? -10 : 0) && x.month <= C.addMonth(now, isCash ? 13 : 24));
    if(!f.some((x)=> x.month === M.sel)) M.sel = (f.find((x)=> x.month === now) || f[0]).month;

    const read = h("p", { class: "m-read", "aria-live": "polite" }), detail = h("div");
    let chart = null;
    const show = ()=>{
      const p = src.find((x)=> x.month === M.sel);
      read.replaceChildren(h("b", { text: mName(M.sel, true) }), p ? h("span", null, p.actual != null ? "實際 " : "預估 ", h("b", { text: money(p.value) })) : h("span", { text: "沒有資料" }));
      detail.replaceChildren(monthCard(f, f.findIndex((x)=> x.month === M.sel), pick));
      if(chart) chart.show(M.sel);
    };
    const pick = (ym)=>{ if(ym !== M.sel){ M.sel = ym; show(); } };
    if(pts.length > 1) chart = monthChart(pts, M.sel, pick, isCash);
    show();

    const nowV = (f.filter((x)=> x.month <= now).pop() || f[0]).value;
    const low = isCash && later.length ? later.reduce((a, x)=> x.value < a.value ? x : a) : null;
    const main1 = card(head(isCash ? "每月結存" : "總資產", isCash ? "扣掉卡費，不含股票" : "存款加股票"), read, chart ? chart.svg : null,
      isCash ? h("p", { class: "m-legend" }, h("span", null, h("i"), "原本預估"), h("span", null, h("i", { class: "is-next" }), "之後預估"), h("span", null, h("i", { class: "is-dot" }), "實際")) : null,
      low && low.value >= nowV ? h("p", { class: "m-say", text: "之後每個月都不會比現在少。" }) : null,
      low && low.value < nowV ? h("p", { class: "m-say" }, "之後最低的是 " + mName(low.month, true) + "，", low.value < 0 ? h("span", { class: "m-down", text: "會變成 " + money(low.value) }) : "剩 " + money(low.value), "。") : null,
      isCash ? null : note("股票用每年 " + rateText(yearly) + " 推估，從現在的現值開始算。", "m-foot"));

    let end = null;
    if(later.length){
      const last = later[later.length - 1], put = stock + later.reduce((a, x)=> a + Number(x.row.invest), 0);
      const rates = [.05, .1].concat([.05, .1].includes(yearly) ? [] : [yearly]).sort((x, y)=> x - y);
      end = h("section", { class: "m-card m-late" }, head(mName(last.month, true) + "的股票", "只差在報酬率"),
        three(rates.map((r)=> [(r === yearly ? "你設的 " : "每年 ") + rateText(r), wan(C.stockPath(stock, later.map((x)=> x.row), r).pop())])),
        note("其中 " + wan(put) + "是自己放進去的錢（現在的現值加上之後每個月投入）。報酬率是假設的，實際每年都不一樣。", "m-foot"));
    }
    return [[h("div", { class: "m-segs" }, seg("看什麼", [["cash", "存款"], ["total", "總資產"]], M.mode, (v)=>{ M.mode = v; render(); }), seg("看多長", [["near", isCash ? "前後一年" : "兩年"], ["all", "全部"]], M.range, (v)=>{ M.range = v; render(); })), main1, goalCard(later, stock, yearly), end].filter(Boolean),
      [detail, instCard(), allMonths(f)].filter(Boolean)];
  }
  // 目標：照預測哪個月會到。總資產的目標多算一次每年 5%，因為報酬率是猜的
  const late = (...kids)=> h("section", { class: "m-card m-late" }, ...kids);
  function goalCard(later, stock, yearly){
    const g = M.book.goal;
    if(!g) return late(head("目標", btn("m-link", "設一個", goalForm, "plus")), note("填一個金額，就會算出照預測哪個月會到。"));
    const t = C.totals(M.book), cash = g.on === "cash", have = cash ? t.net : t.total, want = Number(g.amount), end = later.length ? later[later.length - 1].month : null;
    const path = (r)=>{ const s = cash ? null : C.stockPath(stock, later.map((x)=> x.row), r); return later.map((x, i)=> ({ month: x.month, value: x.value + (s ? s[i] : 0) })); };
    const mine = path(yearly), hit = C.reach(mine, want), say = h("p", { class: "m-say" }), left = hit ? C.monthsBetween(nowYm(), hit) : 0;
    if(have >= want) say.append("已經到了", have - want >= 1 ? "，還多 " + money(have - want) : "", "。");
    else if(hit) say.append("照預測，", h("b", { text: mName(hit, true) }), "會到，還有 " + left + " 個月。");
    else say.append(end ? "照預測，到 " + mName(end, true) + "都還不會到，那時候大約 " + money(mine[mine.length - 1].value) + "。" : "還沒有之後的預估，算不出來。");
    const slow = !cash && have < want && yearly > .05 && end ? C.reach(path(.05), want) : undefined;
    return late(head(g.name || "目標", btn("m-link", "修改", goalForm, "pencil")),
      h("p", { class: "m-read" }, h("span", null, cash ? "存款 " : "總資產 ", h("b", { text: money(have) })), h("span", null, "目標 ", h("b", { text: money(want) }))),
      h("div", { class: "m-prog", "aria-hidden": "true" }, h("i", { style: "width:" + Math.max(0, Math.min(100, have / want * 100)).toFixed(1) + "%" })), say,
      slow !== undefined ? note("這是股票每年 " + rateText(yearly) + " 的算法。每年只有 5% 的話，" + (slow ? mName(slow, true) + "會到。" : "到 " + mName(end, true) + "都還不會到。"), "m-foot") : null);
  }
  function instCard(){
    const now = nowYm(), all = M.book.installments;
    if(!all.length) return null;
    const open = all.filter((i)=> C.instEnd(i) >= now), rest = all.reduce((a, i)=> a + C.instLeft(i, now), 0);
    return late(head("分期", btn("m-link", "記一筆", ()=> instForm(), "plus")),
      list(open.concat(all.filter((i)=> !open.includes(i))).map((i)=>{
        const at = C.instAt(i, now), left = C.instLeft(i, now), done = !open.includes(i);
        return row({ text: i.name, sub: done ? i.periods + " 期，繳完了" : at ? "第 " + at.no + "／" + at.of + " 期，這期 " + money(at.pay) : mName(C.ym(i.start_month)) + "開始，共 " + i.periods + " 期" }, { value: money(left), sub: done ? null : "之後還有" }, ()=> instForm(i));
      })), rest ? note("下個月起還要繳 " + money(rest) + "，沒有算進總資產。每個月的預測會自動扣掉。", "m-foot") : null);
  }
  // 一個月的算法：上個月結存 + 薪水 − 生活費 − 定期定額 ± 其他 = 這個月結存
  function monthCard(f, i, pick){
    const x = f[i], m = x.row, before = C.addMonth(x.month, -1), base = x.est - x.flow, real = x.prev != null && f[i - 1].actual != null && Math.abs(f[i - 1].actual - base) < .01;
    const step = (cls, label, j)=>{ const s = on(h("button", { type: "button", class: "m-step " + cls, "aria-label": label }, ico("chevron")), ()=>{ pick(f[j].month); const k = document.querySelector(".m-step." + cls.split(" ")[0]); if(k) k.focus({ preventScroll: true }); }); s.disabled = !f[j]; return s; };
    const got = x.month <= nowYm() ? C.bought(M.book.trades, x.month) : 0, want = Number(m.invest);
    const line = (text, v)=> Number(v) ? row({ text }, { value: signed(Number(v)) }, null, "is-tight") : null;
    return card(h("div", { class: "m-h" }, h("div", { class: "m-steps" }, step("is-prev", "上一個月", i - 1), h("h2", { text: mName(x.month, true) }), step("is-next", "下一個月", i + 1)), btn("m-link", "修改", ()=> monthForm(m), "pencil")),
      list([
        i || Math.abs(base) > .5 ? row({ text: mName(before) + "結存" + (i ? (real ? "（實際）" : "（預估）") : "") }, { value: money(base) }, null, "is-tight") : null,
        line("薪水", m.salary), line("生活費", -m.living), line("定期定額", -m.invest), ...(m.items || []).map((e)=> line(e.n, e.a)), ...x.insts.map((e)=> line(e.name + (e.no ? "（" + e.no + "／" + e.of + "）" : ""), -e.pay)),
        row({ text: mName(x.month) + "結存，預估" }, { value: money(x.est) }, null, "is-tight is-sum"),
        x.actual != null ? row({ text: mName(x.month) + "結存，實際" }, { value: money(x.actual) }, null, "is-tight is-sum") : null
      ]),
      got && Math.abs(got - want) >= 1 ? note("這個月實際買了 " + money(got) + " 的股票，預估是 " + money(want) + "。", "m-foot") : null);
  }
  // 全部月份的表：圖上的每個數字這裡都查得到
  function allMonths(f){
    return late(fold("全部月份", "months", (body)=>{
      body.append(h("p", { class: "m-mhead", "aria-hidden": "true" }, h("span", { text: "月份" }), h("span", { text: "預估" }), h("span", { text: "實際" })));
      [...new Set(f.map((x)=> x.month.slice(0, 4)))].forEach((y)=>{
        body.append(h("h3", { class: "m-yr", text: y + " 年" }), list(f.filter((x)=> x.month.startsWith(y)).map((x)=>
          on(h("button", { type: "button", class: "m-row is-tight m-mrow" }, h("span", { text: Number(x.month.slice(5)) + " 月" }), h("span", { text: money(x.est) }), h("span", { text: x.actual == null ? "–" : money(x.actual) })), ()=> monthForm(x.row)))));
      });
    }));
  }

  /* ---------- 設定 ---------- */
  function setView(){
    const b = M.book, cash = b.accounts.filter((a)=> a.kind === "cash"), cards = b.accounts.filter((a)=> a.kind === "card");
    const held = C.holdings(b.trades, b.prices).filter((x)=> x.shares > 0), usd = held.some((x)=> x.market === "US") || cash.some((a)=> a.currency === "USD"), jpy = cash.some((a)=> a.currency === "JPY");
    const fxRow = (k, text)=>{ const p = b.prices[k]; return row({ text, sub: "自動更新" }, { value: p ? fmt(Number(p.price), k === "JPYTWD" ? 4 : 2) : "還沒有", sub: p ? ymd(p.price_date) : null }); };
    const yearly = Number(b.annual_return);
    return [[
      card(head("帳戶", btn("m-link", "新增", ()=> accountForm(null, "cash"), "plus")), cash.length ? list(cash.map((a)=> row({ text: a.name }, { value: (a.currency === "TWD" ? "" : CUR[a.currency]) + money(Number(a.amount)) }, ()=> accountForm(a)))) : note("還沒有帳戶")),
      card(head("信用卡", btn("m-link", "新增", ()=> accountForm(null, "card"), "plus")), cards.length ? list(cards.map((a)=> row({ text: a.name, sub: "額度 " + money(Number(a.card_limit)) + (C.held(b, a) ? "，分期佔 " + money(C.held(b, a)) : "") }, { value: money(-C.cardUsed(b, a)), sub: "還沒繳" }, ()=> accountForm(a)))) : note("還沒有信用卡"))
    ], [
      (b.split || []).length ? card(head("分帳"), list([row({ text: "算進總資產的群組", sub: "還沒結清的應收應付" }, { value: signed(C.splitTotal(b)) }, splitForm)])) : null,
      card(head("股價和匯率"), list(held.map((x)=> x.market === "TW"
        ? row({ text: x.symbol, sub: "每天收盤後自動更新" }, { value: fmt(x.price, 2), sub: x.priced ? ymd(x.priceDate) : "還沒更新，先用成交價" })
        : row({ text: x.symbol, sub: "美股，按一下更新" }, { value: "US$" + fmt(x.price, 2), sub: ymd(x.priceDate) + (x.priced ? "" : " 的成交價") }, ()=> priceForm(x)))
        .concat(usd ? fxRow("USDTWD", "1 美元") : null, jpy ? fxRow("JPYTWD", "1 日圓") : null))),
      card(head("預測"), list([row({ text: "股票每年報酬率", sub: "推估之後的股票用" }, { value: rateText(yearly) }, returnForm)])),
      note("這一頁只有你的帳號打得開。金額存在資料庫裡，不會留在這台裝置上。")
    ].filter(Boolean)];
  }

  /* ---------- 表單 ---------- */
  function input(attrs){ return h("input", Object.assign({ type: "text", class: "m-in", autocomplete: "off" }, attrs)); }
  function numIn(value, attrs){
    const el = input(Object.assign({ inputmode: "decimal", class: "m-in is-num", value: value == null || value === "" ? "" : String(value).includes(",") ? value : group(value) }, attrs));
    el.addEventListener("focus", ()=> el.select());
    el.addEventListener("input", ()=> el.removeAttribute("aria-invalid"));
    el.addEventListener("change", ()=>{ const v = C.parseAmount(el.value); if(v != null) el.value = group(v); });
    return el;
  }
  // 12345.5 → "12,345.5"（小數照原樣，不補 0）
  const group = (v)=>{ const n = Number(v); if(!Number.isFinite(n)) return ""; const [a, b] = String(Math.abs(n)).split("."); return (n < 0 ? "-" : "") + a.replace(/\B(?=(\d{3})+$)/g, ",") + (b ? "." + b : ""); };
  let fid = 0;
  function field(text, el, sub, full){
    const id = "mf" + (++fid);
    el.id = id;
    return h("div", { class: "m-f" + (full ? " is-full" : "") }, h("label", { for: id }, text, sub ? h("small", { text: sub }) : null), h("div", null, el));
  }
  // 讀一格數字：空白時用 empty；不對就標紅、回傳 undefined
  function read(el, { empty, min, above } = {}){
    const raw = el.value.trim(), v = raw === "" ? empty : C.parseAmount(raw);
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
    return { form, submit };
  }
  function delBtn({ text, job, done }, err){
    let timer = 0;
    const b = on(h("button", { type: "button", class: "m-del", text }), async ()=>{
      if(!b.classList.contains("is-sure")){ b.classList.add("is-sure"); b.textContent = "再按一次就刪除"; timer = setTimeout(()=>{ b.classList.remove("is-sure"); b.textContent = text; }, 4000); return; }
      clearTimeout(timer); b.disabled = true;
      await commit(job(), done, err).catch(()=> false);
      b.disabled = false; b.classList.remove("is-sure"); b.textContent = text;
    });
    return b;
  }

  function addMenu(){
    const opt = (icon, text, sub, go)=> on(h("button", { type: "button", class: "m-row" }, ico(icon), h("span", null, text, h("small", { text: sub }))), ()=>{ d.close(); go(); });
    const d = h("dialog", { class: "m-menu", "aria-label": "新增" },
      opt("wallet", "更新餘額", "對一下每個帳戶現在有多少", balancesForm), opt("trend", "買賣股票", "記下日期、股數和成交價", ()=> tradeForm()),
      M.book.trades.length ? opt("coins", "股息", "領到多少，賺賠才算得準", ()=> dividendForm()) : null, opt("card", "分期付款", "之後每個月的預測自動扣", ()=> instForm()), opt("swap", "欠款或待付", "借出、欠人，或快要付的錢", ()=> itemForm()));
    d.addEventListener("close", ()=> d.remove());
    d.addEventListener("click", (e)=>{ if(e.target === d) d.close(); });
    document.body.append(d);
    d.showModal();
  }

  // 更新餘額：一次對完所有帳戶，可以順便記成這個月的結存
  function balancesForm(){
    const b = M.book, now = nowYm(), day = new Date().getDate(), f = forecast(), inputs = new Map();
    const cash = b.accounts.filter((a)=> a.kind === "cash"), cards = b.accounts.filter((a)=> a.kind === "card");
    const live = h("b"), used = new Map(), t0 = C.totals(b), other = Math.round(t0.net - t0.cash + t0.card);
    const amounts = ()=>{ const o = {}; inputs.forEach((el, a)=>{ const v = C.parseAmount(el.value); if(v != null) o[a.id] = v; }); return o; };
    const update = ()=>{ const o = amounts(); live.textContent = "NT$" + fmt(C.totals(b, o).net); used.forEach((el, a)=>{ el.textContent = "還沒繳 " + fmt(C.cardUsed(b, a, o[a.id] != null ? o[a.id] : a.amount)); }); };
    const one = (a)=>{
      const el = numIn(a.amount); inputs.set(a, el); el.addEventListener("input", update);
      const w = field(a.name, el, a.kind === "card" ? " " : a.currency === "TWD" ? null : { USD: "美元", JPY: "日圓" }[a.currency]);
      if(a.kind === "card") used.set(a, w.querySelector("small"));
      return w;
    };
    // 記成哪個月的結存：月底記這個月，月初還沒記的話記上個月
    const prev = C.addMonth(now, -1), row0 = (m)=> f.find((x)=> x.month === m), canPrev = day <= 10 && row0(prev);
    const options = [["", "先不記"]].concat(canPrev ? [[prev, mName(prev)]] : [], row0(now) ? [[now, mName(now)]] : []);
    let month = day >= 15 && row0(now) ? now : canPrev && row0(prev).actual == null ? prev : "";
    const pickBox = h("div"), hint = note("");
    const drawPick = ()=>{
      const r = month && row0(month);
      hint.textContent = !month ? "只更新餘額，不動每個月的紀錄。" : r.actual != null ? "會蓋掉原本記的 " + fmt(r.actual) + "。" : "會跟預估的 " + fmt(r.est) + " 放在一起比。";
      pickBox.replaceChildren(seg("記成哪個月的結存", options, month, (v)=>{ month = v; drawPick(); }));
      if(ui) ui.submit.textContent = month ? "儲存，並記成 " + mName(month) + "結存" : "儲存";
    };
    let ui = null;
    if(!b.accounts.length){ accountForm(null, "cash"); return; }
    ui = makeForm("更新餘額", [
      cash.length ? card(head("帳戶", "沒變的不用動"), cash.map(one)) : null,
      cards.length ? card(head("信用卡", "填 App 上的剩餘額度"), cards.map(one)) : null,
      card(h("p", { class: "m-live", style: "margin:0" }, h("span", null, "存款扣掉卡費", other ? h("small", { text: "加上分帳和欠款 " + fmt(other) }) : null), live), options.length > 1 ? h("div", { class: "m-foot" }, note("記成哪個月的結存？"), h("div", { style: "margin:8px 0" }, pickBox), hint) : null)
    ], "儲存", async (err)=>{
      const out = []; let bad = false;
      inputs.forEach((el, a)=>{ const v = read(el); if(v === undefined) bad = true; else out.push({ id: a.id, amount: v }); });
      if(bad) return "bad";
      const r = month && row0(month);
      return commit(sb.rpc("money_save_balances", { p_accounts: out, p_month: month ? month + "-01" : null, p_actual: month ? Math.round(C.totals(b, amounts()).net * 100) / 100 : null, p_planned: r ? r.est : null }), month ? "餘額更新了，" + mName(month) + "結存也記好了" : "餘額更新了", err);
    });
    drawPick(); update();
  }

  function tradesForm(symbol){
    const x = C.holdings(M.book.trades, M.book.prices, M.book.dividends).find((s)=> s.symbol === symbol), divs = M.book.dividends.filter((d)=> d.symbol === symbol);
    const el = h("div", { class: "m-form" },
      card(head("股息", btn("m-link", "記一筆", ()=> swapForm(()=> dividendForm(null, symbol)), "plus")),
        divs.length ? list(divs.slice().reverse().map((d)=> row({ text: d.paid_on.replace(/-/g, "/"), sub: x.cur === "USD" ? "US$" + money(Number(d.amount), 2) : null }, { value: "+" + money(Number(d.total)) }, ()=> swapForm(()=> dividendForm(d))))) : note("還沒有紀錄。領到股息就記在這裡，賺賠才算得準。")),
      card(head("共 " + x.trades.length + " 筆", x.shares ? "均價 " + CUR[x.cur] + fmt(x.avg, 2) : "已經賣完"),
        list(x.trades.slice().reverse().map((t)=> row({ text: t.traded_on.replace(/-/g, "/"), sub: (t.side === "sell" ? "賣 " : "買 ") + shares(t.shares) + " 股，每股 " + CUR[x.cur] + fmt(Number(t.price), 2) }, { value: (t.side === "sell" ? "+" : "") + money(Number(t.total)) },
          ()=>{ swapForm(()=> tradeForm(t)); })))),
      btn("btn m-go", "再記一筆 " + symbol, ()=> swapForm(()=> tradeForm(null, symbol))));
    openForm(symbol, el);
  }
  // 從一個表單換到另一個：先關掉前一個，返回時才不會多一層
  function swapForm(next){ window.addEventListener("popstate", ()=> next(), { once: true }); closeForm(); }

  function tradeForm(t, symbol){
    const b = M.book, usd = C.rate(b.prices, "USD");
    let side = t ? t.side : "buy", touched = !!t;
    const held = C.holdings(b.trades, b.prices).map((x)=> x.symbol);
    const date = h("input", { type: "date", value: t ? t.traded_on : today(), max: today(), required: "" });
    const code = input({ value: t ? t.symbol : symbol || held[0] || "", maxlength: "12", autocapitalize: "characters", spellcheck: "false" });
    const q = numIn(t ? t.shares : ""), p = numIn(t ? t.price : ""), total = numIn(t ? t.total : ""), fxNote = h("small");
    const sym = ()=> code.value.normalize("NFKC").trim().toUpperCase();
    const sideBox = h("div"), chips = h("div", { class: "m-chips" });
    const auto = ()=>{
      const us = C.marketOf(sym()) === "US" && sym();
      p.placeholder = us ? "美元" : "台幣";
      fxNote.textContent = "台幣，" + (side === "sell" ? "扣掉手續費和稅" : "含手續費") + (us && usd ? "，1 美元算 " + fmt(usd, 2) : "");
      chips.querySelectorAll("button").forEach((c)=> c.setAttribute("aria-pressed", String(c.textContent === sym())));
      if(touched) return;
      const v = C.tradeTotal(us ? "US" : "TW", side, C.parseAmount(q.value), C.parseAmount(p.value), usd);
      total.value = v ? group(v) : "";
    };
    const drawSide = ()=> sideBox.replaceChildren(seg("買還是賣", [["buy", "買進"], ["sell", "賣出"]], side, (v)=>{ side = v; drawSide(); auto(); }));
    chips.append(...held.slice(0, 6).map((s)=> on(h("button", { type: "button", class: "m-chip", text: s }), ()=>{ code.value = s; code.removeAttribute("aria-invalid"); auto(); })));
    [code, q, p].forEach((el)=> el.addEventListener("input", auto));
    total.addEventListener("input", ()=>{ touched = total.value.trim() !== ""; });
    const totalF = field("總金額", total, " "); totalF.querySelector("small").replaceWith(fxNote);
    makeForm(t ? "修改這一筆" : "買賣股票", [
      sideBox,
      card(field("日期", date), field("代號", code), held.length > 1 || (held.length && sym() !== held[0]) ? h("div", { style: "padding:0 0 12px" }, chips) : null, field("股數", q), field("每股價格", p), totalF)
    ], "儲存", async (err)=>{
      const s = sym(), okSym = /^[A-Z0-9.]{1,12}$/.test(s), vq = read(q, { above: 0 }), vp = read(p, { above: 0 }), vt = read(total, { min: 0 });
      if(!okSym) code.setAttribute("aria-invalid", "true");
      if(!okSym || vq === undefined || vp === undefined || vt === undefined || !date.value) return "bad";
      if(side === "sell"){
        const rest = C.holdings(b.trades.filter((x)=> x !== t), b.prices).find((x)=> x.symbol === s), have = rest ? rest.shares : 0;
        if(vq > have + 1e-9){ q.setAttribute("aria-invalid", "true"); err.textContent = have ? "手上只有 " + shares(have) + " 股。" : "手上沒有這支股票。"; return "bad"; }
      }
      const v = { traded_on: date.value, symbol: s, market: C.marketOf(s), side, shares: vq, price: vp, total: vt };
      return commit(t ? sb.from("money_trades").update(v).eq("id", t.id) : sb.from("money_trades").insert(v), t ? "改好了" : (side === "buy" ? "買進" : "賣出") + "記好了", err);
    }, t ? { text: "刪除這一筆", job: ()=> sb.from("money_trades").delete().eq("id", t.id), done: "刪除了" } : null);
    drawSide(); auto();
  }

  function dividendForm(d, symbol){
    const b = M.book, held = C.holdings(b.trades, b.prices), usd = C.rate(b.prices, "USD");
    let sym = d ? d.symbol : symbol || held[0].symbol;
    const date = h("input", { type: "date", value: d ? d.paid_on : today(), max: today(), required: "" }), amount = numIn(d ? d.amount : ""), unit = h("small"), hint = note("", "m-foot"), chips = h("div", { class: "m-chips" });
    const us = ()=> C.marketOf(sym) === "US";
    const draw = ()=>{
      chips.querySelectorAll("button").forEach((c)=> c.setAttribute("aria-pressed", String(c.textContent === sym)));
      unit.textContent = (us() ? "美元" : "台幣") + "，扣掉稅和手續費";
      const q = date.value ? C.sharesOn(b.trades, sym, date.value) : 0, v = C.parseAmount(amount.value);
      hint.textContent = !q ? "那天手上還沒有 " + sym + "，日期或代號再看一下。" : v > 0 ? "那天手上 " + shares(q) + " 股，等於每股 " + CUR[us() ? "USD" : "TWD"] + fmt(v / q, 2) + (us() && usd ? "，約 NT$" + fmt(v * usd) : "") + "。" : "那天手上 " + shares(q) + " 股。";
    };
    chips.append(...held.map((x)=> on(h("button", { type: "button", class: "m-chip", text: x.symbol }), ()=>{ sym = x.symbol; draw(); })));
    const f = field("實際收到", amount, " "); f.querySelector("small").replaceWith(unit);
    makeForm(d ? "修改這筆股息" : "股息", [held.length > 1 ? chips : null, card(field("入帳日", date), f, hint), note("錢進到帳戶以後，下次更新餘額就會算到，這裡不會重複加。")], "儲存", async (err)=>{
      const v = read(amount, { above: 0 });
      if(v === undefined || !date.value || (us() && !usd)) return "bad";
      const row = { paid_on: date.value, symbol: sym, amount: v, total: !us() ? v : d && d.symbol === sym && Number(d.amount) === v ? Number(d.total) : Math.round(v * usd * 100) / 100 };
      return commit(d ? sb.from("money_dividends").update(row).eq("id", d.id) : sb.from("money_dividends").insert(row), d ? "改好了" : "股息記好了", err);
    }, d ? { text: "刪除這筆股息", job: ()=> sb.from("money_dividends").delete().eq("id", d.id), done: "刪除了" } : null);
    amount.addEventListener("input", draw); date.addEventListener("change", draw); draw();
  }

  function instForm(i){
    const b = M.book, cards = b.accounts.filter((a)=> a.kind === "card");
    const name = input({ value: i ? i.name : "", maxlength: "40", placeholder: "買了什麼" }), total = numIn(i ? i.total : ""), periods = numIn(i ? i.periods : "", { inputmode: "numeric" });
    const date = h("input", { type: "date", value: i ? i.start_month : today(), required: "" }), hint = note("", "m-foot");
    const acct = h("select", null, cards.map((a)=> h("option", { value: a.id, text: a.name, selected: i && i.account_id === a.id ? "" : null })).concat(h("option", { value: "", text: "不是刷卡", selected: i && !i.account_id ? "" : null })));
    name.addEventListener("input", ()=> name.removeAttribute("aria-invalid"));
    const draft = ()=>{ const t = C.parseAmount(total.value), n = C.parseAmount(periods.value); return t > 0 && Number.isInteger(n) && n >= 2 && n <= 360 && date.value ? { total: t, periods: n, start_month: date.value.slice(0, 7) + "-01" } : null; };
    const draw = ()=>{
      const x = draft();
      if(!x){ hint.textContent = "填好以後，這裡會算出每期多少、哪個月繳完。"; return; }
      const left = C.instLeft(x, b.now);
      hint.textContent = "每期 " + fmt(C.instPay(x), Number.isInteger(C.instPay(x)) ? 0 : 2) + "，" + mName(C.instEnd(x), true) + "繳完" + (left ? "。下個月起還要繳 " + fmt(left) + "。" : "，都繳完了。");
    };
    makeForm(i ? "修改分期" : "分期付款", [card(field("名稱", name), field("總金額", total, "台幣，含手續費"), field("分幾期", periods), field("第一期扣款日", date, "只看是哪個月"), cards.length ? field("刷哪張卡", acct) : null, hint),
      note("每個月的預測會自動扣掉這一期，卡片被分期佔住的額度也會跟著減少。")], "儲存", async (err)=>{
      const n = needText(name), t = read(total, { above: 0 }), k = read(periods, { above: 0 }), x = draft();
      if(t !== undefined && k !== undefined && !x){ periods.setAttribute("aria-invalid", "true"); err.textContent = "期數要填 2 到 360 的整數。"; return "bad"; }
      if(n === undefined || t === undefined || k === undefined) return "bad";
      const v = Object.assign(x, { name: n, account_id: cards.length && acct.value ? acct.value : null });
      return commit(i ? sb.from("money_installments").update(v).eq("id", i.id) : sb.from("money_installments").insert(v), i ? "改好了" : "分期記好了", err);
    }, i ? { text: "刪除這筆分期", job: ()=> sb.from("money_installments").delete().eq("id", i.id), done: "刪除了" } : null);
    [total, periods].forEach((el)=> el.addEventListener("input", draw)); date.addEventListener("change", draw); draw();
  }

  function goalForm(){
    const g = M.book.goal;
    let on_ = g ? g.on : "total";
    const name = input({ value: g && g.name ? g.name : "", maxlength: "40", placeholder: "可以不填" }), amount = numIn(g ? g.amount : ""), box = h("div");
    const draw = ()=> box.replaceChildren(seg("看哪個數字", [["total", "總資產"], ["cash", "只看存款"]], on_, (v)=>{ on_ = v; draw(); }));
    makeForm("目標", [box, card(field("名稱", name), field("金額", amount, "台幣"))], "儲存", async (err)=>{
      const v = read(amount, { above: 0 });
      if(v === undefined) return "bad";
      return commit(sb.from("money_settings").upsert({ goal: v, goal_name: name.value.trim() || null, goal_on: on_ }, { onConflict: "user_id" }), "目標設好了", err);
    }, g ? { text: "拿掉這個目標", job: ()=> sb.from("money_settings").upsert({ goal: null, goal_name: null }, { onConflict: "user_id" }), done: "拿掉了" } : null);
    draw();
  }

  // 分帳：每個群組還沒結清的應收應付，可以選哪些群組要算
  const curSign = (c)=>{ const x = typeof CURRENCIES !== "undefined" && CURRENCIES.find((y)=> y.code === c); return CUR[c] || (x ? x.symbol : c + " "); };
  function splitForm(){
    const b = M.book, groups = new Map(), checks = new Map();
    b.split.forEach((s)=>{ if(!groups.has(s.group_id)) groups.set(s.group_id, []); groups.get(s.group_id).push(s); });
    makeForm("分帳", [...groups].map(([id, rows])=>{
      const c = h("input", { type: "checkbox", checked: b.split_off.includes(id) ? null : "" }); checks.set(id, c);
      return card(head(rows[0].name), list(rows.map((s)=>{ const n = Number(s.balance), r = C.rate(b.prices, s.currency); return row({ text: n > 0 ? "別人欠我" : "我欠別人" }, { value: curSign(s.currency) + money(Math.abs(n)), sub: s.currency === "TWD" ? null : r == null ? "還沒有匯率，先不算" : "約 NT$" + money(Math.abs(n * r)) }); })),
        h("label", { class: "m-check m-foot" }, c, h("span", { text: "算進總資產" })));
    }).concat(note("數字直接從分帳讀，那邊記了還款，這裡就會跟著變。")), "儲存", async (err)=> commit(sb.from("money_settings").upsert({ split_off: [...checks].filter(([, c])=> !c.checked).map(([id])=> id) }, { onConflict: "user_id" }), "改好了", err));
  }

  function itemForm(i){
    let kind = i ? i.kind : "lent";
    const name = input({ value: i ? i.name : "", maxlength: "60", placeholder: "誰、什麼事" }), amount = numIn(i ? i.amount : ""), box = h("div");
    const draw = ()=> box.replaceChildren(h("div", { class: "m-chips" }, [["lent", "別人欠我"], ["owe", "我欠別人"], ["out", "快要付的"], ["in", "快要收的"]].map(([v, text])=> on(h("button", { type: "button", class: "m-chip", "aria-pressed": String(v === kind), text }), ()=>{ kind = v; draw(); }))));
    name.addEventListener("input", ()=> name.removeAttribute("aria-invalid"));
    makeForm(i ? "修改這一筆" : "欠款或待付", [box, card(field("名稱", name), field("金額", amount, "台幣")), note("會算進總資產和結存。結清以後刪掉就好。")], "儲存", async (err)=>{
      const n = needText(name), a = read(amount, { above: 0 });
      if(n === undefined || a === undefined) return "bad";
      const v = { kind, name: n, amount: a };
      return commit(i ? sb.from("money_items").update(v).eq("id", i.id) : sb.from("money_items").insert(v), "記好了", err);
    }, i ? { text: "已經結清，刪除", job: ()=> sb.from("money_items").delete().eq("id", i.id), done: "刪除了" } : null);
    draw();
  }

  function monthForm(m){
    const b = M.book, month = C.ym(m.month), now = nowYm(), f = forecast(), x = f.find((r)=> r.month === month), due = Math.round(C.instsAt(b.installments, month).reduce((a, e)=> a + e.pay, 0) * 100) / 100, after = b.months.filter((r)=> C.ym(r.month) > month);
    const base = { salary: numIn(m.salary || 0), living: numIn(m.living || 0), invest: numIn(m.invest || 0) };
    const actual = numIn(m.actual == null ? "" : m.actual, { placeholder: "還沒記" }), rows = [], box = h("div");
    const addItem = (e)=>{
      let plus = e ? Number(e.a) > 0 : false;
      const n = input({ value: e ? e.n : "", maxlength: "40", placeholder: "名稱", "aria-label": "名稱" }), a = numIn(e ? Math.abs(Number(e.a)) : "", { placeholder: "金額", "aria-label": "金額" });
      const flip = on(h("button", { type: "button", class: "m-flip" }), ()=>{ plus = !plus; draw(); });
      const draw = ()=>{ flip.textContent = plus ? "收入" : "花費"; flip.setAttribute("aria-pressed", String(plus)); flip.setAttribute("aria-label", (plus ? "收入" : "花費") + "，按一下切換"); };
      const r = { n, a, sign: ()=> plus ? 1 : -1 }; draw(); rows.push(r);
      r.el = h("div", { class: "m-it" }, flip, n, on(h("button", { type: "button", class: "m-x", "aria-label": "拿掉" }, ico("x")), ()=>{ rows.splice(rows.indexOf(r), 1); r.el.remove(); }), a);
      box.append(r.el);
      return r;
    };
    (m.items || []).forEach(addItem);
    const same = h("input", { type: "checkbox" });
    makeForm(mName(month, true), [
      card(field("薪水", base.salary), field("生活費", base.living), field("定期定額", base.invest), after.length ? h("label", { class: "m-check m-foot" }, same, h("span", { text: "改過的這幾項，之後每個月也一樣" })) : null),
      card(head("其他收入和花費", btn("m-link", "加一項", ()=> addItem().n.focus(), "plus")), box, note("只算在這個月。" + (due ? "這個月的分期 " + money(due) + " 會自動扣，不用加在這裡。" : ""), "m-foot")),
      month <= now ? card(field("實際結存", actual, "存款扣掉卡費，沒有就空著")) : null
    ], "儲存", async (err)=>{
      const v = {}; let bad = false;
      Object.entries(base).forEach(([k, el])=>{ const n = read(el, { empty: 0, min: 0 }); if(n === undefined) bad = true; v[k] = n; });
      v.items = rows.filter((r)=> r.n.value.trim() || r.a.value.trim()).map((r)=>{ const a = read(r.a, { above: 0 }), n = r.n.value.trim() || (r.sign() > 0 ? "其他收入" : "其他花費"); if(a === undefined) bad = true; return { n, a: r.sign() * a }; });
      v.actual = month <= now ? read(actual, { empty: null }) : m.actual == null ? null : m.actual;
      if(bad || v.actual === undefined) return "bad";
      const changed = ["salary", "living", "invest"].filter((k)=> Number(m[k] || 0) !== v[k]);
      // 預估：有實際以後就固定下來，之後改了哪一項就只加減那一項；還沒有實際、內容又改了，就重新從上個月算
      const moved = changed.length || JSON.stringify((m.items || []).map((e)=> [e.n, Number(e.a)])) !== JSON.stringify(v.items.map((e)=> [e.n, e.a]));
      const cents = (n)=> Math.round(n * 100) / 100;
      if(m.planned != null && !(moved && v.actual == null)){ v.planned = cents(Number(m.planned) + (moved ? C.flow(v) - C.flow(m) : 0)); v.inst = m.inst == null ? null : Number(m.inst); }
      else if(v.actual != null){ v.planned = cents((x && x.prev != null ? x.prev : 0) + C.flow(v) - due); v.inst = due || null; }
      else{ v.planned = null; v.inst = null; }
      v.month = month + "-01";
      const job = async ()=>{
        if(same.checked && changed.length){
          const r = await sb.from("money_months").upsert(after.map((r)=> Object.assign({ month: r.month }, Object.fromEntries(changed.map((k)=> [k, v[k]])))), { onConflict: "user_id,month" });
          if(r.error) return r;
        }
        return sb.from("money_months").upsert(v, { onConflict: "user_id,month" });
      };
      M.sel = month;
      return commit(job(), same.checked && changed.length ? mName(month) + "和之後的月份都改好了" : mName(month) + "改好了", err);
    });
  }

  function accountForm(a, kind){
    const isCard = (a ? a.kind : kind) === "card";
    const name = input({ value: a ? a.name : "", maxlength: "40" }), amount = numIn(a ? a.amount : ""), limit = numIn(a && a.card_limit != null ? a.card_limit : ""), inst = numIn(a ? a.installment_left : 0);
    const cur = h("select", null, [["TWD", "台幣"], ["USD", "美元"], ["JPY", "日圓"]].map(([v, text])=> h("option", { value: v, text, selected: a && a.currency === v ? "" : null })));
    name.addEventListener("input", ()=> name.removeAttribute("aria-invalid"));
    makeForm(a ? a.name : isCard ? "新增信用卡" : "新增帳戶", [card(...[field("名稱", name)].concat(isCard
      ? [field("總額度", limit), field("剩餘額度", amount, "App 上看到的"), Number(a && a.installment_left) ? field("另外佔住的額度", inst, "不算進還沒繳的卡費") : null]
      : [field("幣別", cur), field("現在有多少", amount)]))], "儲存", async (err)=>{
      const v = { kind: isCard ? "card" : "cash", name: needText(name), amount: read(amount, { empty: 0 }), updated_at: new Date().toISOString() };
      if(isCard){ v.card_limit = read(limit, { above: 0 }); v.installment_left = read(inst, { empty: 0, min: 0 }); } else v.currency = cur.value;
      if(Object.values(v).includes(undefined)) return "bad";
      if(!a) v.sort = Math.max(0, ...M.book.accounts.map((x)=> x.sort)) + 1;
      return commit(a ? sb.from("money_accounts").update(v).eq("id", a.id) : sb.from("money_accounts").insert(v), a ? "改好了" : "加好了", err);
    }, a ? { text: isCard ? "刪除這張卡" : "刪除這個帳戶", job: ()=> sb.from("money_accounts").delete().eq("id", a.id), done: "刪除了" } : null, isCard ? "分期到「新增」的「分期付款」記，佔住的額度會自動算。" : null);
  }

  function priceForm(x){
    const p = numIn(x.price);
    makeForm(x.symbol + " 現價", [card(field("每股價格", p, "美元"))], "儲存", async (err)=>{
      const v = read(p, { above: 0 });
      if(v === undefined) return "bad";
      return commit(sb.from("money_prices").upsert({ symbol: x.symbol, price: v, price_date: today(), auto: false, updated_at: new Date().toISOString() }, { onConflict: "symbol" }), "現價更新了", err);
    });
  }
  function returnForm(){
    const el = numIn(Number((Number(M.book.annual_return) * 100).toFixed(2)));
    makeForm("股票每年報酬率", [card(field("每年", el, "%，虧損可以填負的")), note("只用來推估之後的股票，不影響現在的現值。")], "儲存", async (err)=>{
      const v = read(el, { min: -90 });
      if(v === undefined || v > 200){ el.setAttribute("aria-invalid", "true"); return "bad"; }
      return commit(sb.from("money_settings").upsert({ annual_return: v / 100 }, { onConflict: "user_id" }), "改好了", err);
    });
  }

  let rz = 0, lastW = window.innerWidth;
  window.addEventListener("resize", ()=>{ if(window.innerWidth === lastW) return; lastW = window.innerWidth; clearTimeout(rz); rz = setTimeout(()=>{ if(M.book && !M.form) render(); }, 150); });
  start().catch(fail);
})();
