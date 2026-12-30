// ============================================================
// 錯誤記錄（v1041）：App 在使用者手機上出錯時，把錯誤訊息記進資料庫（client_errors），
// 開發者才知道哪裡壞了。群組和 Splitbill 的每一頁最前面都載入這支。
//
// 只記：哪一頁（不含 ? 後面）、App 版本、錯誤訊息、程式位置、瀏覽器種類、帳號 ID。
// 不記：帳目、留言、輸入的內容。訊息裡的信箱、引號裡的字、長數字、金鑰會先塗掉。
// 登入了才會送；還沒登入時出的錯先留在這支手機（最多 5 筆），登入後再送。
// 資料庫那邊同一個錯一天只有一筆（次數累加），每人每天最多 30 種，30 天後刪除。
// 這支程式自己絕對不能讓頁面壞掉，所以每一步都包 try。
// ============================================================
(function(){
  const API = "https://ofevarwtqzvzrvhbanmf.supabase.co", KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const TOKEN_KEY = "sb-ofevarwtqzvzrvhbanmf-auth-token", QUEUE = "sb-errlog";
  const nativeFetch = window.fetch ? window.fetch.bind(window) : null;
  if(!nativeFetch) return;
  // 在自己電腦上開發時不記（測試會打開）
  try{ if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !window.__SB_ERRLOG_TEST) return; }catch(e){ return; }
  const seen = new Set();
  let sent = 0, timer = 0;

  const scrub = (s, n)=> String(s == null ? "" : s)
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/eyJ[\w-]+(\.[\w-]+)*/g, "[token]")
    .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s):]*/g, "$1")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{20,}/gi, "[id]")
    .replace(/"[^"\n]*"|“[^”\n]*”/g, "\"…\"")
    .replace(/\d{5,}/g, "#")
    .slice(0, n);
  // 網路斷線、瀏覽器外掛、看不到內容的跨網域錯誤：不是 App 的錯。換頁動畫被跳過（分頁在背景、點得太快）也不是
  const NOISE = /^(Uncaught )?(Script error\.?$|ResizeObserver loop|AbortError|NetworkError|.*(Failed to fetch|Load failed|NetworkError when|network connection was lost|The operation was aborted|The user aborted|signal is aborted|Skipping view transition|Transition was (skipped|aborted)|ViewTransition))/i;

  function token(){
    try{
      const t = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
      if(t && t.access_token && (t.expires_at || 0) * 1000 > Date.now() + 30000) return t.access_token;
    }catch(e){}
    return null;
  }
  const readQueue = ()=>{ try{ const q = JSON.parse(localStorage.getItem(QUEUE) || "[]"); return Array.isArray(q) ? q : []; }catch(e){ return []; } };
  const writeQueue = (q)=>{ try{ if(q.length) localStorage.setItem(QUEUE, JSON.stringify(q.slice(-5))); else localStorage.removeItem(QUEUE); }catch(e){} };

  async function flush(){
    const q = readQueue(), tk = token();
    if(!q.length || !tk || navigator.onLine === false) return;
    writeQueue([]);
    for(const row of q){
      try{
        await nativeFetch(API + "/rest/v1/rpc/log_client_error", { method: "POST", keepalive: true,
          headers: { apikey: KEY, Authorization: "Bearer " + tk, "Content-Type": "application/json" }, body: JSON.stringify(row) });
      }catch(e){}
    }
  }
  function log(message, source, stack){
    try{
      const msg = scrub(message, 300);
      if(!msg || NOISE.test(msg) || /-extension:\/\//.test(String(source) + String(stack))) return;
      const src = scrub(source, 200), id = msg + "|" + src;
      if(seen.has(id) || sent >= 10) return;
      seen.add(id); sent++;
      writeQueue(readQueue().concat({ p_page: location.pathname, p_version: typeof APP_VERSION === "string" ? APP_VERSION : null,
        p_message: msg, p_source: src || null, p_stack: scrub(stack, 1500) || null, p_agent: String(navigator.userAgent).slice(0, 200) }));
      clearTimeout(timer); timer = setTimeout(flush, 800);
    }catch(e){}
  }
  const file = (u)=> String(u || "").replace(/[?#].*$/, "").replace(/^https?:\/\/[^/]+/, "");

  window.addEventListener("error", (e)=>{
    if(e.message) log(e.message, e.filename ? file(e.filename) + ":" + e.lineno + ":" + e.colno : "", e.error && e.error.stack);
  });
  window.addEventListener("unhandledrejection", (e)=>{
    const r = e.reason;
    log((r && (r.message || r.code)) || (typeof r === "string" ? r : "unhandled rejection"), "promise", r && r.stack);
  });

  // 資料庫回報的錯：supabase-js 不會丟出來，畫面頂多顯示「儲存失敗」，這裡順便記下原因。
  // 登入過期（401）、名稱重複（409）、程式自己擋下來的（P0001）是正常情況，不記。
  window.fetch = function(input, init){
    const p = nativeFetch(input, init);
    try{
      const url = typeof input === "string" ? input : (input && input.url) || String(input);
      if(url.indexOf(API + "/rest/v1/") === 0 || url.indexOf(API + "/functions/v1/") === 0){
        p.then((res)=>{
          if(res.ok || res.status === 401 || res.status === 409 || (res.status < 500 && url.indexOf("/functions/v1/") > 0)) return;
          const path = file(url).replace(/^\/(rest|functions)\/v1\//, "");
          res.clone().json().then((b)=>{ if(!b || b.code !== "P0001") log("HTTP " + res.status + " " + path + " " + ((b && b.code) || "") + " " + ((b && b.message) || ""), "api"); },
            ()=> log("HTTP " + res.status + " " + path, "api"));
        }, ()=>{});
      }
    }catch(e){}
    return p;
  };
  setTimeout(flush, 4000);
})();
