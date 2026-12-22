/* salary.js — /salary/ 的畫面。讀和算在 calc.js，讀寫 Excel 在 xlsx.js。
   貼上的內容不存，關掉就沒了；每個人自己填的基本資料只記在自己的瀏覽器（localStorage "salary-info"），可以按「清掉」。
   這個檔案是公開的：姓名、員編、時薪都不能寫進來。空白薪資單在加密的 vault.json 裡，輸入密碼才解得開（lock.js）；單位、職稱、時薪、獎勵金照表單上的，頁面不提供修改（使用者指定）。 */
(function(){
  "use strict";
  const C = window.SalaryCalc, X = window.SalaryXlsx, KEY = "salary-info";
  const $ = (id)=> document.getElementById(id);
  const S = { form: null, me: null, roster: [], hr: [], ym: "", edits: {}, open: "", book: null, sure: false, lis: new Map(), marks: [] };

  /* ---------- 小工具 ---------- */
  function h(tag, props, ...kids){
    const el = document.createElement(tag);
    for(const k in props || {}){ const v = props[k]; if(v === null || v === undefined || v === false) continue; if(k === "class") el.className = v; else if(k === "text") el.textContent = v; else if(k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v); }
    for(const k of kids.flat()) if(k !== null && k !== undefined && k !== false) el.append(k);
    return el;
  }
  const fmt = (n)=> Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const today = ()=>{ const d = new Date(), p = (n)=> String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
  const monthName = (ym)=> Number(ym.slice(5)) + " 月";
  let sayT = 0;
  function say(text, bad){ const el = $("say"); el.textContent = text; el.classList.toggle("is-bad", !!bad); el.classList.add("is-on"); clearTimeout(sayT); sayT = setTimeout(()=> el.classList.remove("is-on"), 4500); }

  /* ---------- 表單和基本資料 ---------- */
  // 每個人自己填的只有這三樣
  const ME = [["name", "姓名（必填）"], ["no", "員編"], ["job", "工作內容"]], fresh = ()=> ({ name: "", no: "", job: "處方調劑" });
  const info = ()=> Object.fromEntries(ME.map(([k])=> [k, S.me[k].trim()]));
  function keepMe(){ try{ localStorage.setItem(KEY, JSON.stringify(S.me)); return true; }catch(e){ return false; } }

  /* ---------- 左邊：基本資料和兩段貼上。填好、貼好都不收起來，隨時能改（使用者指定） ---------- */
  const link = (text, onclick)=> h("button", { type: "button", class: "link", text, onclick });
  function askMe(){ const n = $("me-name"); n.setAttribute("aria-invalid", "true"); n.focus(); say("還沒填姓名。", true); }
  function meBox(){
    const f = S.form && S.form.info, inps = {};
    let warned = false;
    const fields = ME.map(([k, label])=>{
      const inp = inps[k] = h("input", { id: "me-" + k, type: "text", value: S.me[k], autocomplete: "off", "aria-required": k === "name" ? "true" : null, oninput: ()=>{ S.me[k] = inp.value; inp.removeAttribute("aria-invalid"); if(!keepMe() && !warned){ warned = true; say("這個瀏覽器不讓網頁記東西，下次要再填一次。"); } } });
      return h("div", { class: k === "job" ? "f wide" : "f" }, h("label", { for: "me-" + k, text: label }), inp);
    });
    return h("div", { class: "src" },
      h("div", { class: "src-h" }, h("h2", { text: "基本資料" }), link("清掉", ()=>{ try{ localStorage.removeItem(KEY); }catch(e){} S.me = fresh(); for(const k in inps) inps[k].value = S.me[k]; say("已經從這個瀏覽器清掉。"); inps.name.focus(); })),
      h("div", { class: "me" }, fields,
        f ? h("p", { class: "fixed" }, h("span", { text: f.unit + "（" + f.code + "），" + f.title }), h("span", { text: "時薪 " + fmt(f.wage) + "，獎勵金 " + fmt(f.bonus1) + " + " + fmt(f.bonus2) })) : null));
  }

  const PASTE = {
    roster: { title: "排班表", hint: "從排班表複製這個月的班，整段貼上", ex: "12/01（二）　夜診/假日　發1　18:00–22:00" },
    hr: { title: "人資系統打卡紀錄", hint: "在人資系統的出勤頁全選複製，整段貼上", ex: "115/12/01(二)　…　1745,2204" }
  };
  const count = (kind)=>{ const list = S[kind], by = {}; for(const x of list) by[x.iso.slice(0, 7)] = (by[x.iso.slice(0, 7)] || 0) + (kind === "hr" ? 1 : x.ranges.length ? 1 : 0); return Object.keys(by).sort().map((ym)=> monthName(ym) + " " + by[ym] + (kind === "hr" ? " 天" : " 個班")).join("、"); };
  const parse = (kind, text)=> kind === "hr" ? C.parseHR(text) : C.parseRoster(text, S.hr.length ? +S.hr[0].iso.slice(0, 4) : new Date().getFullYear());
  const shiftsOf = ()=> new Map(S.roster.map((x)=> [x.iso, C.rangeText(x.ranges)]));
  const BOX = {}, wait = {};
  // 照格子裡現在的文字重算；whole：整段換掉的（貼上、清掉），不是打字改一點
  function read(kind, whole){
    clearTimeout(wait[kind]); wait[kind] = 0;
    const { box, note, wipe } = BOX[kind], text = box.value, was = shiftsOf();
    S[kind] = parse(kind, text); S.sure = false;
    if(kind === "roster"){
      // 班變了的那幾天，之前手動改的不算數；其他天的留著
      const now = shiftsOf(), gone = Object.keys(S.edits).filter((iso)=> !text.trim() || was.get(iso) !== now.get(iso));
      for(const iso of gone) delete S.edits[iso];
      if(gone.length && text.trim()) say("班表改了，" + gone.map((iso)=> Number(iso.slice(8)) + " 日").join("、") + "手動改的已經還原。");
    }
    const list = C.months(S.roster, S.hr), got = S[kind].length > 0;
    if(!list.includes(S.ym) || (whole && got && kind === "roster")) S.ym = got ? S[kind][0].iso.slice(0, 7) : list[list.length - 1] || "";
    note.textContent = got ? "讀到 " + count(kind) : text.trim() ? "讀不到日期，請確認貼的是" + PASTE[kind].title + "。" : PASTE[kind].hint;
    note.classList.toggle("is-bad", !got && !!text.trim()); wipe.hidden = !text; BOX[kind].len = text.length;
    drawMonth();
  }
  function put(kind, text){ const { box } = BOX[kind]; box.value = text; box.scrollTop = 0; read(kind, true); }
  const settle = ()=>{ for(const k in wait) if(wait[k]) read(k, false); };   // 剛打完還沒重算的先算
  function pasteBox(kind){
    const p = PASTE[kind], moved = (to)=> say("這段是" + PASTE[to].title + "，已經放到對的地方。");
    const box = h("textarea", { id: "box-" + kind, rows: "4", placeholder: p.ex, "aria-describedby": "note-" + kind, autocomplete: "off", spellcheck: "false",
      // 整段貼上就換掉原本的，不會跟舊的疊在一起；只貼一小段就照平常插進去
      onpaste: (e)=>{
        const text = e.clipboardData ? e.clipboardData.getData("text/plain") : "", to = C.guessType(text);
        if(!to || parse(to, text).length < 2) return;
        e.preventDefault(); put(to, text); if(to !== kind) moved(to);
      },
      oninput: ()=>{
        const text = box.value, big = text.length - BOX[kind].len > 20, to = big && !S[kind].length ? C.guessType(text) : "";
        if(to && to !== kind){ put(kind, ""); put(to, text); moved(to); return; }   // 有些手機鍵盤貼上時不會說是貼上
        if(big){ read(kind, true); return; }
        clearTimeout(wait[kind]); wait[kind] = setTimeout(()=> read(kind, false), 400);
      } });
    const note = h("p", { class: "hint", id: "note-" + kind, "aria-live": "polite", text: p.hint }), wipe = link("清掉", ()=>{ put(kind, ""); box.focus(); });
    wipe.hidden = true; BOX[kind] = { box, note, wipe, len: 0 };
    return h("div", { class: "src" }, h("div", { class: "src-h" }, h("h2", null, h("label", { for: "box-" + kind, text: p.title })), wipe), note, box);
  }
  function drawInputs(){
    $("ins").replaceChildren(meBox(), pasteBox("roster"), pasteBox("hr"),
      h("p", { class: "priv", text: "全部在這台裝置上算，不會上傳。貼上的班表和打卡關掉就沒了。" }));
  }

  /* ---------- 右邊：每一天 ---------- */
  const KIND = [["W", "工作日"], ["T", "T 休息日"], ["O", "O 例假日"], ["H", "H 國定假日"]], NAME = { T: "休息日", O: "例假日", H: "國定假日" };
  const RATE = [["g", "1.34"], ["h", "1.67"], ["i", "2.67"], ["j", "2"]];
  const setDay = (iso, set)=>{ S.edits[iso] = Object.assign({}, S.edits[iso], set); S.sure = false; refresh(); };
  const lines = (list)=> list.map((r)=> h("span", { class: "rg", text: C.rangeText([r]) }));

  function paint(li, x){
    const k = x.k, off = x.kind !== "W", more = RATE.filter(([c])=> k[c] > 0).map(([c, r])=> h("small", { class: "ot" }, fmt(k[c]), h("i", { text: " 小時 " }), "×" + r));
    const bad = x.notes.some((n)=> n.level === "bad"), est = x.state === "plan";
    li.className = "day k-" + x.kind + (x.plan.length || x.act.length ? " has" : off ? " rest" : " none") + (x.w === 0 && x.d > 1 ? " wk" : "") + (bad ? " is-bad" : "");
    const mark = off ? h("b", { class: "mk", text: x.kind }) : null;
    const punch = x.punches.length ? "打卡 " + x.punches.map(C.clock).join("、") : est ? (S.book.hasHR ? "還沒打卡，先照班表" : "照班表") : "";
    li.querySelector(".day-b").replaceChildren(
      h("span", { class: "dt" }, h("b", { text: String(x.d) }), h("small", { text: C.WEEK[x.w] })),
      h("span", { class: "pl" }, mark, x.plan.length ? lines(x.plan) : off ? h("small", { text: x.fest || NAME[x.kind] }) : null, x.plan.length && x.place ? h("small", { text: x.place }) : null, x.job ? h("small", { text: x.job }) : null),
      h("span", { class: "ac" }, lines(x.act), punch ? h("small", { text: punch }) : null),
      h("span", { class: "hr" }, x.actH ? h("b", { text: fmt(x.actH) }) : null, more, x.rest && x.act.length ? h("small", { text: "休 " + x.rest + " 分" }) : null, x.edited ? h("small", { class: "ed", text: "改過" }) : null));
    li.querySelector(".day-n").replaceChildren(...x.notes.map((n)=> h("p", { class: "nt " + n.level }, h("span", { text: n.text }), n.fix ? h("button", { type: "button", class: "link", text: n.fix.text, onclick: ()=> setDay(x.iso, n.fix.set) }) : null)));
  }
  function editor(x){
    const err = h("p", { class: "err", role: "alert" });
    S.marks = [];
    const now = ()=> S.book.days.find((d)=> d.iso === x.iso);
    const field = (id, label, key)=>{
      const inp = h("input", { id: id + x.d, type: "text", value: C.rangeText(now()[key]), placeholder: "1800-2200", autocomplete: "off", inputmode: "text", oninput: ()=>{
        const list = C.parseRanges(inp.value), ok = !inp.value.trim() || list.length;
        inp.setAttribute("aria-invalid", String(!ok)); err.textContent = ok ? "" : "時段寫成 1800-2200，兩段中間用 / 隔開。";
        if(ok) setDay(x.iso, { [key]: list });
      } });
      return h("div", { class: "f" }, h("label", { for: id + x.d, text: label }), inp);
    };
    const jobField = ()=>{ const inp = h("input", { id: "jb" + x.d, type: "text", value: now().job, placeholder: S.me.job, autocomplete: "off", oninput: ()=> setDay(x.iso, { job: inp.value }) }); return h("div", { class: "f wide" }, h("label", { for: "jb" + x.d, text: "這天的工作內容（跟平常一樣就留白）" }), inp); };
    const seg = (label, opts, cur, pick)=>{
      const bs = opts.map(([v, t])=> h("button", { type: "button", text: t, onclick: ()=>{ pick(v); mark(); } }));
      const mark = ()=> bs.forEach((b, i)=> b.setAttribute("aria-pressed", String(opts[i][0] === cur())));
      mark(); S.marks.push(mark);
      return h("div", { class: "f wide" }, h("span", { class: "lb", text: label }), h("div", { class: "seg", role: "group", "aria-label": label }, bs));
    };
    return h("div", { class: "day-e" },
      seg("這天是", KIND, ()=> now().kind, (v)=> setDay(x.iso, { kind: v })),
      field("pl", "預排班表", "plan"), field("ac", "實際上班時段", "act"), jobField(),
      seg("扣掉的休息", [[0, "沒有"], [30, "30 分"], [60, "1 小時"], [90, "1.5 小時"]], ()=> now().rest, (v)=> setDay(x.iso, { rest: v })), err,
      h("div", { class: "e-act" }, h("button", { type: "button", class: "btn line", text: "還原這天", onclick: ()=>{ delete S.edits[x.iso]; S.sure = false; toggle(x.iso, true); refresh(); } }),
        h("button", { type: "button", class: "btn line", text: "收起來", onclick: ()=> toggle(x.iso, true) })));
  }
  function toggle(iso, focus){
    const was = S.open;
    if(was){ const li = S.lis.get(was); if(li){ li.querySelector(".day-e").remove(); li.classList.remove("is-open"); li.querySelector(".day-b").setAttribute("aria-expanded", "false"); if(focus) li.querySelector(".day-b").focus(); } }
    S.open = was === iso ? "" : iso;
    if(!S.open) return;
    const li = S.lis.get(iso); li.append(editor(S.book.days.find((d)=> d.iso === iso))); li.querySelector(".day-b").setAttribute("aria-expanded", "true");
  }
  function calc(){ S.book = C.build({ ym: S.ym, roster: S.roster, hr: S.hr, today: today(), edits: S.edits }); }
  // 只換每一列的內容，不重建：正在打字的格子和正要按的按鈕都不會被換掉
  function refresh(){ calc(); for(const x of S.book.days) paint(S.lis.get(x.iso), x); if(S.open) S.marks.forEach((m)=> m()); drawHead(); drawBar(); }
  const headBox = h("div", { class: "head" });
  function drawHead(){
    const b = S.book, list = C.months(S.roster, S.hr), top = [...b.notes];
    if(!b.hasHR) top.unshift({ text: "還沒有 " + b.m + " 月的打卡紀錄，實際時段先照班表填；T 休息日也要貼了才填得出來。" });
    if(!b.hasRoster) top.unshift({ text: "還沒有 " + b.m + " 月的排班表，班是照打卡推的，請每天看一下。" });
    headBox.replaceChildren(
      h("div", { class: "head-t" }, h("h2", { text: (b.y - 1911) + " 年 " + b.m + " 月" }),
        list.length > 1 ? h("div", { class: "seg", role: "group", "aria-label": "月份" }, list.map((ym)=> h("button", { type: "button", "aria-pressed": String(ym === S.ym), text: monthName(ym), onclick: ()=>{ S.ym = ym; S.sure = false; drawMonth(); } }))) : null),
      ...top.map((n)=> h("p", { class: "nt warn" }, h("span", { text: n.text }))));
  }
  function drawMonth(){
    S.open = ""; S.lis.clear();
    if(!S.ym){ S.book = null; $("out").replaceChildren(h("p", { class: "empty", text: "貼上排班表以後，這裡會列出每一天要填的時段和時數。" })); drawBar(); return; }
    calc();
    const ul = h("ol", { class: "days" });
    for(const x of S.book.days){
      const li = h("li", null, h("button", { type: "button", class: "day-b", "aria-expanded": "false", onclick: ()=> toggle(x.iso) }), h("div", { class: "day-n" }));
      S.lis.set(x.iso, li); paint(li, x); ul.append(li);
    }
    drawHead();
    $("out").replaceChildren(headBox, h("div", { class: "cap", "aria-hidden": "true" }, h("span", { text: "日期" }), h("span", { text: "預排班表" }), h("span", { text: "實際上班" }), h("span", { text: "時數" })), ul);
    drawBar();
  }

  /* ---------- 最下面：金額和下載 ---------- */
  const badDays = ()=> S.book.days.filter((x)=> x.notes.some((n)=> n.level === "bad"));
  function drawBar(){
    const bar = $("bar"), b = S.book, f = S.form && S.form.info;
    bar.hidden = !b; document.body.classList.toggle("has-bar", !!b);
    if(!b) return;
    const s = b.sum, hours = C.round2(s.n + s.g + s.h + s.i + s.j), bad = badDays().length, p = f ? C.pay(s, f) : null;
    const extra = RATE.filter(([c])=> s[c] > 0).map(([c, r])=> fmt(s[c]) + " 小時 ×" + r).join("、");
    bar.replaceChildren(h("div", { class: "bar-in" },
      h("div", { class: "sum" },
        h("p", { class: "tot" }, h("span", { text: p ? "最後總金額" : "總時數" }), h("b", { text: p ? fmt(p.total) + " 元" : fmt(hours) + " 小時" })),
        h("p", { class: "det", text: p ? "計薪 " + fmt(hours) + " 小時" + (extra ? "（含 " + extra + "）" : "") + "，" + fmt(p.work) + " + 獎勵金 " + fmt(f.bonus1 + f.bonus2) : "空白薪資單還沒讀到，先只算時數" })),
      h("button", { type: "button", class: "btn" + (S.sure ? " sure" : ""), text: S.sure ? "還有 " + bad + " 天要確認，照樣下載" : "下載 Excel", onclick: download })));
  }
  async function download(){
    settle();
    const b = S.book, me = info();
    if(!me.name){ askMe(); return; }
    if(badDays().length && !S.sure){ S.sure = true; drawBar(); $("bar").querySelector(".btn").focus(); const li = S.lis.get(badDays()[0].iso); li.scrollIntoView({ block: "center" }); return; }
    S.sure = false;
    try{
      const u8 = await X.fill(S.form, { rows: b.days.map((x)=> C.cells(x, me.job)), sum: b.sum, pay: C.pay(b.sum, S.form.info), info: me, y: b.y, m: b.m });
      const name = (b.y - 1911) + String(b.m).padStart(2, "0") + "部分工時人員薪資申請單" + "_" + me.name.replace(/[\\/:*?"<>|]/g, "") + ".xlsx";
      const url = URL.createObjectURL(new Blob([u8], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })), a = h("a", { href: url, download: name });
      document.body.append(a); a.click(); a.remove(); setTimeout(()=> URL.revokeObjectURL(url), 60000);
      say("已下載 " + (b.y - 1911) + " 年 " + b.m + " 月的薪資單。");
    }catch(e){ say("沒有做出檔案，請重新整理再試一次。", true); }
    drawBar();
  }

  /* ---------- 開始 ---------- */
  window.SalaryLock.unlock().then(async (files)=>{
    S.form = await X.readForm(files["form.xlsx"]);
    S.me = fresh();
    try{ const k = JSON.parse(localStorage.getItem(KEY) || "null"); if(k) for(const [f] of ME) if(typeof k[f] === "string") S.me[f] = k[f]; }catch(e){}
    drawInputs(); drawMonth();
  });
})();
