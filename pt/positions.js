/* positions.js — /pt/positions.html：每個位置每個時段做什麼。內容在加密的 vault.json（原檔 private/positions.json），這裡只負責顯示。
   網址 # 後面記著選了什麼（例如 #週六/P1、#週六/12:00），可以直接傳給別人。 */
(function(){
  "use strict";
  let D = null;
  const $ = (id)=> document.getElementById(id);
  const S = { day: "", name: "", slot: "" };   // slot 有值就是「看時段」
  function h(tag, props, ...kids){
    const el = document.createElement(tag);
    for(const k in props || {}){ const v = props[k]; if(v === null || v === undefined || v === false) continue; if(k === "class") el.className = v; else if(k === "text") el.textContent = v; else if(k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v); }
    for(const k of kids.flat()) if(k !== null && k !== undefined && k !== false) el.append(k);
    return el;
  }
  const p2 = (n)=> String(n).padStart(2, "0"), clock = ()=>{ const d = new Date(); return p2(d.getHours()) + ":" + p2(d.getMinutes()); };
  const todayKey = ()=> ["週日", "平日", "平日", "平日", "平日", "平日", "週六"][new Date().getDay()];
  const day = ()=> D.days.find((d)=> d.key === S.day), pos = ()=> day().list.find((p)=> p.name === S.name) || day().list[0];
  const from = (p)=> p.blocks[0][0], to = (p)=> p.blocks[p.blocks.length - 1][1], hours = (p)=> p.shift || from(p) + "–" + to(p);
  const at = (p, t)=> p.blocks.find((b)=> b[0] <= t && t < b[1]), off = (b)=> b[2].length === 1 && b[2][0] === "休息";
  function slots(){
    const list = day().list, end = list.map(to).sort().pop(), out = [];
    for(let t = list.map(from).sort()[0]; t < end;){ out.push(t); const m = Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + 30; t = p2(Math.floor(m / 60)) + ":" + p2(m % 60); }
    return out;
  }
  const nowSlot = ()=>{ const t = clock(), list = slots(); return list.filter((s)=> s <= t).pop() || list[0]; };

  function doList(items){
    const numbered = items.some((x)=> /^\d\. /.test(x));
    return h("ul", { class: "do" }, items.map((x)=>{ const m = /^(\d\.) (.*)$/.exec(x); return m ? h("li", null, h("i", { text: m[1] }), h("span", { text: m[2] })) : h("li", { class: numbered && /^(若|請)/.test(x) ? "sub" : null }, h("span", { text: x })); }));
  }
  function go(next, look){ Object.assign(S, next); draw(); window.PtApp.play($("out").querySelector(".plan"), "swap"); if(look && innerWidth <= 860) $("out").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
  const pick = (cls, list, label)=> h("div", { class: cls, role: "group", "aria-label": label }, list.map(([text, on, fn, small])=> h("button", { type: "button", "aria-pressed": String(on), onclick: fn }, text, small ? h("small", { text: small }) : null)));

  function draw(){
    const d = day(), p = pos(), byTime = !!S.slot, here = d.key === todayKey(), t = clock();
    const kept = document.activeElement && $("pick").contains(document.activeElement) ? document.activeElement.textContent : "";
    $("pick").replaceChildren(
      pick("seg fill", D.days.map((x)=> [x.key, x === d, ()=>{ S.day = x.key; const same = x.list.some((q)=> q.name === S.name); go({ name: same ? S.name : x.list[0].name, slot: byTime ? (slots().includes(S.slot) ? S.slot : slots()[0]) : "" }); }]), "哪一天"),
      pick("seg fill", [["看位置", !byTime, ()=> go({ slot: "" })], ["看時段", byTime, ()=> go({ slot: S.slot || (here ? nowSlot() : slots()[0]) })]], "怎麼看"),
      byTime ? pick("names slots", slots().map((s)=> [s, s === S.slot, ()=> go({ slot: s }, true)]), "時段")
        : pick("names", d.list.map((x)=> [x.name, x === p, ()=> go({ name: x.name }, true), hours(x)]), "位置"));
    if(kept){ const b = [...$("pick").querySelectorAll("button")].find((x)=> x.textContent === kept); if(b) b.focus({ preventScroll: true }); }

    const note = d.note ? h("p", { text: d.note }) : null;
    if(byTime){
      const list = d.list.map((x)=> [x, at(x, S.slot)]).filter((x)=> x[1]), rest = list.filter((x)=> off(x[1])), work = list.filter((x)=> !off(x[1]));
      const name = (x)=> h("button", { type: "button", class: "link", text: x.name, onclick: ()=> go({ name: x.name, slot: "" }, true) });
      $("out").replaceChildren(h("div", { class: "head" }, h("div", { class: "head-t" }, h("h2", { text: S.slot + " 起" }), h("span", { text: d.key + "，" + work.length + " 個位置在做事" + (rest.length ? "，" + rest.length + " 個休息" : "") })), note),
        h("ol", { class: "plan" }, work.map(([x, b])=> h("li", null, name(x), doList(b[2]))), rest.map(([x])=> h("li", { class: "off" }, name(x), h("span", { text: "休息" })))));
    } else {
      $("out").replaceChildren(...[h("div", { class: "head" }, h("div", { class: "head-t" }, h("h2", { text: p.name }), h("span", { text: d.key + "，" + hours(p) })), note),
        h("ol", { class: "plan" }, p.blocks.map((b)=>{ const now = here && b[0] <= t && t < b[1]; return h("li", { class: [off(b) ? "off" : "", now ? "is-now" : ""].join(" ").trim() || null }, h("span", { class: "when" }, b[0] + "–" + b[1], now ? h("b", { text: "現在" }) : null), doList(b[2])); })),
        p.more ? h("div", { class: "more" }, h("h3", { text: p.more.title }), doList(p.more.items)) : null].filter(Boolean));
    }
    document.title = (byTime ? S.slot : p.name) + "，時刻表";
    history.replaceState(null, "", "#" + encodeURIComponent(d.key) + "/" + encodeURIComponent(byTime ? S.slot : p.name));
  }
  function read(){
    let a = "", b = ""; try{ [a, b] = location.hash.slice(1).split("/").map(decodeURIComponent); }catch(e){}
    S.day = D.days.some((d)=> d.key === a) ? a : todayKey();
    S.slot = slots().includes(b) ? b : ""; S.name = day().list.some((p)=> p.name === b) ? b : day().list[0].name;
    draw();
  }

  window.SalaryLock.unlock().then((files)=>{
    const json = (f)=> JSON.parse(new TextDecoder().decode(files[f])), url = files["extra.json"] ? (json("extra.json").links || {}).timetable : "";
    D = json("positions.json");
    if(url) $("from").after(h("a", { class: "btn line mini", href: url, target: "_blank", rel: "noopener noreferrer", text: "開啟試算表" }));   // 原始的時刻表
    $("from").textContent = D.month.replace(/\s/g, "") + "版，非即時更新"; read(); addEventListener("hashchange", read);
    let last = ""; setInterval(()=>{ const t = clock(); if(!S.slot && S.day === todayKey() && t.slice(3) % 30 === 0 && t !== last){ last = t; draw(); } }, 20000);
  });
})();
