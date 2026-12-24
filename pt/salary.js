/* salary.js — /pt/salary.html 的畫面。讀和算在 calc.js，讀寫 Excel 在 xlsx.js。
   貼上的內容只有勾了「記住這台裝置」才留在自己的裝置（"pt-work"），不上傳；每個人自己填的基本資料記在自己的瀏覽器（"salary-info"），都可以按「清掉」。
   右邊每次打開都先看到表格，可以切換成月曆（使用者指定）。
   這個檔案是公開的：姓名、員編、時薪都不能寫進來。空白薪資單在加密的 vault.json 裡，輸入密碼才解得開（lock.js）；單位、職稱、時薪、獎勵金照表單上的，頁面不提供修改（使用者指定）。 */
(function(){
  "use strict";
  const A = window.PtApp, C = window.SalaryCalc, X = window.SalaryXlsx, T = window.PtPlace, KEY = "salary-info";
  const $ = (id)=> document.getElementById(id);
  const S = { form: null, extra: {}, times: null, me: null, roster: [], hr: [], ym: "", edits: {}, open: "", drawn: new Map(), view: "list", book: null, sure: false, done: "", wasBad: false, lis: new Map(), marks: [] };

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
  // 每個人自己填的只有這三樣，都必填（使用者指定）
  const ME = [["name", "姓名"], ["no", "員編"], ["job", "工作內容"]], fresh = ()=> ({ name: "", no: "", job: "處方調劑" });
  const info = ()=> Object.fromEntries(ME.map(([k])=> [k, S.me[k].trim()]));
  function keepMe(){ try{ localStorage.setItem(KEY, JSON.stringify(S.me)); return true; }catch(e){ return false; } }

  /* ---------- 左邊：基本資料和兩段貼上。工作內容和貼上的都不收起來，隨時能改（使用者指定） ---------- */
  // 姓名、員編先收成一行，貼上打卡紀錄就自動帶入；要下載時還缺的話才打開來填（使用者指定）。打開過就不再收起來
  const WHO = {};
  function openWho(){ WHO.row.hidden = true; for(const el of WHO.fields) el.hidden = false; }
  // 三個「清掉」都一樣：清掉以後同一個按鈕變成「復原」，填了新的才消失
  const hasMe = ()=> ME.some(([k])=> S.me[k] !== fresh()[k]);
  function wipeMe(){
    const u = WHO.undo; WHO.undo = u ? null : { me: S.me, who: S.who }; S.me = u ? u.me : fresh(); S.who = u ? u.who : "";
    if(u) keepMe(); else try{ localStorage.removeItem(KEY); }catch(e){}
    for(const k in WHO.inps){ WHO.inps[k].value = S.me[k]; WHO.inps[k].removeAttribute("aria-invalid"); } tellMe(); showWho(); say(u ? "基本資料回來了。" : "已經從這個瀏覽器清掉。");
  }
  function showWho(){ if(hasMe()) WHO.undo = null; WHO.wipe.textContent = WHO.undo ? "復原" : "清掉"; WHO.wipe.hidden = !WHO.undo && !hasMe(); const t = [S.me.name, S.me.no].map((x)=> x.trim()).filter(Boolean).join("　"); WHO.val.textContent = t || "貼上打卡紀錄會自動填"; WHO.val.classList.toggle("is-set", !!t); WHO.edit.textContent = t ? "修改" : "自己填"; }
  function fillWho(text){
    const w = C.whoIn(text), id = w ? w.no + " " + w.name : ""; if(!id || id === S.who){ if(!text.trim()) S.who = ""; return; }   // 同一段只帶入一次，之後手動改的不會被蓋掉
    S.who = id; if(S.me.name.trim() === w.name && S.me.no.trim() === w.no) return;
    const old = S.me.name.trim() || S.me.no.trim(); Object.assign(S.me, w); keepMe(); for(const k of ["name", "no"]){ WHO.inps[k].value = S.me[k]; WHO.inps[k].removeAttribute("aria-invalid"); }
    tellMe(); showWho(); A.play(WHO.val, "swap"); if(old) say("姓名、員編已換成打卡紀錄上的。");
  }
  const link = (text, onclick)=> h("button", { type: "button", class: "link", text, onclick });
  function askMe(miss){ if(miss.some(([k])=> k !== "job")) openWho(); for(const [k] of miss) $("me-" + k).setAttribute("aria-invalid", "true"); tellMe(); $("me-" + miss[0][0]).focus(); }
  function tellMe(){ const miss = ME.filter(([k])=> WHO.inps[k].getAttribute("aria-invalid") === "true"); WHO.err.textContent = miss.length ? "還沒填" + miss.map(([, t])=> t).join("、") + "。" : ""; }
  function meBox(){
    const f = S.form && S.form.info, inps = {};
    let warned = false;
    const fields = ME.map(([k, label])=>{
      const inp = inps[k] = h("input", { id: "me-" + k, type: "text", value: S.me[k], autocomplete: "off", "aria-required": "true", oninput: ()=>{ S.me[k] = inp.value; inp.removeAttribute("aria-invalid"); tellMe(); showWho(); if(!keepMe() && !warned){ warned = true; say("這個瀏覽器不讓網頁記東西，下次要再填一次。"); } } });
      return h("div", { class: k === "job" ? "f wide me-job" : "f", hidden: k !== "job" }, h("label", { for: "me-" + k, text: label + "（必填）" }), inp);
    });
    WHO.wipe = link("清掉", wipeMe); WHO.inps = inps; WHO.fields = fields.slice(0, 2); WHO.err = h("p", { class: "err", role: "alert" }); WHO.val = h("span"); WHO.edit = link("", ()=>{ openWho(); inps.name.focus(); }); WHO.row = h("div", { class: "me-who" }, h("b", { text: "姓名、員編" }), WHO.val, WHO.edit); showWho();
    return h("div", { class: "src" },
      h("div", { class: "src-h" }, h("h2", { text: "基本資料" }), WHO.wipe),
      h("div", { class: "me" }, WHO.row, fields, WHO.err,
        f ? h("p", { class: "fixed" }, h("span", { text: f.unit + "（" + f.code + "），" + f.title }), h("span", { text: "時薪 " + fmt(f.wage) + "，獎勵金 " + fmt(f.bonus1) + " + " + fmt(f.bonus2) })) : null));
  }

  const PASTE = {
    roster: { title: "班表", hint: "從班表複製這個月的班，整段貼上", ex: "12/01（二） 夜診 發1 18:00–22:00" },
    hr: { title: "人資系統打卡紀錄", hint: "在人資系統的考勤彙總表全選複製，整段貼上", ex: "115/12/01(二)　…　1745,2204" }
  };
  const count = (kind)=>{ const list = S[kind], by = {}; for(const x of list) by[x.iso.slice(0, 7)] = (by[x.iso.slice(0, 7)] || 0) + (kind === "hr" ? 1 : x.ranges.length ? 1 : 0); return Object.keys(by).sort().map((ym)=> monthName(ym) + " " + by[ym] + (kind === "hr" ? " 天" : " 個班")).join("、"); };
  const parse = (kind, text)=> kind === "hr" ? C.parseHR(text) : C.parseRoster(text, S.hr.length ? +S.hr[0].iso.slice(0, 4) : S.year || new Date().getFullYear());
  const shiftsOf = ()=> new Map(S.roster.map((x)=> [x.iso, C.rangeText(x.ranges)]));
  const BOX = {}, wait = {};
  /* 做到一半的留在自己的裝置：手機切去別的 App 再回來，頁面常常整個重開。
     只有勾了「記住這台裝置」才留（共用的電腦不留）；登出、清掉、或過了下個月就沒了。year：班表常常沒寫年份，隔年打開才不會算錯。 */
  const WORK = "pt-work", thisMonth = ()=> today().slice(0, 7), before = (ym)=>{ const [y, m] = ym.split("-").map(Number); return m === 1 ? (y - 1) + "-12" : y + "-" + String(m - 1).padStart(2, "0"); };
  let ready = false;
  function keepWork(){
    if(!ready || !window.SalaryLock.kept()) return;
    const roster = BOX.roster.box.value, hr = BOX.hr.box.value;
    try{ if(roster.trim() || hr.trim()) localStorage.setItem(WORK, JSON.stringify({ roster, hr, edits: S.edits, ym: S.ym, view: S.view, year: S.roster.length ? +S.roster[0].iso.slice(0, 4) : 0 })); else localStorage.removeItem(WORK); }catch(e){}
  }
  function openWork(){
    let w = null; try{ w = JSON.parse(localStorage.getItem(WORK) || "null"); }catch(e){}
    const drop = ()=>{ try{ localStorage.removeItem(WORK); }catch(e){} };
    if(!w || typeof w.roster !== "string" || typeof w.hr !== "string" || !window.SalaryLock.kept()) return drop();
    S.year = +w.year || 0; S.hr = parse("hr", w.hr); S.roster = parse("roster", w.roster);
    const list = C.months(S.roster, S.hr); if(!list.length || list[list.length - 1] < before(thisMonth())){ S.hr = []; S.roster = []; S.year = 0; return drop(); }
    const who = C.whoIn(w.hr); S.who = who ? who.no + " " + who.name : "";   // 帶入過的姓名、員編，之後自己改的不要再蓋掉
    S.edits = w.edits && typeof w.edits === "object" ? w.edits : {}; S.ym = list.includes(w.ym) ? w.ym : list[list.length - 1]; S.view = w.view === "cal" ? "cal" : "list";
    for(const k of ["hr", "roster"]){ BOX[k].box.value = w[k]; BOX[k].old = !!w[k].trim(); read(k, false, true); }
  }
  // 貼了新的月份：上次留下來的另一段如果是別的月份，就不要混在一起
  function dropOld(kind){
    const other = kind === "hr" ? "roster" : "hr", b = BOX[other], ms = (k)=> C.months(S[k], []);
    if(!b.old || !S[kind].length || !S[other].length || ms(kind).some((ym)=> ms(other).includes(ym))) return;
    S.edits = {}; b.box.value = ""; b.old = false; read(other, true); say("上次的" + PASTE[other].title + "不是這個月的，已經清掉。");
  }
  // 貼了好幾個月：先開這次要申請的。月底申請當月份，月初（10 日前）還在弄上個月的
  function firstMonth(ms){ const now = Number(today().slice(8)) <= 10 && ms.includes(before(thisMonth())) ? before(thisMonth()) : thisMonth(); return ms.find((ym)=> ym >= now) || ms[ms.length - 1]; }
  // 照格子裡現在的文字重算；whole：整段換掉的（貼上、清掉），不是打字改一點；back：剛從裝置讀回來的
  function read(kind, whole, back){
    clearTimeout(wait[kind]); wait[kind] = 0; if(!back) BOX[kind].old = false; if(whole && kind === "roster") S.year = 0;
    const { box, note } = BOX[kind], text = box.value, was = shiftsOf();
    S[kind] = parse(kind, text); S.sure = false; S.done = ""; if(kind === "hr") fillWho(text);
    if(kind === "roster"){
      // 班變了的那幾天，之前手動改的不算數；其他天的留著
      const now = shiftsOf(), gone = Object.keys(S.edits).filter((iso)=> !text.trim() || was.get(iso) !== now.get(iso));
      for(const iso of gone) delete S.edits[iso];
      if(gone.length && text.trim()) say("班表改了，" + gone.map((iso)=> Number(iso.slice(8)) + " 日").join("、") + "手動改的已經還原。");
    }
    const list = C.months(S.roster, S.hr), got = S[kind].length > 0;
    if(!list.includes(S.ym) || (whole && got && kind === "roster")) S.ym = got ? firstMonth(C.months(S[kind], [])) : list[list.length - 1] || "";
    note.textContent = got ? "讀到 " + count(kind) : text.trim() ? "讀不到日期，請確認貼的是" + PASTE[kind].title + "。" : PASTE[kind].hint;
    note.classList.toggle("is-ok", got); note.classList.toggle("is-bad", !got && !!text.trim()); if(text) BOX[kind].undo = null; showWipe(kind); BOX[kind].len = text.length;
    drawMonth(); if(whole) dropOld(kind);
  }
  function put(kind, text){ const { box } = BOX[kind]; box.value = text; box.scrollTop = box.scrollLeft = 0; read(kind, true); }
  function showWipe(kind){ const b = BOX[kind], text = !!b.box.value; b.wipe.textContent = b.undo ? "復原" : "清掉"; b.wipe.hidden = !text && !b.undo; b.paste.hidden = text || !A.canPaste; }
  function wipeBox(kind){
    const b = BOX[kind], u = b.undo;
    if(!u){ const was = { text: b.box.value, edits: Object.assign({}, S.edits), who: S.who, ym: S.ym, year: S.year, old: b.old }; put(kind, ""); b.undo = was; showWipe(kind); return; }
    const now = S.edits; b.box.value = u.text; b.box.scrollTop = b.box.scrollLeft = 0; if(kind === "hr") S.who = u.who; else S.year = u.year;
    read(kind, false); b.old = u.old; if(kind === "roster") S.edits = Object.assign({}, u.edits, now); if(C.months(S.roster, S.hr).includes(u.ym)) S.ym = u.ym; drawMonth();   // 清掉班表時，手動改的也一起清了，所以一起還原
  }
  // 按一下就貼上：讀剪貼簿，自己認是哪一種。不是這兩種就不放進來（剪貼簿裡可能是別的東西）
  async function pasteIn(kind){
    let text = ""; try{ text = await navigator.clipboard.readText(); }catch(e){ say("讀不到剪貼簿，請直接在格子裡貼上。", true); BOX[kind].box.focus(); return; }
    const to = C.guessType(text); if(!to){ say("剪貼簿裡不是班表或打卡紀錄，請先去複製。", true); return; }
    put(to, text); if(to !== kind) say(movedTo(to)); BOX[to].note.focus();
  }
  const movedTo = (to)=> "這段是" + PASTE[to].title + "，已經放到對的地方。";
  const settle = ()=>{ for(const k in wait) if(wait[k]) read(k, false); };   // 剛打完還沒重算的先算
  function pasteBox(kind){
    const url = (S.extra.links || {})[kind];   // 標題旁的按鈕：打開可以複製的地方，網址在加密的 extra.json
    const p = PASTE[kind], moved = (to)=> say(movedTo(to));
    const box = h("textarea", { id: "box-" + kind, rows: "4", placeholder: p.ex, "aria-labelledby": "title-" + kind, "aria-describedby": "note-" + kind, autocomplete: "off", spellcheck: "false",
      // 整段貼上就換掉原本的，不會跟舊的疊在一起；只貼一小段就照平常插進去
      onpaste: (e)=>{
        const text = e.clipboardData ? e.clipboardData.getData("text/plain") : "", to = C.guessType(text);
        if(!to || parse(to, text).length < 2) return;
        e.preventDefault(); put(to, text); if(to !== kind) moved(to);
      },
      oninput: ()=>{
        const text = box.value, big = text.length - BOX[kind].len > 20, to = big && !S[kind].length ? C.guessType(text) : "";
        if(to && to !== kind){ put(kind, ""); put(to, text); moved(to); return; }   // 有些手機鍵盤貼上時不會說是貼上
        if(big){ read(kind, true); box.scrollTop = box.scrollLeft = 0; return; }
        clearTimeout(wait[kind]); wait[kind] = setTimeout(()=> read(kind, false), 400);
      } });
    const note = h("p", { class: "hint", id: "note-" + kind, tabindex: "-1", "aria-live": "polite", text: p.hint }), wipe = link("清掉", ()=> wipeBox(kind)), paste = h("button", { type: "button", class: "btn mini", text: "貼上", "aria-label": "貼上" + p.title, onclick: ()=> pasteIn(kind) });
    BOX[kind] = { box, note, wipe, paste, len: 0, old: false, undo: null }; showWipe(kind);
    return h("div", { class: "src" }, h("div", { class: "src-h" }, h("h2", { id: "title-" + kind, text: p.title }), url ? h("a", { class: "btn line mini", href: url, target: "_blank", rel: "noopener noreferrer", "aria-label": "開啟網頁：" + p.title, text: "開啟網頁" }) : null, wipe), note, h("div", { class: "box" }, box, paste));
  }
  function drawInputs(){
    $("ins").replaceChildren(meBox(), pasteBox("roster"), pasteBox("hr"));
  }

  /* ---------- 右邊：每一天 ---------- */
  const KIND = [["W", "工作日"], ["T", "T 休息日"], ["O", "O 例假日"], ["H", "H 國定假日"]], NAME = { T: "休息日", O: "例假日", H: "國定假日" };
  const RATE = [["g", "1.34"], ["h", "1.67"], ["i", "2.67"], ["j", "2"]], RATES = [["n", "1"], ...RATE];
  function setDay(iso, set){
    const e = Object.assign({}, S.edits[iso], set);
    // 種類、時段或休息改了，自己填的倍率時數就不準了：照規則重算
    if(e.k && !set.k && ["kind", "plan", "act", "rest"].some((x)=> x in set)){ e.k = null; say("時段改了，倍率時數已照規則重算。"); }
    if(!e.k) delete e.k; if(!e.act) delete e.act;
    if(Object.keys(e).length) S.edits[iso] = e; else delete S.edits[iso];
    S.sure = false; S.done = ""; refresh();
  }
  const lines = (list)=> list.map((r)=> h("span", { class: "rg", text: C.rangeText([r]) }));
  const dayOf = (iso)=> S.book.days.find((x)=> x.iso === iso), isBad = (x)=> x.notes.some((n)=> n.level === "bad"), isBlank = (x)=> !(x.plan.length || x.act.length || x.notes.length), isRed = (x)=> x.notes.some((n)=> n.red), markOf = (x)=> x.kind !== "W" ? h("b", { class: "mk", text: x.kind }) : null;

  // 班表上的位置：時刻表有同一個位置、時間也對得上，就能點開看那天要做什麼
  function spots(x){
    return x.place.split("、").flatMap((name, i)=>{ const got = T.find(S.times, x, name); return [i ? "、" : "", got ? h("button", { type: "button", class: "spot", text: name, "aria-label": name + "，看時刻表", onclick: ()=> openSpot(x, got) }) : name]; });
  }
  function openSpot(x, { p, day }){
    const d = new Date(), d2 = (n)=> String(n).padStart(2, "0"), w = A.sheet(p.name + "的時刻表", h("h2", { text: p.name }), h("p", { text: day + "，" + T.hours(p) + "，" + S.times.month.replace(/\s/g, "") + "版" }), ...T.plan(p, x.iso === today() ? d2(d.getHours()) + ":" + d2(d.getMinutes()) : ""),
      h("div", { class: "shot-b" }, h("button", { type: "button", class: "btn line", text: "關閉", onclick: ()=> w.leave() }))); w.classList.add("spot-w");
  }

  // 表格的一列；月曆點開某一天時，下面也用這個
  function rowOf(x){
    const k = x.k, off = x.kind !== "W", more = RATE.filter(([c])=> k[c] > 0).map(([c, r])=> h("small", { class: "ot" }, fmt(k[c]), h("i", { text: " 小時 " }), "×" + r));
    const est = x.state === "plan";
    const punch = x.punches.length ? [h("i", { text: "打卡 " }), ...x.punches.map((t, i)=> h("span", { text: C.clock(t) + (i < x.punches.length - 1 ? "、" : "") }))] : est ? (S.book.hasHR ? ["還沒打卡", h("span", { class: "wo", text: "，先照班表" })] : "照班表") : "";
    return [
      h("span", { class: "dt" }, h("b", { text: String(x.d) }), h("small", { text: C.WEEK[x.w] })),
      h("span", { class: "pl" }, markOf(x), x.plan.length ? lines(x.plan) : off ? h("small", { class: x.fest ? "fest" : null, text: x.fest || NAME[x.kind] }) : null, x.plan.length && x.place ? h("small", null, spots(x)) : null, x.job ? h("small", { text: x.job }) : null),
      h("span", { class: "ac" }, lines(x.act), punch ? h("small", { class: "pn" }, punch) : null),
      h("span", { class: "hr" }, x.actH ? h("b", { text: fmt(x.actH) }) : null, more, x.rest && x.act.length ? h("small", { text: "休 " + x.rest + " 分" }) : null, x.edited ? h("small", { class: "ed", text: x.same ? "確認過" : "改過" }) : null)];
  }
  const noteOf = (x, n, ...lead)=> h("p", { class: "nt " + n.level + (n.red ? " red" : "") }, lead, h("span", { text: n.text }), n.fix ? h("button", { type: "button", class: "link", text: n.fix.text, onclick: ()=>{ setDay(x.iso, n.fix.set); if(n.level === "bad") goNext(x.iso); } }) : null);
  // 處理完一件，帶到下一件要確認的；後面沒有了，就回頭找前面的
  function goNext(iso){
    const list = badDays(), to = list.find((d)=> d.iso >= iso) || list[0]; if(S.open && (!to || S.open !== to.iso)) toggle(S.open);
    if(!to){ say("都確認好了。"); $("bar").querySelector(".btn").focus({ preventScroll: true }); return; }
    const at = placeOf(to), note = at.querySelector(".nt.bad") || at, go = note.querySelector(".link:last-child") || at.querySelector(".hit");
    if(go) go.focus({ preventScroll: true }); look(at); A.play(note, "look");
  }
  // 某一天的提醒在哪裡：表格在那一列，月曆在下面
  const placeOf = (x)=> S.view !== "cal" ? S.lis.get(x.iso) : S.open === x.iso ? panel : [...todo.children].find((p)=> p.dataset.d === x.iso && p.classList.contains("bad"));
  // 已經整個看得到就不捲
  function look(el){ const r = el.getBoundingClientRect(); if(r.top < 40 || r.bottom > $("bar").getBoundingClientRect().top - 8) el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
  // 月曆的一格：位置大、時段小（使用者指定），加上時數；其他點開看
  function cellOf(x){
    const list = x.act.length ? x.act : x.plan, off = !list.length && x.kind !== "W" ? x.fest || NAME[x.kind] : "";
    return [h("span", { class: "dt" }, h("b", { text: String(x.d) })),
      x.actH ? h("span", { class: "hr" }, h("b", { text: fmt(x.actH) }), h("small", { text: " 時" })) : null,
      h("span", { class: "pl" }, markOf(x), off ? h("small", { text: off }) : null, list.length && x.place ? h("b", { class: "pos" }, x.place.split("、").flatMap((text, i)=> i ? [" ", h("span", { text })] : [h("span", { text })])) : null),
      list.length ? h("span", { class: "ac" }, list.map((r)=>{ const [from, to] = C.rangeText([r]).split("-"); return h("span", { class: "rg" }, h("span", { text: from + "-" }), h("span", { text: to })); })) : null].filter(Boolean);
  }
  function paint(li, x){
    const cal = S.view === "cal"; S.drawn.set(x.iso, JSON.stringify(x));   // 記下畫的是什麼，打字時只重畫有變的那幾天，慢的手機才跟得上
    // cell：沒班的日子，表格排成小格，點開才變一整列；is-bad：要確認的，月曆用琥珀色；is-red：時數單位不對的，紅色
    li.className = "day k-" + x.kind + (isBlank(x) ? " cell" : "") + (isBad(x) ? " is-bad" : "") + (isRed(x) ? " is-red" : "") + (S.open === x.iso ? " is-open" : "");
    li.querySelector(".in").replaceChildren(...(cal ? cellOf(x) : rowOf(x)));
    li.querySelector(".day-n").replaceChildren(...(cal ? [] : x.notes.map((n)=> noteOf(x, n))));
  }
  // 月曆下面：點開的那一天，和其他天的提醒
  const panel = h("div", { class: "panel" }), todo = h("div", { class: "todo" });
  function drawUnder(){
    if(S.view !== "cal") return;
    const x = S.open ? dayOf(S.open) : null;
    panel.hidden = !x;
    if(x){ panel.className = "panel k-" + x.kind; panel.querySelector(".day-b").replaceChildren(...rowOf(x)); panel.querySelector(".day-n").replaceChildren(...x.notes.map((n)=> noteOf(x, n))); }
    todo.replaceChildren(...S.book.days.filter((d)=> d !== x).flatMap((d)=> d.notes.map((n)=>{ const p = noteOf(d, n, h("button", { type: "button", class: "link", text: d.d + " 日", onclick: ()=> toggle(d.iso) })); p.dataset.d = d.iso; return p; })));
  }
  function editor(x){
    const err = h("p", { class: "err", role: "alert" });
    S.marks = [];
    const now = ()=> S.book.days.find((d)=> d.iso === x.iso);
    const planField = ()=>{
      // 格子裡右邊的淡色提示：填了一段還看得到，寫第二段或字變長就讓開
      const bad = h("p", { class: "err", role: "alert" }); let t = 0;
      const tell = ()=>{ clearTimeout(t); const no = inp.value.trim() && !C.parseRanges(inp.value).length; inp.setAttribute("aria-invalid", String(!!no)); bad.textContent = no ? "時段寫成 1800-2200，兩個時段用 / 間隔。" : ""; };
      const tip = h("span", { class: "tip", id: "plt" + x.d, text: "兩個時段用 / 間隔" }), room = ()=>{ tip.style.visibility = /[\/／]/.test(inp.value) || inp.value.length > 11 ? "hidden" : ""; };
      const inp = h("input", { id: "pl" + x.d, type: "text", value: C.rangeText(now().plan), placeholder: "1800-2200", autocomplete: "off", inputmode: "text", "aria-describedby": "plt" + x.d, onblur: tell, oninput: ()=>{
        room(); const list = C.parseRanges(inp.value), ok = !inp.value.trim() || list.length;
        clearTimeout(t); if(ok) tell(); else t = setTimeout(()=>{ tell(); bad.scrollIntoView({ block: "nearest" }); }, 900);   // 還在打字先不說；說明被金額列擋住就捲上來
        if(ok) setDay(x.iso, { plan: list, act: null });   // 時段換了，之前按的「沒問題」就不算
      } });
      room(); return h("div", { class: "f" }, h("label", { for: "pl" + x.d, text: "預排班表" }), h("div", { class: "with-tip" }, inp, tip), bad);
    };
    // 實際上班時段：跟著預排，只能看
    const actField = ()=>{ const out = h("output", { class: "ro", id: "ac" + x.d, for: "pl" + x.d }), show = ()=>{ out.textContent = C.rangeText(now().act) || "—"; }; show(); S.marks.push(show); return h("div", { class: "f same" }, h("span", { class: "lb", text: "實際上班時段" }), out); };
    const jobField = ()=>{ const inp = h("input", { id: "jb" + x.d, type: "text", value: now().job, placeholder: S.me.job, autocomplete: "off", oninput: ()=> setDay(x.iso, { job: inp.value }) }); return h("div", { class: "f half" }, h("label", { for: "jb" + x.d, text: "這天的工作內容（跟平常一樣就留白）" }), inp); };
    const seg = (cls, label, opts, cur, pick)=>{
      const bs = opts.map(([v, t])=> h("button", { type: "button", text: t, onclick: ()=>{ pick(v); mark(); } }));
      const mark = ()=> bs.forEach((b, i)=> b.setAttribute("aria-pressed", String(opts[i][0] === cur())));
      mark(); S.marks.push(mark);
      return h("div", { class: cls }, h("span", { class: "lb", text: label }), h("div", { class: "seg", role: "group", "aria-label": label }, bs));
    };
    const rates = ()=>{
      const back = h("button", { type: "button", class: "link", text: "照規則算", onclick: ()=>{ setDay(x.iso, { k: null }); box.querySelector("input").focus(); } });
      const box = h("div", { class: "rates", role: "group", "aria-label": "每種倍率幾小時" }, RATES.map(([c, r])=>{
        const show = ()=>{ inp.value = now().k[c] ? fmt(now().k[c]) : ""; inp.removeAttribute("aria-invalid"); };
        const inp = h("input", { id: "r" + c + x.d, type: "text", inputmode: "decimal", placeholder: "0", autocomplete: "off", onblur: ()=>{ if(inp.getAttribute("aria-invalid") === "true") err.textContent = ""; show(); }, oninput: ()=>{
          const t = inp.value.normalize("NFKC").trim(), v = Number(t || 0), ok = /^\d*\.?\d*$/.test(t) && t !== "." && v <= 24;
          inp.setAttribute("aria-invalid", String(!ok)); err.textContent = ok ? "" : "時數填 0 到 24 的數字，半小時寫 0.5。";
          if(ok) setDay(x.iso, { k: Object.assign({}, now().k, { [c]: C.round2(v) }) });
        } });
        show(); S.marks.push(()=>{ if(document.activeElement !== inp) show(); });
        return h("div", null, h("label", { for: "r" + c + x.d, text: "×" + r }), inp);
      }));
      const mark = ()=>{ back.hidden = !now().own; }; mark(); S.marks.push(mark);
      return h("div", { class: "f wide" }, h("div", { class: "rates-h" }, h("span", { class: "lb", text: "每種倍率幾小時" }), back), box);
    };
    const undo = h("button", { type: "button", class: "btn line", text: "還原這天", onclick: ()=>{ delete S.edits[x.iso]; S.sure = false; S.done = ""; toggle(x.iso, true); refresh(); } }), can = ()=>{ undo.hidden = !now().edited; }; can(); S.marks.push(can);   // 沒改過就沒有東西可以還原
    return h("div", { class: "day-e" },
      seg("f wide", "這天是", KIND, ()=> now().kind, (v)=> setDay(x.iso, { kind: v })),
      planField(), actField(),
      seg("f half", "扣掉的休息時間", [[0, "沒有"], [30, "30 分"], [60, "1 小時"], [90, "1.5 小時"]], ()=> now().rest, (v)=> setDay(x.iso, { rest: v })), jobField(), rates(), err,
      h("div", { class: "e-act" }, undo,
        h("button", { type: "button", class: "btn line", text: "收起來", onclick: ()=>{ const was = S.wasBad; toggle(x.iso, true); if(was && !isBad(dayOf(x.iso))) goNext(x.iso); } })));
  }
  function toggle(iso, focus){
    settle();   // 剛改完貼上的字就來點某一天：先重算，不然等一下重算會把這天關掉
    if(focus || S.view === "cal") turn(iso, focus); else stay(S.lis.get(iso), ()=> turn(iso));   // 表格：點的那天留在原地。按「收起來」要回到那一天、月曆要捲到下面的內容，讓瀏覽器捲過去
    if(!S.open || S.view === "cal") return;   // 點的那天靠近最下面，要填的格子被金額列擋住：捲上來
    const li = S.lis.get(S.open); if(li.querySelector(".day-e input").getBoundingClientRect().bottom > $("bar").getBoundingClientRect().top - 8) li.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  function turn(iso, focus){
    const was = S.open, old = was && S.lis.get(was), cal = S.view === "cal";
    if(old){ $("out").querySelector(".day-e").remove(); old.classList.remove("is-open"); old.querySelector(".hit").setAttribute("aria-expanded", "false"); if(focus) old.querySelector(".hit").focus(); }
    S.open = was === iso ? "" : iso;
    if(S.open){
      const li = S.lis.get(iso), form = editor(dayOf(iso)); li.classList.add("is-open"); li.querySelector(".hit").setAttribute("aria-expanded", "true"); S.wasBad = isBad(dayOf(iso));
      if(cal) panel.replaceChildren(h("div", { class: "day-b" }), h("div", { class: "day-n" }), form); else li.append(form);
    }
    if(cal){ drawUnder(); if(S.open) panel.scrollIntoView({ block: "nearest" }); }
  }
  function setView(v){ const keep = S.open; S.view = v; drawMonth(); if(keep) toggle(keep); headBox.querySelector('.view [aria-pressed="true"]').focus(); }
  function calc(){ S.book = C.build({ ym: S.ym, roster: S.roster, hr: S.hr, today: today(), edits: S.edits }); S.nums = C.stats(S.book, today()); }
  // 只換每一列的內容，不重建：正在打字的格子和正要按的按鈕都不會被換掉
  // 上面會多一列少一列（統計、提醒、別天的編輯）：el 要留在原地，不能被推走
  function stay(el, go){ const y = el ? el.getBoundingClientRect().top : 0; go(); if(!el) return; const by = el.getBoundingClientRect().top - y; if(Math.abs(by) >= 1) scrollBy({ top: by, behavior: "instant" }); }
  function refresh(){
    const on = document.activeElement, row = on.closest(".days > li, .panel") || (S.open && (S.view === "cal" ? panel : S.lis.get(S.open))) || null;
    stay(row && on.closest(".day-e") ? on : row, ()=>{ calc(); for(const x of S.book.days) if(S.drawn.get(x.iso) !== JSON.stringify(x)) paint(S.lis.get(x.iso), x); if(S.open) S.marks.forEach((m)=> m()); drawUnder(); drawHead(); drawStat(); drawBar(); keepWork(); });
  }
  const headBox = h("div", { class: "head" });
  // 換月份：統計和每一天都會換，所以放在最上面那一張（有統計就在統計）
  function monthSeg(){
    const list = C.months(S.roster, S.hr); if(list.length < 2) return null;
    return h("div", { class: "seg months", role: "group", "aria-label": "月份" }, list.map((ym)=> h("button", { type: "button", "aria-pressed": String(ym === S.ym), text: monthName(ym), onclick: ()=>{ S.ym = ym; S.sure = false; S.done = ""; drawMonth(); document.querySelector('.months [aria-pressed="true"]').focus({ preventScroll: true }); } })));
  }
  function drawHead(){
    const b = S.book, top = [...b.notes];
    if(!b.hasHR) top.unshift({ text: "還沒有 " + b.m + " 月的打卡紀錄，實際時段先照班表填；T 休息日也要貼了才填得出來。" });
    if(!b.hasRoster) top.unshift({ text: "還沒有 " + b.m + " 月的班表，班是照打卡推的，請每天看一下。" });
    headBox.replaceChildren(
      h("div", { class: "head-t" }, h("h2", { text: (b.y - 1911) + " 年 " + b.m + " 月" }),
        S.nums.days ? null : monthSeg(),
        h("div", { class: "seg view", role: "group", "aria-label": "怎麼看" }, [["list", "表格"], ["cal", "月曆"]].map(([v, text])=> h("button", { type: "button", "aria-pressed": String(S.view === v), text, onclick: ()=> setView(v) })))),
      ...top.map((n)=> h("p", { class: "nt warn" }, h("span", { text: n.text }))));
  }
  let seen = "";   // 換月份、換看法才跑動畫，打字重算不跑
  function drawMonth(){
    S.open = ""; S.lis.clear(); keepWork();
    if(!S.ym){ S.book = null; $("out").replaceChildren(h("div", { class: "empty" }, h("p", { text: "貼上班表以後，這裡會列出每一天要填的時段和時數。" }), h("button", { type: "button", class: "btn line", "data-guide": "salary", text: "看教學" }))); drawStat(); drawBar(); return; }
    calc();
    const cal = S.view === "cal", ul = h("ol", { class: "days " + S.view });
    for(const x of S.book.days){
      const li = h("li", null, h("div", { class: "day-b" }, h("button", { type: "button", class: "hit", "aria-expanded": "false", "aria-labelledby": "in" + x.d, onclick: ()=> toggle(x.iso) }), h("div", { class: "in", id: "in" + x.d })), h("div", { class: "day-n" }));
      S.lis.set(x.iso, li); paint(li, x); ul.append(li);
    }
    if(cal) ul.firstChild.style.gridColumnStart = S.book.days[0].w + 1;
    drawHead();
    $("out").replaceChildren(headBox, h("div", { class: cal ? "cap week" : "cap", "aria-hidden": "true" }, (cal ? [...C.WEEK] : ["日期", "預排班表", "實際上班", "時數"]).map((text)=> h("span", { text }))), ul, ...(cal ? [panel, todo] : []));
    panel.replaceChildren(); drawUnder();
    if(seen !== S.ym + S.view){ seen = S.ym + S.view; A.play(ul, "swap"); }
    drawStat(); drawBar();
  }

  // 執照費：不在薪資單上，但總薪資和平均時薪要算進去（使用者指定）。金額在加密的 extra.json 那句話裡，不能寫在這裡
  const feeOf = ()=> Number((/\d[\d,]*/.exec(S.extra.totalNote || "") || ["0"])[0].replace(/,/g, ""));
  const averageOf = (total, hours)=> hours ? Math.round(total / hours) : 0;   // 平均時薪：總薪資除以計薪時數，下面那列和統計用同一個

  /* ---------- 每一天的上面：這個月的統計 ---------- */
  const SORT = { day: ["kd", "白班"], night: ["kn", "夜診"], sat: ["ks", "週六班"], off: ["kh", "假日班"] };
  const num = (value, unit)=> [h("b", { text: fmt(value) }), " " + unit];
  // 班別：一種一條，長條只比長短，數字都寫出來
  function bars(sorts){
    const max = Math.max(...sorts.map((o)=> o.hours));
    return h("ul", { class: "bars" }, sorts.map((o)=>{ const [tone, name] = SORT[o.key], bar = h("i"); bar.style.width = (max ? o.hours / max * 100 : 0) + "%"; return h("li", { class: tone }, h("span", { text: name }), h("span", { class: "tr", "aria-hidden": "true" }, bar), h("span", null, num(o.hours, "小時")), h("small", { text: o.times + " 次" })); }));
  }
  function drawStat(){
    const el = $("stat"), b = S.book, s = b && S.nums, f = S.form && S.form.info, p = f && b ? C.pay(b.sum, f) : null, fee = feeOf(); S.stat = !!s && s.days > 0;
    el.hidden = !S.stat; if(!S.stat){ el.replaceChildren(); return; }
    const fact = (name, value, unit, note)=> h("div", null, h("dt", { text: name }), h("dd", null, num(value, unit), note ? h("small", { text: note }) : null));
    const part = (title, body)=> h("div", null, h("h3", { text: title }), body), row = (a, t, m)=> h("tr", null, h("th", { scope: "row", text: a }), h("td", { class: "how", text: t }), h("td", { text: m })), line = (a, m, cls)=> h("tr", { class: cls || null }, h("th", { scope: "row", colspan: "2", text: a }), h("td", { text: m }));
    el.replaceChildren(h("div", { class: "head-t" }, h("h2", { id: "stat-h", tabindex: "-1", text: b.m + " 月統計" }), monthSeg()),
      h("dl", { class: "facts" },
        fact("上班天數", s.days, "天", s.ahead ? "其中 " + s.ahead + " 天還沒上" : ""),
        fact("上班時數", s.hours, "小時", s.paid !== s.hours ? "計薪 " + fmt(s.paid) + " 小時" : ""),
        fact("平均一天", Math.round(s.hours / s.days * 10) / 10, "小時"),
        fact("最多連續上班", s.streak, "天"),
        fact("扣掉的休息時間", C.round2(s.rest / 60), "小時"),
        p && s.paid ? fact("平均時薪", averageOf(p.total + fee, s.paid), "元", fee ? "含獎勵金與執照費" : "含獎勵金") : null),
      h("div", { class: "parts" },
        p ? part("金額", h("table", null, h("tbody", null, RATES.filter(([c])=> b.sum[c] > 0).map(([c, r])=> row("×" + r, fmt(b.sum[c]) + " 小時", fmt(p[c]))), row("獎勵金", fmt(f.bonus1) + " + " + fmt(f.bonus2), fmt(f.bonus1 + f.bonus2)), ...(fee ? [line("薪資單（不含執照費）", fmt(p.total), "sub"), line("執照費", fmt(fee))] : []), line("總薪資", fmt(p.total + fee) + " 元", "all")))) : null,
        part("班別", bars(s.sorts))));
  }
  function toStat(){ $("stat").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); $("stat-h").focus({ preventScroll: true }); }

  /* ---------- 最下面：金額和下載 ---------- */
  const badDays = ()=> S.book.days.filter(isBad), left = ()=> S.book.days.reduce((n, x)=> n + x.notes.filter((k)=> k.level === "bad").length, 0);   // left：還有幾件紅色、黃色的沒處理
  function drawBar(){
    const old = $("bar").querySelector(".tot b"), before = old ? old.textContent : "", num = ()=> $("bar").querySelector(".num"), n = num() ? num().textContent : "";
    paintBar(); if(n && num() && num().textContent !== n) A.play(num(), "bump"); const now = $("bar").querySelector(".tot b"); if(before && now && now.textContent !== before) A.play(now, "bump");   // 金額變了，跳一下
  }
  function paintBar(){
    const bar = $("bar"), b = S.book, f = S.form && S.form.info;
    bar.hidden = !b; document.body.classList.toggle("has-bar", !!b);
    if(!b) return;
    const s = b.sum, hours = C.round2(s.n + s.g + s.h + s.i + s.j), bad = left(), p = f ? C.pay(s, f) : null, fee = feeOf();
    // 下載後提醒打開再確認一次，留著等人按「知道了」，不會自己消失（使用者指定要提醒）
    const done = S.done ? h("div", { class: "done", role: "alert" }, h("p", null, h("b", { text: "已下載 " + S.done + "的薪資單" }), h("span", { text: "請打開 Excel 再確認一次姓名、時數和總金額。" })), S.openFile ? h("button", { type: "button", text: "打開", onclick: ()=> S.openFile().catch(()=> say("手機裡沒有能開 Excel 的 App。檔案在「下載」資料夾。", true)) }) : null, h("button", { type: "button", text: "知道了", onclick: ()=>{ S.done = ""; drawBar(); $("bar").querySelector(".btn").focus({ preventScroll: true }); } })) : "";
    bar.replaceChildren(done, h("div", { class: "bar-in" },
      h("div", { class: "sum" },
        h("p", { class: "tot" }, h("span", { text: p ? "總薪資" : "總時數" }), h("b", { text: p ? fmt(p.total + fee) + " 元" : fmt(hours) + " 小時" }), p && fee ? h("small", { text: "薪資單（不含執照費）" + fmt(p.total) + " 元" }) : null),
        h("p", { class: "det" }, p ? "計薪 " + fmt(hours) + " 小時" + (hours ? "，平均時薪 " + fmt(averageOf(p.total + fee, hours)) + " 元" : "") : "空白薪資單還沒讀到，先只算時數", S.stat ? h("button", { type: "button", class: "to", text: "看統計", onclick: toStat }) : null)),
      h("button", { type: "button", class: "btn" + (S.sure ? " sure" : ""), "aria-label": S.sure || !bad ? null : "下載 Excel，還有 " + bad + " 件要確認", onclick: download }, S.sure ? "還有 " + bad + " 件要確認，照樣下載" : "下載 Excel", !S.sure && bad ? h("span", { class: "num", "aria-hidden": "true", text: String(bad) }) : null)));
  }
  async function download(){
    settle(); if(S.done){ S.done = ""; drawBar(); }
    const b = S.book, me = info(), miss = ME.filter(([k])=> !me[k]);
    if(miss.length){ askMe(miss); return; }
    if(badDays().length && !S.sure){ S.sure = true; drawBar(); $("bar").querySelector(".btn").focus(); const at = placeOf(badDays()[0]); look(at); A.play(at.querySelector(".nt.bad") || at, "look"); return; }
    S.sure = false;
    try{
      const u8 = await X.fill(S.form, { rows: b.days.map((x)=> C.cells(x, me.job)), sum: b.sum, pay: C.pay(b.sum, S.form.info), info: me, y: b.y, m: b.m });
      const name = (b.y - 1911) + String(b.m).padStart(2, "0") + "部分工時人員薪資申請單" + "_" + me.name.replace(/[\\/:*?"<>|]/g, "") + ".xlsx";
      const got = await A.save(new File([u8], name, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })); if(!got){ drawBar(); return; }   // 自己取消的
      $("say").classList.remove("is-on"); S.openFile = got.open || null; S.done = (b.y - 1911) + " 年 " + b.m + " 月";
    }catch(e){ say("沒有做出檔案，請重新整理再試一次。", true); }
    drawBar();
  }

  /* ---------- 開始 ---------- */
  window.SalaryLock.unlock().then(async (files)=>{
    S.form = await X.readForm(files["form.xlsx"]); if(files["positions.json"]) S.times = JSON.parse(new TextDecoder().decode(files["positions.json"]));
    if(files["extra.json"]) S.extra = JSON.parse(new TextDecoder().decode(files["extra.json"]));   // 執照費那句話（totalNote，見 feeOf）、班表和人資系統的網址
    S.me = fresh();
    try{ const k = JSON.parse(localStorage.getItem(KEY) || "null"); if(k) for(const [f] of ME) if(typeof k[f] === "string") S.me[f] = k[f]; }catch(e){}
    drawInputs(); try{ openWork(); }catch(e){ S.hr = []; S.roster = []; S.edits = {}; S.ym = ""; for(const k in BOX) BOX[k].box.value = ""; try{ localStorage.removeItem(WORK); }catch(x){} }
    ready = true; drawMonth();
  });
})();
