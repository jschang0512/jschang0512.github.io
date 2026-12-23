/* home.js — /pt/home.html：沒登入就回登入頁；用手機瀏覽器打開、還沒裝起來的，下面多一個安裝的按鈕（電腦不顯示，使用者指定） */
(function(){
  "use strict";
  const A = window.PtApp, el = (tag, props, ...kids)=>{ const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  function steps(){
    const li = (text)=> el("li", { textContent: text }), d = A.sheet("加到 iPhone 主畫面", el("h2", { textContent: "加到 iPhone 主畫面" }),
      el("ol", { className: "steps" }, li("用 Safari 打開這一頁"), li("按分享（方框加向上箭頭）；新版要先按「⋯」"), li("選「加入主畫面」，再按「加入」")),
      el("p", { textContent: "第一次從主畫面打開，要再登入一次。" }), el("div", { className: "shot-b" }, el("button", { type: "button", className: "btn", textContent: "知道了", onclick: ()=> d.leave() })));
  }
  // 先把三個工具要用的檔案下載好，點下去就不用等。sw.js 裝得起來的瀏覽器由它做，這裡給裝不起來的（例如 LINE 裡面打開的）
  async function warm(){
    if(A.offline) return;
    const c = navigator.connection; if(c && c.saveData) return;
    const get = (u)=> fetch(u, { priority: "low" }).then((r)=> r.ok ? r.text() : ""), seen = new Set([...document.querySelectorAll("script[src], link[rel=stylesheet]")].map((x)=> x.getAttribute("src") || x.getAttribute("href")));
    const pages = await Promise.all([...document.querySelectorAll(".home a")].map((a)=> get(a.getAttribute("href"))));
    const more = pages.flatMap((t)=> [...t.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css)\?v=\d+)"/g)].map((m)=> m[1])).concat(A.guide);
    await Promise.all([...new Set(more)].filter((u)=> !seen.has(u)).map(get));
  }
  window.SalaryLock.unlock(true).then(()=>{
    const go = ()=> setTimeout(()=> warm().catch(()=>{}), 200); if(document.readyState === "complete") go(); else addEventListener("load", go);
    if(A.installed || !(A.ios || A.android)) return;
    const get = document.getElementById("get");
    if(A.android) get.append(el("a", { className: "btn line", href: "pt.apk" + (A.inApp ? "?openExternalBrowser=1" : ""), textContent: "下載 Android App" }));   // LINE 看到這個參數會改用外面的瀏覽器開
    else get.append(el("button", { type: "button", className: "btn line", textContent: "加到 iPhone 主畫面", onclick: steps }));
    get.hidden = false;
  });
})();
