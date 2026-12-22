/* app.js — /pt/ 每一頁共用：存檔、分享、彈出的視窗，和裝到手機（Android App、iPhone 主畫面）。
   Android App 只是開這個網站的外殼（專案在 ~/apps/pt-android），網頁自己不能在裡面存檔，所以交給 App 的 PtFiles。
   iPhone 從主畫面打開時，下載常常沒反應，改用分享選單（可以存進照片或檔案）。 */
(function(){
  "use strict";
  const cap = window.Capacitor, ua = navigator.userAgent;
  const native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const installed = native || navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const inApp = !native && /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua);   // 別的 App 內建的瀏覽器：不能下載
  const call = (name, args)=> cap.nativePromise("PtFiles", name, args);
  const b64 = (blob)=> new Promise((ok, no)=>{ const r = new FileReader(); r.onload = ()=> ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = no; r.readAsDataURL(blob); });
  const pack = async (f)=> ({ name: f.name, mime: f.type, data: await b64(f) });
  const canShare = (f)=> native || !!(navigator.share && navigator.canShare && navigator.canShare({ files: [f] }));
  // 回傳 false：自己取消的
  async function share(f){
    if(native){ await call("share", await pack(f)); return true; }
    try{ await navigator.share({ files: [f] }); return true; }catch(e){ if(e.name === "AbortError") return false; throw e; }
  }
  // 存檔。回傳 null：沒存；{ open }：可以直接打開（只有 Android App）
  async function save(f){
    if(native){ const got = await call("save", await pack(f)); return { open: ()=> call("open", { uri: got.uri, mime: f.type }) }; }
    if(ios && installed && canShare(f)) try{ return await share(f) ? {} : null; }catch(e){}
    const url = URL.createObjectURL(f), a = document.createElement("a"); a.href = url; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(()=> URL.revokeObjectURL(url), 60000);
    return {};
  }
  // 彈出的視窗。關的時候先跑完動畫；點外面、Esc、手機的返回鍵都能關
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  function sheet(label, ...kids){
    const d = document.createElement("dialog"); d.className = "shot"; d.setAttribute("aria-label", label); d.append(...kids.filter(Boolean));
    d.leave = ()=>{ if(calm.matches) return d.close(); d.classList.add("is-out"); setTimeout(()=> d.close(), 170); };
    d.addEventListener("click", (e)=>{ if(e.target === d) d.leave(); }); d.addEventListener("close", ()=> d.remove());
    document.body.append(d); d.showModal(); return d;
  }
  const back = ()=>{ const d = document.querySelector("dialog[open]"); if(d) d.leave ? d.leave() : d.close(); return !!d; };   // Android App 的返回鍵先問這裡
  // 重跑一次動畫：換月份、點選、數字變了
  function play(el, name){ if(!el || calm.matches) return; el.classList.remove(name); void el.offsetWidth; el.classList.add(name); el.addEventListener("animationend", (e)=>{ if(e.target === el) el.classList.remove(name); }, { once: true }); }
  window.PtApp = { native, ios, android, installed, inApp, canShare, share, save, sheet, back, play };
})();
