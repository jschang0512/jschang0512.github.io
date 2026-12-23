/* guide.js — 薪資申請單、預排班表的「教學」：一段會自己播放的示範，按了才載入（app.js）。
   全部是假資料，畫在視窗裡的小樣上，不會動到使用者正在填的東西。真的畫面改了字或步驟，這裡也要跟著改。
   時薪、獎勵金這些不能寫在這裡（檔案是公開的），金額用一看就知道是假的 12,345。
   等待、移動、打字都是動畫（Web Animations），所以能一起暫停。「減少動態效果」：不播放，每一步直接給做完的樣子，自己按下一步。 */
(function(){
  "use strict";
  const A = window.PtApp, calm = matchMedia("(prefers-reduced-motion: reduce)"), OUT = "cubic-bezier(.2, .8, .3, 1)";
  const h = (tag, cls, ...kids)=>{ const e = document.createElement(tag); if(cls) e.className = cls; e.append(...kids.flat().filter((k)=> k !== null && k !== undefined && k !== false)); return e; };
  const svg = (d)=>{ const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path"); s.setAttribute("viewBox", "0 0 24 24"); p.setAttribute("d", d); s.append(p); return s; };
  // hide：不佔位置；clear：位置先留著，出現時別的東西不會跳
  const hide = (...list)=> list.forEach((e)=>{ e.hidden = true; }), clear = (...list)=> list.forEach((e)=>{ e.style.visibility = "hidden"; }), on = (e, yes)=> e.classList.toggle("on", yes !== false);

  /* ---------- 播放 ---------- */
  function player(label, scenes){
    const stage = h("div", "stage"), bars = scenes.map(()=> h("i")), title = h("h2"), text = h("p"), last = scenes.length - 1; stage.setAttribute("aria-hidden", "true");
    const btn = (cls, t, fn)=>{ const b = h("button", cls, t); b.type = "button"; b.addEventListener("click", fn); return b; };
    let at = 0, run = null, paused = false, ended = false;
    const prev = btn("btn line", "上一步", ()=> go(at - 1)), mid = btn("btn line", "暫停", ()=>{ if(ended) return go(0); paused = !paused; run.hold(paused); sync(); }), next = btn("btn", "下一步", ()=> at === last ? d.leave() : go(at + 1));
    const x = btn("g-x", "", ()=> d.leave()); x.setAttribute("aria-label", "關閉教學"); x.append(svg("M6 6l12 12M18 6L6 18"));
    const say = h("div", "g-say", title, text), top = h("div", "g-top", h("div", "g-bars", bars), x); say.setAttribute("aria-live", "polite"); bars[0].parentNode.setAttribute("aria-hidden", "true");
    const d = A.sheet(label, top, stage, say, h("div", "shot-b", prev, mid, next)); d.classList.add("guide"); d.addEventListener("close", ()=> run.stop());
    d.addEventListener("keydown", (e)=>{ if(e.key === "ArrowRight" && at < last) go(at + 1); if(e.key === "ArrowLeft" && at > 0) go(at - 1); });
    function sync(){ prev.disabled = at === 0; mid.hidden = calm.matches; mid.textContent = ended ? "再看一次" : paused ? "播放" : "暫停"; next.textContent = at === last ? "知道了" : "下一步"; }

    // 一幕的時鐘。停掉的那一幕，後面的步驟就不會再跑
    function clock(){
      const live = new Set(), finger = h("div", "g-finger", h("i"), h("i")); let off = false, pos = null; finger.hidden = true;
      const track = (a)=>{ live.add(a); if(paused) a.pause(); const p = a.finished.then(()=>{ live.delete(a); if(off) throw new Error("stop"); }); p.catch(()=>{}); return p; };
      const wait = (ms)=> calm.matches ? Promise.resolve() : track(stage.animate(null, { duration: ms }));
      const move = (el, frames, ms, easing)=> calm.matches ? Promise.resolve() : track(el.animate(frames, { duration: ms, easing: easing || OUT }));
      const show = (el, y)=>{ el.hidden = false; el.style.visibility = ""; return move(el, [{ opacity: 0, transform: "translateY(" + (y === undefined ? 8 : y) + "px)", offset: 0 }], 280); };
      async function point(el, x, y, ms){
        const a = stage.getBoundingClientRect(), b = el.getBoundingClientRect(), css = (p)=> "translate(" + p[0] + "px, " + p[1] + "px)";
        const to = [b.left - a.left + b.width * (x === undefined ? .5 : x), b.top - a.top + b.height * (y === undefined ? .5 : y)], from = pos || [stage.clientWidth * .8, stage.clientHeight + 24];
        finger.hidden = calm.matches; finger.style.transform = css(to); pos = to; await move(finger, [{ transform: css(from) }, { transform: css(to) }], ms || 560, "cubic-bezier(.45, .05, .3, 1)");
      }
      async function tap(el, x, y){
        await point(el, x, y); move(finger.firstChild, [{ opacity: .9, transform: "scale(.7)" }, { opacity: 0, transform: "scale(1.9)" }], 420); move(el, [{}, { transform: "scale(.94)" }, {}], 220);
        await move(finger.lastChild, [{}, { transform: "scale(.72)" }, {}], 220);
      }
      const leave = async ()=>{ if(finger.hidden) return; await move(finger.lastChild, [{ opacity: 0, offset: 1 }], 240); finger.hidden = true; };   // 做完就讓開，不要蓋住結果
      async function type(el, s, ms){ el.textContent = ""; el.classList.add("is-typing"); await wait(200); for(const c of s){ el.textContent += c; await wait(ms || 130); } await wait(200); el.classList.remove("is-typing"); }
      return { finger, wait, move, show, point, tap, type, leave, put: (...kids)=> stage.replaceChildren(...kids, finger), hold: (yes)=> live.forEach((a)=> yes ? a.pause() : a.play()), stop: ()=>{ off = true; live.forEach((a)=> a.cancel()); }, get off(){ return off; } };
    }
    async function go(i){
      if(run) run.stop(); at = i; paused = ended = false; const me = run = clock(), s = scenes[i];
      bars.forEach((b, n)=> on(b, n <= i)); title.textContent = (i + 1) + "／" + scenes.length + "　" + s.title; text.textContent = s.text; sync();
      try{ await s.play(me); await me.leave(); await me.wait(i < last ? 1900 : 700); }catch(e){ if(me.off) return; throw e; }
      if(me.off || calm.matches) return;
      if(i < last) go(i + 1); else { ended = true; sync(); }
    }
    go(0); next.focus();
  }

  /* ---------- 薪資申請單 ---------- */
  const field = (label, val, wide)=>{ const v = h("span", "g-in", val || ""); return { v, el: h("div", wide ? "wide" : "", h("span", "g-lb", label), v) }; };
  // 去複製：按「開啟網頁」，另一個網站滑進來。兩個網站照真的樣子畫，只有名字、員編和班是假的
  async function visit(t, name, hint, ex, site){
    const web = h("span", "g-b line", "開啟網頁"); hide(site); t.put(h("div", "g-card", h("div", "g-h", h("b", "", name), web), h("div", "g-soft", hint), h("div", "g-box is-empty", ex)), site); await t.wait(500);
    await t.tap(web); site.hidden = false; await t.move(site, [{ transform: "translateX(105%)", offset: 0 }], 340); await t.wait(600);
  }
  function sheet(cls, heads, rows){
    const tr = (tag, r)=> h("tr", "", r.map((c)=> h(tag, "", c))), body = rows.map((r)=> tr("td", r)), head = tr("th", heads), sel = h("i", "g-sel"), wrap = h("div", "g-tw", h("table", "", head, body), sel), copy = h("span", "g-pop", "複製"); hide(sel, copy);
    return { sel, wrap, copy, row: head, first: head.firstChild, last: body[body.length - 1].lastChild, view: h("div", "g-view " + cls, wrap) };
  }
  // 從左上角按住，拖到右下角，再複製。表格比畫面大就邊拖邊捲
  async function drag(t, s){
    const scale = (px)=> "scaleY(" + px / s.wrap.offsetHeight + ")", dx = Math.max(0, s.wrap.offsetWidth - s.view.clientWidth), dy = Math.max(0, s.wrap.offsetHeight - s.view.clientHeight), top = s.row.offsetHeight;
    await t.tap(s.first, .3); await t.wait(350); s.sel.hidden = false;
    if(dx + dy && !calm.matches){
      const mid = scale(s.view.clientHeight), far = "translate(" + (-dx - 14) + "px, " + (-dy - 14) + "px)";   // 多捲一點，看得出表格到底了
      s.sel.style.transform = mid; t.move(s.sel, [{ transform: scale(top), offset: 0 }], 1000); await t.point(s.view, .9, .88, 1000);
      s.sel.style.transform = ""; s.wrap.style.transform = far; t.move(s.sel, [{ transform: mid, offset: 0 }], 2000, "ease-in-out"); await t.move(s.wrap, [{ transform: "translate(0, 0)", offset: 0 }], 2000, "ease-in-out"); await t.point(s.last, .6, .5, 300);
    }else{ t.move(s.sel, [{ transform: scale(top), offset: 0 }], 1300); await t.point(s.last, .6, .6, 1300); }
    await t.wait(300); await t.show(s.copy); await t.tap(s.copy); s.copy.textContent = "已複製"; await t.leave();
  }
  async function copyRoster(t){
    const tab = (s)=> h("span", "", s), mine = tab("我的班"), old = tab("依位置"), all = tab("全部"), wait = h("div", "g-ph", h("i"), h("i"), h("i")), swap = ()=> h("span", "g-swap", "換班");
    const s = sheet("", ["日期", "班表", "位置", "上班時間", "檢核", ""], [["12/01（二）", "夜診/假日", "發1", "18:00–22:00", "✓", swap()], ["12/09（三）", "夜診/假日", "發1", "18:00–22:00", "✓", swap()], ["12/12（六）", "夜診/假日", "發1", "09:00–21:00", "✓", swap()]]), name = h("b", "g-mine", "小張 的班（2026-12，共 3 個）");
    const site = h("div", "g-site", h("div", "g-nav", h("b", "", "班表公告與換班"), h("span", "", "◀\uFE0E"), h("span", "g-ym", "2026-12"), h("span", "", "▶\uFE0E")), h("div", "g-tabs", old, tab("依藥師"), mine, tab("門診專案"), tab("換班紀錄"), h("i"), all, tab("門診"), tab("住院"), tab("夜診/假日")), wait, name, s.view, s.copy);
    on(old); on(all); hide(name, s.view); await visit(t, "班表", "從班表複製這個月的班，整段貼上", "12/01（二）　夜診/假日　發1　18:00–22:00", site);
    await t.tap(mine); on(old, false); on(mine); hide(wait); name.hidden = false; await t.show(s.view); await t.wait(700); await drag(t, s);
  }
  async function copyPunch(t){
    const item = (s)=> h("div", "", s), b9 = item("B9.考勤彙總表."), menu = h("div", "g-menu", item("B8.線上簽到簽退."), b9, item("B10.1.提前／延遲刷卡異常…")), hit = { 1: "1745,2204", 9: "1812,2203", 12: "0852,2104" };
    const rows = Array.from({ length: 31 }, (_, i)=>{ const d = i + 1, w = (d + 1) % 7, k = w === 6 ? "g-sat" : w ? "" : "g-sun", p = hit[d] || ""; return ["藥劑部", "12345", "小張", h("span", "", "115/12/" + String(d).padStart(2, "0") + "(", h("span", k, "日一二三四五六"[w]), ")"), w === 6 ? "T 休息日" : w ? "8-5 H正常班8-5" : "O 例假日", p.slice(0, 4), "", w % 6 ? "(單位主管、兼職人員)" : "", "", "", p, ""]; });
    const s = sheet("g-hrs", ["部門", "員工編號", "姓名", "日期", "班別", "刷卡", "出卡", "異常", "請假(借休)", "加班(積休)", "刷卡資料", "補刷卡"], rows), site = h("div", "g-site g-hrsite", menu, s.view, s.copy);
    hide(s.view); await visit(t, "人資系統打卡紀錄", "在考勤彙總表全選複製，整段貼上", "115/12/01(二)　…　1745,2204", site);
    await t.tap(b9, .3); on(b9); await t.wait(250); hide(menu); await t.show(s.view); await t.wait(900); await drag(t, s);
  }
  // 貼回來。who：打卡紀錄會順便把姓名、員編帶到上面
  const paste = (name, hint, ex, lines, got, who)=> async (t)=>{
    const val = h("span", "g-soft", "貼上打卡紀錄會自動填"), me = who ? h("div", "g-who1", "姓名、員編", val) : null;
    const note = h("div", "g-soft", hint), box = h("div", "g-box is-empty", ex), glue = h("span", A.canPaste ? "g-b line g-glue" : "g-pop", "貼上");
    if(!A.canPaste) hide(glue); t.put(...(me ? [me] : []), h("div", "g-card", h("div", "g-h", h("b", "", name), h("span", "g-b line", "開啟網頁")), note, h("div", "g-wrap", box, glue))); await t.wait(500);
    if(!A.canPaste){ await t.tap(box, .3, .4); await t.show(glue); } await t.tap(glue); glue.hidden = true;
    box.classList.remove("is-empty"); box.replaceChildren(...lines.map((s)=> h("div", "", s))); note.textContent = got; note.className = "g-ok"; t.move(note, [{ opacity: 0, offset: 0 }], 300); await t.move(box, [{ opacity: .2, offset: 0 }], 300);
    if(who){ await t.leave(); val.textContent = who; val.className = "g-ok"; t.move(me, [{}, { transform: "scale(1.03)" }, {}], 420); await t.move(val, [{ opacity: 0, transform: "translateY(8px)", offset: 0 }], 320); await t.wait(500); }
  };
  const ROSTER = ["12/01（二）　夜診/假日　發1　18:00–22:00", "12/09（三）　夜診/假日　發1　18:00–22:00", "12/12（六）　夜診/假日　發1　09:00–21:00"], PUNCH = ["12345　小張　115/12/01(二)　…　1745,2204", "12345　小張　115/12/09(三)　…　1812,2203", "12345　小張　115/12/12(六)　…　0852,2104"];
  function day(d, w, plan, punch, hours, more){
    const hr = h("div", "g-hr", h("b", "", hours), (more || []).map((s, i, l)=> h("small", i < l.length - 1 ? "g-ot" : "", s))), pl = h("b", "", plan), act = h("b", "", plan), row = h("div", "", h("div", "", h("b", "", d), " " + w), h("div", "", pl, h("small", "", "發1")), h("div", "", act, punch && h("small", "", "打卡 ", punch.map((s, i)=> h("span", "", s + (i < punch.length - 1 ? "、" : ""))))), hr);
    return { row, hr, pl, act, el: h("div", "g-day", row) };
  }
  const LONG = ["2×1.34", "1×1.67", "休 60 分"];
  // 最下面的金額和下載；num：右上角還有幾件沒確認
  const bottom = (get, num)=>{ if(num) get.append(num); return h("div", "g-bar", h("div", "", h("small", "", "最後總金額"), h("b", "", "12,345 元")), get); };
  const gone = async (t, note, num)=>{ t.move(num, [{ opacity: 0, transform: "scale(.4)", offset: 1 }], 260); await t.move(note, [{ opacity: 0, transform: "translateY(-6px)", offset: 1 }], 220); hide(note, num); };
  async function check(t){
    const list = [day("1", "二", "1800-2200", null, "4"), day("9", "三", "1800-2200", null, "4")], num = h("i", "g-num", "2"), bar = bottom(h("span", "g-b", "下載 Excel"), num);
    const notes = ["21:50 就下班打卡，早了 10 分鐘，請確認。", "18:12 才上班打卡，晚了 12 分鐘，請確認。"].map((s, i)=>{ const ok = h("u", "", "沒問題"), el = h("div", "g-note", h("span", "", s), ok); list[i].el.append(el); return { el, ok }; }), look = (e)=> t.move(e, [{}, { transform: "scale(1.03)" }, {}], 500);
    const els = list.map((x)=> x.el); t.put(h("div", "g-list", els), bar); clear(...els, num); await t.wait(300);
    for(const e of els){ await t.show(e, 12); await t.wait(80); }
    num.style.visibility = ""; t.move(num, [{ transform: "scale(.3)", offset: 0 }], 300); await t.wait(900); await t.move(num, [{}, { transform: "scale(1.45)" }, {}], 520); await t.wait(700);
    await t.tap(notes[0].ok); await t.move(notes[0].el, [{ opacity: 0, transform: "translateY(-6px)", offset: 1 }], 220); hide(notes[0].el); num.textContent = "1"; t.move(num, [{ transform: "translateY(6px)", opacity: .3, offset: 0 }], 300);
    await look(notes[1].el); await t.wait(600); await t.tap(notes[1].ok); await gone(t, notes[1].el, num);
  }
  // 紅色：時數不是 0.5 的倍數，只提醒，要自己改。例子和「溫馨提醒」是使用者指定的
  async function red(t){
    const x = day("16", "三", "1400-1615\n1830-2200", null, "5.75"), note = h("div", "g-note is-red", h("span", "", "8 小時內最小單位是 0.5 小時，現在是 5 小時 45 分，請確認。")), num = h("i", "g-num", "1");
    const min = h("span", "", "15"), v = h("span", "g-in", "1400-16", min, "/1830-2200"); x.el.append(note, h("div", "g-two", h("div", "wide", h("span", "g-lb", "預排班表"), v))); t.put(x.el, bottom(h("span", "g-b", "下載 Excel"), num)); await t.wait(500);
    t.move(note, [{}, { transform: "scale(1.03)" }, {}], 500); await t.wait(1800); await t.tap(min, .5, .9); on(v); min.className = "g-mark"; await t.wait(500); await t.leave(); await t.wait(200);
    min.textContent = "0"; await t.wait(260); min.textContent = "00"; await t.wait(600); min.className = ""; on(v, false);
    for(const e of [x.pl, x.act]){ e.textContent = "1400-1600\n1830-2200"; t.move(e, [{ opacity: .2, offset: 0 }], 320); } x.hr.replaceWith(x.hr = day("", "", "", ["", ""], "5.5").hr); t.move(x.hr, [{ opacity: .2, transform: "translateY(6px)", offset: 0 }], 320); await gone(t, note, num);
  }
  async function change(t){
    const x = day("12", "六", "0900-2100", ["08:52", "21:04"], "11", LONG), a = field("預排班表", "0900-2100"), b = field("實際上班時段", "0900-2100"), opts = ["沒有", "30 分", "1 小時", "1.5 小時"].map((s)=> h("span", "", s)), form = h("div", "g-two", a.el, b.el, h("div", "wide", h("span", "g-lb", "扣掉的休息時間"), h("div", "g-seg", opts)));
    b.v.className = "g-ro"; on(opts[2]); hide(form); x.el.append(form); t.put(h("div", "g-card", x.el)); await t.wait(600);
    await t.tap(x.row, .45); await t.show(form); await t.wait(700); await t.tap(opts[1]); on(opts[2], false); on(opts[1]);
    x.hr.replaceWith(x.hr = day("", "", "", ["", ""], "11.5", ["2×1.34", "1.5×1.67", "休 30 分"]).hr); await t.move(x.hr, [{ opacity: .2, transform: "translateY(6px)", offset: 0 }], 320);
  }
  async function excel(t){
    const get = h("span", "g-b", "下載 Excel"), ok = h("span", "g-b", "知道了"), ticks = [], rows = [["姓名", "小張"], ["時數", "19.5 小時"], ["總金額", "12,345 元"]].map(([a, b])=>{ const k = svg("M5 13l4.500 4.500L19 7"); k.style.visibility = "hidden"; ticks.push(k); return h("div", "", h("span", "", a), h("span", "", b), k); });
    const file = h("div", "g-xls", rows), done = h("div", "g-done", h("div", "", h("b", "", "已下載 115 年 12 月的薪資單"), "請打開 Excel 再確認一次姓名、時數和總金額。"), ok), bar = bottom(get);
    clear(file, done); t.put(file, done, bar); await t.wait(500); await t.tap(get); await t.show(done, 20); await t.wait(1500); await t.show(file, 14);
    for(let i = 0; i < ticks.length; i++){ await t.point(rows[i], .75, .5, 420); ticks[i].style.visibility = ""; await t.move(ticks[i], [{ opacity: 0, transform: "scale(.4)", offset: 0 }], 220); await t.wait(200); }
    await t.tap(ok);
  }

  /* ---------- 預排班表 ---------- */
  async function month(t){
    const name = h("b", "g-mon", "116 年 2 月"), fwd = h("span", "g-step", "›"), who = h("span", "g-in");
    t.put(h("div", "g-card", h("div", "g-h", h("span", "g-step", "‹"), name, fwd), h("div", "g-who", h("span", "g-soft", "姓名"), who))); await t.wait(600);
    await t.tap(fwd); name.textContent = "116 年 3 月"; await t.move(name, [{ opacity: 0, transform: "translateX(18px)", offset: 0 }], 260); await t.wait(400); await t.tap(who, .75); await t.type(who, "小張", 260);
  }
  const WEEK = [..."日一二三四五六"].map((s)=> h("span", "", s)), KIND = { d: "白班", n: "夜診", s: "週六班" };
  async function pick(t){
    const by = {}, sum = h("div", "g-ok", "這個月還沒選"), count = { d: 0, n: 0, s: 0 };
    const cells = Array.from({ length: 14 }, (_, i)=> h("div", i % 7 ? "g-cell" : "g-cell no", h("b", "", String(i + 7)), (i % 7 === 0 ? "" : i % 7 === 6 ? "s" : "dn").split("").map((k)=> by[i + 7 + k] = h("span", "g-pick k" + k, KIND[k]))));
    t.put(h("div", "g-card", sum, h("div", "g-grid", WEEK, cells))); await t.wait(500);
    const hit = async (c)=>{ const b = by[c], k = c.slice(-1); await t.tap(b); const yes = !b.classList.contains("on"); on(b, yes); count[k] += yes ? 1 : -1; sum.textContent = Object.keys(KIND).filter((x)=> count[x]).map((x)=> KIND[x] + " " + count[x]).join("、"); await t.move(b, [{ transform: "scale(.86)", offset: 0 }], 200); };
    for(const c of ["9d", "10n", "13s", "16n"]) await hit(c);
    await t.wait(600); await hit("10n");
  }
  async function column(t){
    const by = {}, had = ["9d", "13s", "16n"], sum = h("div", "g-ok", "白班 1、夜診 1、週六班 1"), all = {};
    const top = h("div", "g-grid g-band", h("span", "", "整排"), [1, 2, 3, 4, 5, 6].map((w)=> h("div", "g-all", (w === 6 ? "s" : "dn").split("").map((k)=> all[w + k] = h("span", "g-pick k" + k, KIND[k])))));
    const cells = Array.from({ length: 14 }, (_, i)=> h("div", i % 7 ? "g-cell" : "g-cell no", h("b", "", String(i + 7)), (i % 7 === 0 ? "" : i % 7 === 6 ? "s" : "dn").split("").map((k)=> by[i + 7 + k] = h("span", "g-pick k" + k, KIND[k]))));
    had.forEach((c)=> on(by[c])); t.put(h("div", "g-card", sum, h("div", "g-grid", WEEK), top, h("div", "g-grid g-low", cells))); await t.wait(700);
    await t.tap(all["3n"]); on(all["3n"]); sum.textContent = "白班 1、夜診 6、週六班 1"; for(const c of ["10n", "17n"]){ on(by[c]); t.move(by[c], [{ transform: "scale(.86)", offset: 0 }], 200); } await t.leave(); await t.wait(700);
  }
  async function notes(t){
    const rows = ["n", "d", "s"].map((k)=>{ const v = h("span", "g-in", "全排"); return { v, el: h("div", "g-nt k" + k, h("b", "", KIND[k]), v) }; });
    t.put(h("div", "g-card", h("div", "g-h", h("b", "", "備註")), rows.map((r)=> r.el))); await t.wait(900); await t.tap(rows[0].v, .8); await t.type(rows[0].v, "排 4 個班就好", 150);
  }
  // 存圖片的按鈕每種裝置不一樣（schedule.js 的 show）：說明和畫面都跟著換
  const home = A.ios && A.installed, touch = A.native || matchMedia("(pointer: coarse)").matches, SAVE = A.inApp ? null : home ? "儲存或分享" : A.native ? "存到相簿" : "下載圖片";
  async function picture(t){
    const out = h("span", "g-b", "匯出圖片"), marks = { 0: "no", 3: "kn", 9: "kd", 10: "kn", 13: "ks", 16: "kn", 17: "kn", 24: "kn", 31: "kn" }, pic = h("div", "g-pic", h("div", "g-h", h("b", "", "116 年 3 月"), h("b", "", "小張")), h("div", "g-grid", Array.from({ length: 32 }, (_, i)=> h("i", marks[i] || ""))), h("div", "g-memo", h("b", "kn", "夜診"), "排 4 個班就好"));   // 3 月 1 日是星期一，第一格空著；選的班跟上面幾步一樣
    const main = touch && SAVE ? h("span", "g-b", SAVE) : null, sheet = h("div", "g-sheet", pic, touch ? h("div", "g-acts", main, !home && !A.inApp ? h("span", "g-b line", "分享") : null, h("span", "g-b line", "關閉")) : null), got = h("div", "g-ok", A.native ? "已存到相簿。" : home ? "已存進照片。" : touch ? "已開始下載。" : "已下載 116 年 3 月的圖片。");
    hide(sheet, got); sheet.append(got); t.put(h("div", "g-card", h("div", "g-h", h("b", "", "116 年 3 月"), out), h("div", "g-soft", "白班 1、夜診 6、週六班 1")), sheet); await t.wait(500);
    await t.tap(out); await t.show(sheet, 40); await t.wait(700); if(main) await t.tap(main); else if(touch){ await t.point(pic, .5, .6); await t.wait(900); } if(!A.inApp) await t.show(got);
  }

  const DEMO = {
    salary: ["薪資申請單教學", [
      { title: "複製班表", text: "按「開啟網頁」，點「我的班」，從左上角的「日期」選到右下角，再複製。", play: copyRoster },
      { title: "貼上班表", text: A.canPaste ? "回到這一頁，按格子裡的「貼上」。瀏覽器有問的話，選允許。" : "回到這一頁，貼到「班表」這一格。", play: paste("班表", "從班表複製這個月的班，整段貼上", "12/01（二）　夜診/假日　發1　18:00–22:00", ROSTER, "讀到 12 月 3 個班") },
      { title: "複製打卡紀錄", text: "在人資系統點「B9.考勤彙總表」，從左上角的「部門」選到最右下角，再複製。", play: copyPunch },
      { title: "貼上打卡紀錄", text: A.canPaste ? "一樣按「貼上」，姓名和員編會自動填好。" : "貼到這一格，姓名和員編會自動填好。", play: paste("人資系統打卡紀錄", "在考勤彙總表全選複製，整段貼上", "115/12/01(二)　…　1745,2204", PUNCH, "讀到 12 月 3 天", "小張　12345") },
      { title: "看黃色的地方", text: "黃色的請你確認，沒錯就按「沒問題」，會帶你到下一件。下載按鈕上的數字，是還沒確認的件數。", play: check },
      { title: "要改就點那一天", text: "時段、休息和倍率都能改。改預排班表，實際上班時段會跟著改。", play: change },
      { title: "紅色是時數單位不對", text: "8 小時內以 0.5 小時為單位，請自己改成 1600。溫馨提醒：盡量上滿半小時。", play: red },
      { title: "下載 Excel", text: "下載後打開檔案，再確認一次姓名、時數和總金額。", play: excel }] ],
    schedule: ["預排班表教學", [
      { title: "選月份、填姓名", text: "按左右箭頭換月份，姓名會寫在圖片上。", play: month },
      { title: "點有空的班", text: "點一下選起來，再點一次取消。", play: pick },
      { title: "一次選一整排", text: "按最上面「整排」的「夜診」，這個月同一個星期幾的夜診都會選起來，再按一次取消。", play: column },
      { title: "寫備註", text: "選的日子都可以排，就留「全排」；只是列出有空的時間，就寫下想怎麼排。", play: notes },
      { title: "匯出圖片", text: !touch ? "按「匯出圖片」，就會下載一張月曆圖片。" : A.inApp ? "按「匯出圖片」，再長按圖片儲存。" : "按「匯出圖片」，再按「" + SAVE + "」" + (home ? "，選「儲存影像」就會存進照片。" : "或「分享」。"), play: picture }] ]
  };
  window.PtGuide = (name)=> player(...DEMO[name]);
})();
