/* schedule.js — /pt/schedule.html：每個人點選自己有空的班，選好匯出一張月曆圖片。互相看不到（使用者指定）：
   選的班只記在自己的瀏覽器（localStorage "pt-wishes"），不上傳；姓名跟薪資申請單共用（"salary-info"）。規則在 wishes.js。 */
(function(){
  "use strict";
  const A = window.PtApp, W = window.PtWishes, C = window.SalaryCalc, INFO = "salary-info", KEEP = "pt-wishes";
  const $ = (id)=> document.getElementById(id);
  function h(tag, props, ...kids){
    const el = document.createElement(tag);
    for(const k in props || {}){ const v = props[k]; if(v === null || v === undefined || v === false) continue; if(k === "class") el.className = v; else if(k === "text") el.textContent = v; else if(k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v); }
    for(const k of kids.flat()) if(k !== null && k !== undefined && k !== false) el.append(k);
    return el;
  }
  const p2 = (n)=> String(n).padStart(2, "0"), now = new Date(), THIS = now.getFullYear() + "-" + p2(now.getMonth() + 1), TODAY = THIS + "-" + p2(now.getDate());
  const title = (ym)=> (+ym.slice(0, 4) - 1911) + " 年 " + +ym.slice(5) + " 月";
  const S = { ym: W.addMonths(THIS, 1), name: "", all: {}, picks: new Set(), notes: W.cleanNotes(), btns: new Map(), cols: [], undo: null, warned: false };   // all：{ "2027-01": { picks: ["04d", …], notes: { n, d, s } } }
  let sayT = 0;
  function say(text, bad){ const el = $("say"); el.textContent = text; el.classList.toggle("is-bad", !!bad); el.classList.add("is-on"); clearTimeout(sayT); sayT = setTimeout(()=> el.classList.remove("is-on"), 4500); }

  /* ---------- 記在自己的瀏覽器 ---------- */
  const read = (key)=>{ try{ const v = JSON.parse(localStorage.getItem(key) || "null"); return v && typeof v === "object" ? v : {}; }catch(e){ return {}; } };
  function keep(key, v){ try{ localStorage.setItem(key, JSON.stringify(v)); }catch(e){ if(!S.warned){ S.warned = true; say("這個瀏覽器不讓網頁記東西，關掉前先匯出圖片。", true); } } }
  const used = ()=> S.picks.size > 0 || W.notesFor([], S.notes).length > 0;   // 這個月有沒有填東西
  function keepPicks(){
    S.all = read(KEEP);   // 另一個分頁可能改了別的月份
    for(const ym in S.all) if(ym < THIS) delete S.all[ym];
    if(used()) S.all[S.ym] = { picks: [...S.picks].sort(), notes: S.notes }; else delete S.all[S.ym];
    keep(KEEP, S.all);
  }

  /* ---------- 畫面 ---------- */
  const btn = (text, onclick, cls, label)=> h("button", { type: "button", class: cls, text, onclick, "aria-label": label }), box = {};
  function build(){
    box.title = h("h2", { "aria-live": "polite" }); box.prev = btn("‹", ()=> go(-1), "step", "上個月"); box.next = btn("›", ()=> go(1), "step", "下個月");
    box.name = h("input", { id: "me-name", type: "text", autocomplete: "off", value: S.name, oninput: ()=>{ S.name = box.name.value.trim(); box.name.removeAttribute("aria-invalid"); keep(INFO, Object.assign(read(INFO), { name: S.name })); } });
    box.sum = h("p", { class: "sum-w", role: "status" }); box.wipe = btn("清掉", wipe, "link"); box.body = h("div");
    box.notes = ["n", "d", "s"].map((k)=>{ const inp = h("input", { id: "nt-" + k, type: "text", autocomplete: "off", maxlength: "80", placeholder: W.ALL, oninput: ()=>{ S.notes = W.cleanNotes(Object.assign({}, S.notes, { [k]: inp.value })); keepPicks(); sync(); }, onblur: ()=>{ inp.value = S.notes[k]; } }); return [k, inp]; });
    $("out").replaceChildren(
      h("div", { class: "head" }, h("div", { class: "head-t" }, h("div", { class: "mon" }, box.prev, box.title, box.next), btn("匯出圖片", save, "btn")),
        h("div", { class: "who" }, h("div", { class: "f" }, h("label", { for: "me-name", text: "姓名" }), box.name), box.sum, box.wipe)), box.body,
      h("div", { class: "notes" }, h("h3", { text: "備註" }), h("p", { text: "選的日子都可以排，就留「全排」；如果只是列出有空的時間，寫下想怎麼排，例如「排 4 個班就好」。" }),
        h("div", { class: "notes-f" }, box.notes.map(([k, inp])=> h("div", { class: "f k" + k }, h("label", { for: "nt-" + k, text: W.NAME[k] }), inp)))));
  }
  function go(n){ S.ym = W.addMonths(S.ym, n); draw(); A.play(box.body, n > 0 ? "from-r" : "from-l"); A.play(box.title, "swap"); }
  // 清掉以後同一個按鈕變成「復原」，選了別的或寫了備註才消失
  function wipe(){
    const u = S.undo; S.undo = u ? null : { ym: S.ym, picks: [...S.picks], notes: S.notes };
    S.picks = new Set(u ? u.picks : []); S.notes = u ? u.notes : W.cleanNotes(); keepPicks(); draw(); say(title(S.ym) + (u ? "選的班和備註都回來了。" : "選的班和備註都清掉了。"));
  }
  // 一整排都選了就全部取消，不然就補滿
  function tapAll(list){ const all = list.every((c)=> S.picks.has(c)), hit = list.filter((c)=> S.picks.has(c) === all); for(const c of hit) if(all) S.picks.delete(c); else S.picks.add(c); keepPicks(); sync(); for(const c of hit) A.play(S.btns.get(c), "tap"); }
  function tap(c){ if(!S.picks.delete(c)) S.picks.add(c); keepPicks(); sync(); A.play(S.btns.get(c), "tap"); }
  function sync(){
    for(const [c, b] of S.btns) b.setAttribute("aria-pressed", String(S.picks.has(c)));
    for(const [list, b] of S.cols) b.setAttribute("aria-pressed", String(list.length > 0 && list.every((c)=> S.picks.has(c))));
    if(used() || (S.undo && S.undo.ym !== S.ym)) S.undo = null; box.wipe.textContent = S.undo ? "復原" : "清掉";
    box.sum.textContent = W.words([...S.picks]) || "這個月還沒選"; box.wipe.hidden = !used() && !S.undo;
  }
  function draw(){
    S.all = read(KEEP); const got = S.all[S.ym] || {}; S.picks = new Set(W.clean(S.ym, got.picks)); S.notes = W.cleanNotes(got.notes); S.btns.clear();
    for(const [k, inp] of box.notes) if(document.activeElement !== inp) inp.value = S.notes[k];
    box.title.textContent = title(S.ym); box.prev.disabled = S.ym <= THIS; box.next.disabled = S.ym >= W.LAST;
    const ul = h("ol", { class: "grid" }, Array.from({ length: W.daysIn(S.ym) }, (_, i)=> i + 1).map((d)=>{
      const past = S.ym + "-" + p2(d) < TODAY, kinds = W.kindsOn(S.ym, d), f = W.holiday(S.ym, d);
      return h("li", { class: [past || !kinds.length ? "no" : "", f ? "fest" : ""].join(" ").trim() || null }, h("div", { class: "day-h" }, h("b", { text: String(d) }), f ? h("small", { text: f.short, title: f.name }) : null),
        kinds.map((k)=>{ const c = W.code(d, k), b = h("button", { type: "button", class: "pick k" + k, text: W.NAME[k], disabled: past, "aria-label": +S.ym.slice(5) + " 月 " + d + " 日（" + C.WEEK[W.dow(S.ym, d)] + "）" + (f ? f.name + " " : "") + W.NAME[k], onclick: ()=> tap(c) }); S.btns.set(c, b); return b; }));
    }));
    ul.firstChild.style.gridColumnStart = W.dow(S.ym, 1) + 1;
    // 最上面一列：一次選一整排。週日沒有班，那一格放說明
    S.cols = []; const first = Array.from({ length: 7 }, (_, i)=> i + 1), cols = h("div", { class: "cols-all", role: "group", "aria-label": "一次選一整排" }, h("span", { text: "整排" }), [1, 2, 3, 4, 5, 6].map((w)=> h("div", null, W.kindsOn(S.ym, first.find((d)=> W.dow(S.ym, d) === w)).map((k)=>{
      const list = W.column(S.ym, w, k, TODAY), b = h("button", { type: "button", class: "pick all k" + k, text: W.NAME[k], disabled: !list.length, "aria-label": "每個週" + C.WEEK[w] + "的" + W.NAME[k], onclick: ()=> tapAll(list) }); S.cols.push([list, b]); return b; }))));
    box.body.replaceChildren(h("div", { class: "cap week", "aria-hidden": "true" }, [...C.WEEK].map((text)=> h("span", { text }))), cols, ul); sync();
  }

  /* ---------- 匯出圖片：固定用淺色，傳出去誰看都一樣 ---------- */
  // 標題只有年月和姓名，不寫班數和日期（使用者指定）。三種班的顏色跟 schedule.css 一樣
  const COLOR = { d: ["#f3b340", "#33240a"], n: ["#1f5fc4", "#ffffff"], s: ["#0f7464", "#ffffff"] };
  function picture(ym, picks, name, notes){
    const INK = "#1b2130", SOFT = "#59616f", ROW = "#f2f4f7", RED = "#b3261e", M = 48, GAP = 10, WIDE = 1240, TOP = 146, HIGH = 144, PAD = 12, CHIP = 104, LINE = 34, cw = (WIDE - 2 * M - 6 * GAP) / 7;
    const n = W.daysIn(ym), lead = W.dow(ym, 1), weeks = Math.ceil((lead + n) / 7), cv = document.createElement("canvas"), g = cv.getContext("2d");
    const font = (w, s)=>{ g.font = w + " " + s + 'px "Noto Sans TC", "PingFang TC", "Noto Sans CJK TC", "Microsoft JhengHei", sans-serif'; };
    const wrap = (s)=>{ const out = [""]; for(const c of s){ if(g.measureText(out[out.length - 1] + c).width > WIDE - 2 * M - CHIP - 18) out.push(""); out[out.length - 1] += c; } return out; };
    font(500, 23); const says = W.notesFor(picks, notes).map((k)=> [k, wrap(notes[k])]), end = TOP + weeks * (HIGH + GAP) - GAP;
    const tall = end + (says.length ? 78 : 0) + says.reduce((a, [, l])=> a + l.length * LINE + 14, 0) + M - (says.length ? 14 : 0);
    cv.width = WIDE * 2; cv.height = tall * 2; g.scale(2, 2); g.fillStyle = "#fff"; g.fillRect(0, 0, WIDE, tall);   // 改大小會把字型和比例清掉，所以量完字才設
    const text = (s, x, y, color, align, max)=>{ g.fillStyle = color; g.textAlign = align || "left"; g.fillText(s, x, y, max); };
    const card = (x, y, w, t, r, color)=>{ g.fillStyle = color; g.beginPath(); if(g.roundRect) g.roundRect(x, y, w, t, r); else g.rect(x, y, w, t); g.fill(); };
    const chip = (k, x, y, w, t)=>{ card(x, y, w, t, 10, COLOR[k][0]); font(700, 21); text(W.NAME[k], x + w / 2, y + t / 2 + 7.500, COLOR[k][1], "center"); };
    font(700, 40); text(title(ym), M, 80, INK); text(name, WIDE - M, 80, INK, "right", 700);
    font(600, 20); [...C.WEEK].forEach((t, i)=> text(t, M + i * (cw + GAP) + cw / 2, 130, SOFT, "center"));
    for(let d = 1; d <= n; d++){
      const i = lead + d - 1, x = M + i % 7 * (cw + GAP), y = TOP + Math.floor(i / 7) * (HIGH + GAP), f = W.holiday(ym, d), kinds = W.kindsOn(ym, d);
      card(x, y, cw, HIGH, 14, ROW); font(700, 22); text(String(d), x + PAD, y + 32, f ? RED : kinds.length ? INK : SOFT);
      if(f){ const dx = g.measureText(String(d)).width + 8; font(600, 15); text(f.name, x + PAD + dx, y + 31, RED, "left", cw - 2 * PAD - dx); }
      kinds.forEach((k, j)=>{ if(picks.includes(W.code(d, k))) chip(k, x + PAD, y + 46 + j * 44, cw - 2 * PAD, 38); });   // 白班固定在上、夜診在下
    }
    let y = end + 78; if(says.length){ font(700, 24); text("備註", M, end + 50, INK); }
    for(const [k, list] of says){ chip(k, M, y - 2, CHIP, 38); font(500, 23); list.forEach((s, i)=> text(s, M + CHIP + 18, y + 25 + i * LINE, INK)); y += list.length * LINE + 14; }
    return cv;
  }
  async function save(){
    if(!S.name){ box.name.setAttribute("aria-invalid", "true"); box.name.focus(); say("還沒填姓名。", true); return; }
    if(!used()){ say(title(S.ym) + "還沒選班。", true); return; }
    const m = title(S.ym), file = m.replace(/ /g, "") + "_" + S.name.replace(/[\\/:*?"<>|]/g, "") + ".png";
    const cv = picture(S.ym, [...S.picks].sort(), S.name, S.notes), blob = await new Promise((done)=> cv.toBlob(done, "image/png")); if(!blob){ say("沒有做出圖片，再試一次。", true); return; }
    // 手機：先秀出圖片，讓人選怎麼存；電腦：直接下載
    const f = new File([blob], file, { type: "image/png" });
    if(A.native || matchMedia("(pointer: coarse)").matches){ show(m, cv.toDataURL("image/png"), f); return; }
    await A.save(f); say("已下載 " + m + "的圖片。");
  }

  // 手機三種存法：下載、分享、長按。不能只靠分享：Android 的分享選單常常沒有「儲存圖片」；LINE 這類 App 內建的瀏覽器不能下載，只能長按（所以圖片用 data:，不用 blob:）
  // 裝成 App 的：Android 直接存進相簿；iPhone 從主畫面打開的，用分享選單存
  function show(m, src, f){
    const home = A.ios && A.installed && A.canShare(f);
    const hint = h("p", { role: "status", text: A.inApp ? "這個 App 裡不能下載，請長按圖片儲存。不行的話，改用手機的瀏覽器打開這一頁再選一次。" : A.native ? "按「存到相簿」，圖片會存進手機的相簿。" : home ? "按「儲存或分享」，選「儲存影像」就會存進照片。" : "也可以長按圖片，直接存進相簿。" });
    const down = async ()=>{ try{ const got = await A.save(f); if(!got) return; hint.textContent = A.native ? "已存到相簿的「" + got.folder + "」。" : "已開始下載。找不到的話，長按圖片儲存。"; }catch(e){ hint.textContent = "沒有存成功，改按「分享」試試。"; } };
    const share = async ()=>{ try{ await A.share(f); }catch(e){ hint.textContent = "這裡不能分享，請" + (A.inApp ? "" : "按「下載圖片」或") + "長按圖片儲存。"; } };
    const dlg = A.sheet(m + "的圖片", h("img", { src, alt: m + " " + S.name + "選的班" }), hint,
      h("div", { class: "shot-b" }, A.inApp || home ? null : btn(A.native ? "存到相簿" : "下載圖片", down, "btn"), A.canShare(f) ? btn(home ? "儲存或分享" : "分享", share, home ? "btn" : "btn line") : null, btn("關閉", ()=> dlg.leave(), "btn line")));
  }

  /* ---------- 開始 ---------- */
  window.SalaryLock.unlock().then(()=>{ const n = read(INFO).name; S.name = typeof n === "string" ? n.trim() : ""; build(); draw(); addEventListener("storage", (e)=>{ if(e.key === KEEP) draw(); }); });
})();
