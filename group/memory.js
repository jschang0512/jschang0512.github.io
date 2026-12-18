/* memory.js — 旅行回憶（/group/memory.html?t=行程代號）
   用行程的出發日和回程日，自動把 Splitbill 那幾天的帳抓進來（trip_memory）：花了多少、每天去哪花什麼、誰付最多。
   行前先付的機票、住宿日期在外面，列在最下面，按「加入」就算進來（trip_memory_mark，大家看到的一樣）。
   金額只有群組成員讀得到；顯示的文字一律用 textContent。 */
(function(){
  const SB_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
  const SB_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const { h, ico, avatar, dayLabel } = window.GPoll;
  const T = (k, v)=> (typeof t === "function" ? t(k, v) : k);
  const $ = (id)=> document.getElementById(id);
  const main = $("main"), slug = new URLSearchParams(location.search).get("t") || "";
  const DAY = 86400000;
  let sb = null, D = null, listOpen = false;

  function fail(key){ main.setAttribute("aria-busy", "false"); main.replaceChildren(h("div", { class: "p-empty" }, h("p", { text: T(key) }), h("a", { class: "btn secondary small", href: "/group/index.html", text: T("group.home") }))); }
  function say(text){ const el = $("saved"); el.textContent = text; el.classList.add("is-on"); clearTimeout(say.t); say.t = setTimeout(()=>{ el.textContent = ""; el.classList.remove("is-on"); }, 2400); }
  const cur = (code)=> (typeof CURRENCIES !== "undefined" ? CURRENCIES : []).find((x)=> x.code === code);
  const money = (n, code)=>{ const c = cur(code), v = c && c.decimals === 0 ? Math.round(n) : n; return (c ? c.symbol : code + " ") + (typeof formatAmt === "function" ? formatAmt(v) : String(v)); };
  const person = (id)=> D.members.find((m)=> m.id === id) || { name: "?" };
  const cat = (key)=> (typeof CATEGORY_MAP !== "undefined" && (CATEGORY_MAP[key] || CATEGORY_MAP.general)) || { name: key || "", color: "#868E96" };
  const utc = (iso)=> Date.parse(iso + "T00:00:00Z");
  // 行程裡的文字可能帶 HTML（粗體、連結）：只留文字
  const plain = (s)=> s ? new DOMParser().parseFromString(s, "text/html").body.textContent.trim() : "";
  // 各幣別分開加，不換算；筆數多的幣別在前
  function sums(list){
    const m = new Map();
    list.forEach((e)=>{ const x = m.get(e.cur) || { cur: e.cur, sum: 0, n: 0 }; x.sum += Number(e.amount) || 0; x.n++; m.set(e.cur, x); });
    return [...m.values()].sort((a, b)=> b.n - a.n);
  }
  const sumText = (list)=> sums(list).map((x)=> money(x.sum, x.cur)).join(" ＋ ");
  function perMember(list, field, code){
    const m = new Map();
    list.filter((e)=> e.cur === code).forEach((e)=> (Array.isArray(e[field]) ? e[field] : []).forEach((p)=> m.set(p.member_id, (m.get(p.member_id) || 0) + (Number(p.amount) || 0))));
    return [...m].map(([id, v])=> ({ id, v })).filter((x)=> x.v > 0).sort((a, b)=> b.v - a.v);
  }

  async function start(){
    if(!window.supabase){ fail("group.loadFailed"); return; }
    sb = window.supabase.createClient(SB_URL, SB_KEY);
    const { data } = await sb.auth.getSession();
    if(!data || !data.session){
      try{ localStorage.setItem("splitbill-post-login-redirect", "../group/memory.html" + location.search.replace(/[^?&=\w-]/g, "")); }catch(e){}
      location.replace("/group/index.html"); return;
    }
    await load();
  }
  async function load(){
    const { data, error } = await sb.rpc("trip_memory", { p_slug: slug });
    if(error){ if(D) say(T("group.loadFailed")); else if(window.sbNet && sbNet.lost()) sbNet.screen(); else fail("group.loadFailed"); return; }
    window.sbRefresh = load;
    if(!data){ fail("mem.none"); return; }
    D = data;
    main.setAttribute("aria-busy", "false");
    render();
  }

  const bar = (share, color)=> h("span", { class: "mm-bar", "aria-hidden": "true" }, h("i", { style: "width:" + Math.max(2, Math.round(share * 100)) + "%" + (color ? ";background:" + color : "") }));
  const section = (key, ...kids)=> h("section", { class: "mm-sec" }, h("h2", { class: "sbs-label", text: T(key) }), ...kids);
  const expenseHref = (e)=> "/splitbill/currency.html?c=" + encodeURIComponent(e.cur) + "&openExpense=" + encodeURIComponent(e.id);
  const expenseRow = (e, side)=> h("li", { class: "mm-exp" }, h("a", { href: expenseHref(e) }, h("span", { class: "mm-exp-t", text: e.title || cat(e.cat).name }), h("b", { text: money(Number(e.amount) || 0, e.cur) })), side || null);

  function render(){
    const list = D.expenses.filter((e)=> e.in), n = Math.round((utc(D.end) - utc(D.start)) / DAY) + 1;
    const total = sums(list), top = total[0] && total[0].cur;
    document.title = D.title + " · " + T("mem.title");
    const year = D.start.slice(0, 4);
    const hero = h("div", { class: "mm-hero" }, h("p", { class: "mm-q", text: D.title }),
      h("p", { class: "mm-when", text: year + "/" + dayLabel(D.start) + " – " + dayLabel(D.end) + " · " + T("mem.days", { n }) }),
      /^\/trip\//.test(D.path || "") ? h("a", { class: "mm-open", href: D.path, text: T("group.openTrip") + " ›" }) : null);
    const out = [hero];
    if(list.length){
      out.push(h("div", { class: "sbs-list mm-total" }, h("span", { class: "mm-k", text: T("mem.total") }),
        total.map((x)=> h("b", { class: "mm-n", text: money(x.sum, x.cur) })),
        h("span", { class: "mm-k", text: T("mem.nExp", { n: list.length }) + mineText(list, total) })));
      out.push(highlights(list, top, total.length > 1));
    } else out.push(h("div", { class: "p-empty" }, h("p", { class: "p-empty-t", text: T("mem.noExpTitle") }), h("p", { text: T("mem.noExpText") })));
    out.push(days(list, n, top));
    if(list.length){ out.push(people(list, top, total.length > 1)); out.push(cats(list, top, total.length > 1)); }
    out.push(manage(list));
    main.replaceChildren(...out.filter(Boolean));
  }
  function mineText(list, total){
    const mine = total.map((x)=>{ const me = perMember(list, "shares", x.cur).find((p)=> p.id === D.me); return me ? money(me.v, x.cur) : null; }).filter(Boolean);
    return mine.length ? " · " + T("mem.yours", { amount: mine.join(" ＋ ") }) : "";
  }
  function highlights(list, code){
    const same = list.filter((e)=> e.cur === code), big = same.slice().sort((a, b)=> b.amount - a.amount)[0];
    const payer = perMember(list, "payers", code)[0];
    const byDay = new Map(); same.filter((e)=> e.d >= D.start && e.d <= D.end).forEach((e)=> byDay.set(e.d, (byDay.get(e.d) || 0) + Number(e.amount)));
    const day = [...byDay].sort((a, b)=> b[1] - a[1])[0];
    const card = (icon, color, key, name, val)=> h("li", null, h("span", { class: "sbs-ico", "data-c": color, "aria-hidden": "true" }, ico(icon)), h("span", { class: "mm-hl" }, h("small", { text: T(key) }), h("b", { text: name })), h("span", { class: "mm-v", text: val }));
    return h("ul", { class: "sbs-list mm-hls" }, payer ? card("wallet", "green", "mem.topPayer", person(payer.id).name, money(payer.v, code)) : null,
      big ? card("receipt", "orange", "mem.biggest", big.title || cat(big.cat).name, money(Number(big.amount), code)) : null,
      day && byDay.size > 1 ? card("calendar", "blue", "mem.topDay", dayLabel(day[0]), money(day[1], code)) : null);
  }
  // 每一天：行程的主題＋那天的帳；行前、回來後加進來的各自一列
  function days(list, n, code){
    const rows = [], iso = (i)=> new Date(utc(D.start) + i * DAY).toISOString().slice(0, 10);
    const val = (es)=> es.filter((e)=> e.cur === code).reduce((a, e)=> a + Number(e.amount), 0);
    const groups = [];
    const before = list.filter((e)=> e.d < D.start), after = list.filter((e)=> e.d > D.end);
    if(before.length) groups.push({ label: T("mem.before"), theme: "", es: before });
    for(let i = 0; i < Math.min(n, 60); i++){
      const d = iso(i), p = D.days[i] || {};
      groups.push({ label: T("mem.dayN", { n: i + 1 }) + " · " + dayLabel(d), theme: plain(p.theme) || plain(p.route), es: list.filter((e)=> e.d === d) });
    }
    if(after.length) groups.push({ label: T("mem.after"), theme: "", es: after });
    const max = Math.max(1, ...groups.map((g)=> val(g.es)));
    groups.forEach((g)=>{
      if(!g.theme && !g.es.length) return;
      const head = [h("span", { class: "mm-day-l" }, h("small", { text: g.label }), g.theme ? h("b", { text: g.theme }) : null), g.es.length ? h("span", { class: "mm-v", text: sumText(g.es) }) : null];
      rows.push(h("li", { class: "mm-day" }, g.es.length
        ? h("details", null, h("summary", null, ...head, code && val(g.es) ? bar(val(g.es) / max) : null), h("ul", { class: "mm-exps" }, g.es.map((e)=> expenseRow(e))))
        : h("div", { class: "mm-day-plain" }, ...head)));
    });
    return rows.length ? section("mem.daily", h("ol", { class: "sbs-list mm-days" }, rows)) : null;
  }
  const only = (many, code)=> many ? h("p", { class: "mm-note", text: T("mem.onlyCur", { c: code }) }) : null;
  function people(list, code, many){
    const paid = perMember(list, "payers", code), cost = new Map(perMember(list, "shares", code).map((x)=> [x.id, x.v]));
    const ids = [...new Set(paid.map((x)=> x.id).concat([...cost.keys()]))], pm = new Map(paid.map((x)=> [x.id, x.v]));
    const max = Math.max(1, ...ids.map((id)=> pm.get(id) || 0));
    return section("mem.people", only(many, code), h("ul", { class: "sbs-list mm-people" }, ids.map((id)=> h("li", null, avatar(person(id)),
      h("span", { class: "mm-p" }, h("span", { class: "mm-p-h" }, h("b", { text: person(id).name }), h("span", { class: "mm-v", text: T("mem.paid", { amount: money(pm.get(id) || 0, code) }) })),
        pm.get(id) ? bar(pm.get(id) / max) : null, h("small", { text: T("mem.cost", { amount: money(cost.get(id) || 0, code) }) }))))));
  }
  function cats(list, code, many){
    const m = new Map(); list.filter((e)=> e.cur === code).forEach((e)=>{ const k = cat(e.cat).type || "general"; m.set(k, (m.get(k) || 0) + Number(e.amount)); });
    const rows = [...m].sort((a, b)=> b[1] - a[1]), sum = rows.reduce((a, x)=> a + x[1], 0) || 1;
    return section("mem.cats", only(many, code), h("ul", { class: "sbs-list mm-cats" }, rows.map(([k, v])=> h("li", null, h("span", { class: "mm-p-h" }, h("b", { text: cat(k).name }), h("span", { class: "mm-v", text: money(v, code) + " · " + Math.round(v / sum * 100) + "%" })), bar(v / rows[0][1], cat(k).color)))));
  }
  function manage(list){
    const near = D.expenses.filter((e)=> !e.in);
    if(!near.length && !list.length) return null;
    const mark = (e, on)=>{
      const b = h("button", { type: "button", class: "sbs-btn", "aria-label": T(on ? "mem.add" : "mem.takeOut") + "：" + (e.title || ""), text: T(on ? "mem.add" : "mem.takeOut") });
      b.addEventListener("click", async ()=>{
        b.disabled = true;
        const { data, error } = await sb.rpc("trip_memory_mark", { p_slug: slug, p_expense: e.id, p_in: on });
        if(error || data !== "OK"){ b.disabled = false; say(T("poll.saveFailed")); return; }
        say(T(on ? "mem.addedSaid" : "mem.outSaid"));
        await load();
      });
      return h("li", { class: "mm-exp is-edit" }, h("span", { class: "mm-exp-t" }, h("span", { text: e.title || cat(e.cat).name }), h("small", { text: dayLabel(e.d) + " · " + money(Number(e.amount) || 0, e.cur) })), b);
    };
    const det = h("details", { class: "mm-manage" }, h("summary", { class: "sbs-label", text: T("mem.manage") }),
      h("p", { class: "mm-note", text: T("mem.manageHint") }),
      near.length ? [h("h3", { class: "mm-h3", text: T("mem.near") }), h("ul", { class: "sbs-list" }, near.map((e)=> mark(e, true)))] : null,
      list.length ? [h("h3", { class: "mm-h3", text: T("mem.inTrip", { n: list.length }) }), h("ul", { class: "sbs-list" }, list.map((e)=> mark(e, false)))] : null);
    det.open = listOpen;
    det.addEventListener("toggle", ()=>{ listOpen = det.open; });
    return det;
  }

  document.addEventListener("splitbill-lang-changed", ()=>{ if(D) render(); });
  start().catch(()=> fail("group.loadFailed"));
})();
