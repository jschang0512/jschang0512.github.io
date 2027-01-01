/* poll-common.js — 群組首頁和投票頁共用：投票清單的一列、截止時間怎麼說、日期怎麼寫、頭像。
   資料來自資料庫的 group_polls（每個投票一行摘要；揭曉了才帶前幾名）。顯示的文字一律用 textContent。 */
(function(){
  const T = (k, v)=> (typeof t === "function" ? t(k, v) : k);
  function h(tag, attrs, ...kids){
    const el = document.createElement(tag);
    if(attrs) Object.entries(attrs).forEach(([k, v])=>{
      if(v == null || v === false) return;
      if(k === "text") el.textContent = v; else el.setAttribute(k, v);
    });
    kids.flat().forEach((k)=>{ if(k != null && k !== false) el.append(k); });
    return el;
  }
  const ico = (name)=> h("span", { class: "sb-ico", style: "--ico:var(--ico-" + name + ")", "aria-hidden": "true" });

  // 日期（資料庫的 date，"2026-12-06"）→「12/6（六）」；英文、日文用各自的星期
  function dayLabel(iso, withWeek = true){
    if(!iso) return "";
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    const w = withWeek ? T("poll.week").split(",")[dt.getDay()] : "";
    return m + "/" + d + (w ? T("poll.weekWrap", { w }) : "");
  }
  // 截止時間 → 「3 小時後截止」「12/14 21:00 截止」
  function closesText(iso){
    if(!iso) return "";
    const at = new Date(iso), ms = at - Date.now();
    if(ms <= 0) return T("poll.ended");
    if(ms < 3600e3) return T("poll.closesMin", { n: Math.max(1, Math.round(ms / 60e3)) });
    if(ms < 86400e3) return T("poll.closesHour", { n: Math.round(ms / 3600e3) });
    return T("poll.closesAt", { d: (at.getMonth() + 1) + "/" + at.getDate() + " " + String(at.getHours()).padStart(2, "0") + ":" + String(at.getMinutes()).padStart(2, "0") });
  }
  // 是／否的選項在資料庫裡是 yes／no／abstain，顯示時換成各語言
  const ynName = (label)=> T("poll.yn_" + label);
  // 數字：1,234.5（最多兩位小數）
  const numFmt = (n)=> Number(n).toLocaleString(document.documentElement.lang || "zh-Hant", { maximumFractionDigits: 2 });
  function median(list){
    const a = (list || []).map(Number).filter((x)=> isFinite(x)).sort((x, y)=> x - y);
    if(!a.length) return null;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  // 種類的圖示：清單、投票頁上方共用
  const kindIcon = (p)=> p.kind === "date" ? "calendar" : p.kind === "place" ? "pin" : p.kind === "yesno" ? "thumb" : p.kind === "number" ? "hash" : p.score ? "star" : p.points ? "coins" : "list";
  // 揭曉後的結果一句話：「拉麵（4 票）」「平手：拉麵、烏龍麵」「12/6（六）· 5 人可以」
  function resultText(p){
    if(p.kind === "number"){
      const md = median(p.nums);
      return md == null ? T("poll.noVotes") : T("poll.numWin", { v: numFmt(md) + (p.unit ? " " + p.unit : "") });
    }
    const top = (p.top || []).filter((x)=> x.yes > 0 || x.maybe > 0);
    if(!top.length) return T("poll.noVotes");
    if(p.kind === "yesno"){
      const y = ((p.top || []).find((x)=> x.label === "yes") || {}).yes || 0, n = ((p.top || []).find((x)=> x.label === "no") || {}).yes || 0;
      return T(y > n ? "poll.ynPass" : y < n ? "poll.ynFail" : "poll.ynTie", { y, n });
    }
    const name = (x)=> x.day ? dayLabel(x.day) : x.label;
    const ties = top.filter((x)=> x.yes === top[0].yes && x.maybe === top[0].maybe);
    if(ties.length > 1 && p.tiebreak) return T("poll.diceWin", { o: name(p.tiebreak) });
    if(ties.length > 1) return T("poll.tie", { list: ties.slice(0, 3).map(name).join("、") + (ties.length > 3 ? "…" : "") });
    if(p.ranked || p.bracket) return T("poll.rankWin", { o: name(top[0]), n: top[0].yes });
    if(p.score) return T("poll.scoreWin", { o: name(top[0]), a: (top[0].yes / 100).toFixed(1) });
    if(p.points) return T("poll.pointsWin", { o: name(top[0]), n: top[0].yes });
    return p.kind === "date" ? T("poll.dateWin", { d: name(top[0]), n: top[0].yes }) : T("poll.choiceWin", { o: name(top[0]), n: top[0].yes });
  }
  // 這個投票現在的狀態：要你投、等別人、已揭曉
  function state(p){
    if(p.open && !p.i_voted && p.can_vote !== false) return "todo";
    if(p.open) return "wait";
    return "done";
  }
  function ring(voted, of){
    const r = h("span", { class: "p-ring", style: "--p:" + (of ? Math.min(1, voted / of) : 0).toFixed(3), "aria-hidden": "true" }, h("b", { text: voted + "/" + of }));
    return r;
  }
  // 一列：左邊圖示、中間標題和一句說明、右邊「去投票」或進度圈
  const seen = (p)=>{ try{ return localStorage.getItem("poll-revealed:" + p.id) === "1"; }catch(e){ return true; } };
  function row(p, href){
    const st = state(p);
    const icon = st === "done" ? (p.blind && !seen(p) ? "sparkle" : "check") : p.blind && !p.revealed ? "eyeoff" : kindIcon(p);
    const color = st === "todo" ? "blue" : st === "done" ? "green" : "gray";
    let meta;
    if(st === "todo") meta = [p.creator ? T("poll.byWho", { name: p.creator }) : "", closesText(p.closes_at)].filter(Boolean).join(" · ");
    else if(st === "wait") meta = [T(p.i_voted ? "poll.youVoted" : "poll.notForYou"), p.blind ? T("poll.blindWait") : p.voted ? T("poll.leading", { r: resultText(p) }) : ""].filter(Boolean).join(" · ");
    // 盲投的結果在這台還沒翻開過：不要在列表上先爆雷
    else meta = p.blind && !seen(p) ? T("poll.resultReady") : T("poll.result", { r: resultText(p) });
    const side = st === "todo" ? h("span", { class: "p-go", text: T("poll.goVote") })
      : st === "wait" ? ring(p.voted, p.eligible)
      : h("span", { class: "g-go", "aria-hidden": "true", text: "›" });
    const label = p.title + "，" + meta + (st === "wait" ? "，" + T("poll.votedOf", { n: p.voted, m: p.eligible }) : "");
    return h("li", { class: "p-row-li" },
      h("a", { class: "sbs-row sbs-nav p-row is-" + st, href, "aria-label": label },
        h("span", { class: "sbs-ico", "data-c": color, "aria-hidden": "true" }, ico(icon)),
        h("span", { class: "sbs-body" }, h("span", { class: "sbs-title", text: p.title }), h("span", { class: "sbs-hint", text: meta })),
        side));
  }
  // 排序：要你投的（快截止的在前）→ 等別人的 → 已揭曉的（新的在前）
  function sort(list){
    const rank = { todo: 0, wait: 1, done: 2 };
    const far = (x)=> x.closes_at ? Date.parse(x.closes_at) : Infinity;
    return list.slice().sort((a, b)=> rank[state(a)] - rank[state(b)]
      || (state(a) === "done" ? Date.parse(b.closed_at || b.created_at) - Date.parse(a.closed_at || a.created_at) : far(a) - far(b) || Date.parse(b.created_at) - Date.parse(a.created_at)));
  }

  // 頭像：有照片用照片；沒有的話中文名取前兩個字、英文名取兩個字母，顏色依名字固定（跟群組首頁一樣）
  const TINTS = ["indigo", "blue", "teal", "green", "orange", "pink"];
  function initials(nm){
    const s = String(nm || "?").trim();
    if(/^[A-Za-z]/.test(s)){ const w = s.split(/\s+/); return (w.length > 1 ? w[0][0] + w[1][0] : s.slice(0, 2)).toUpperCase(); }
    return Array.from(s).slice(0, 2).join("");
  }
  function tintOf(nm){ let n = 0; for(const c of String(nm || "")) n = (n * 31 + c.codePointAt(0)) >>> 0; return TINTS[n % TINTS.length]; }
  function avatar(m, cls){
    const nm = (m && m.name) || "?";
    const url = m && typeof m.avatar === "string" && /^https:\/\//.test(m.avatar) ? m.avatar : "";
    return h("span", { class: "p-av" + (cls ? " " + cls : ""), "data-c": tintOf(nm), "data-m": m && m.id ? m.id : null, title: nm },
      url ? h("img", { src: url, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : h("span", { "aria-hidden": "true", text: /\bxs\b/.test(cls || "") ? Array.from(initials(nm))[0] : initials(nm) }));
  }

  // 「活動與投票」兩頁上方的分頁：活動｜投票（換分頁用 replace，返回鍵還是回群組首頁）
  function tabs(cur, gid){
    const a = (key, href, on)=> h("a", { href, "aria-current": on ? "page" : null, text: T(key) });
    const nav = h("nav", { class: "g-tabs", "aria-label": T("evp.title") },
      h("i", { class: "g-tab-pill", "aria-hidden": "true" }), a("evp.addEvent", "/group/events.html", cur === "ev"), a("evp.addPoll", "/group/poll.html" + (gid ? "?g=" + encodeURIComponent(gid) : ""), cur === "poll"));
    return nav;
  }
  document.addEventListener("click", (e)=>{
    const a = e.target.closest && e.target.closest(".g-tabs a:not([aria-current])");
    if(!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    try{ if(snapGid) sessionStorage.setItem("g-tab-go", JSON.stringify({ t: Date.now(), gid: snapGid })); }catch(err){}
    location.replace(a.href);
  });

  // 「活動｜投票」換分頁時先顯示上次看到的清單（同一個群組才用），資料回來再換成最新的；
  // 舊畫面在換掉之前不能點（inert），免得按到過時的按鈕。只存在這個分頁的 sessionStorage。
  let snapGid = null;
  const snap = {
    show(page, el){
      try{
        const go = JSON.parse(sessionStorage.getItem("g-tab-go") || "null");
        sessionStorage.removeItem("g-tab-go");
        const s = JSON.parse(sessionStorage.getItem("g-snap:" + page) || "null");
        if(!el || !go || !s || Date.now() - go.t > 8000 || s.gid !== go.gid || !s.html) return false;
        el.innerHTML = s.html; el.inert = true; el.classList.add("is-snap"); snapGid = s.gid;
        return true;
      }catch(err){ return false; }
    },
    save(page, gid, el){
      snapGid = gid || snapGid;
      if(!el) return;
      el.inert = false; el.classList.remove("is-snap");
      try{ const html = el.innerHTML; if(html.length < 300000) sessionStorage.setItem("g-snap:" + page, JSON.stringify({ gid, html })); }catch(err){}
    }
  };

  // 找地點（photon，OpenStreetMap 的資料）：投票和想去清單共用。回 [{ name, addr, lat, lng }]，連不上就丟錯
  function km(a, b){
    const r = Math.PI / 180, x = Math.sin((b[0] - a[0]) * r / 2), y = Math.sin((b[1] - a[1]) * r / 2);
    return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a[0] * r) * Math.cos(b[0] * r) * y * y));
  }
  async function findPlaces(q){
    const ask = async (qq, n, at)=> (((await (await fetch("https://photon.komoot.io/api/?limit=" + n + "&q=" + encodeURIComponent(qq) + (at ? "&lat=" + at[1] + "&lon=" + at[0] + "&zoom=12&location_bias_scale=0.1" : ""))).json()).features) || []).filter((x)=> x.geometry && x.geometry.coordinates);
    let list = await ask(q, 5);
    // 「一蘭 台北」這種「店名＋地區」查不到：先查地區在哪，再查店名、靠近那裡的排前面
    const parts = q.split(/\s+/).filter(Boolean);
    if(!list.length && parts.length > 1){
      const area = (await ask(parts.slice(1).join(" "), 1))[0];
      const c = area && area.geometry.coordinates;
      list = await ask(parts[0], 12, c);
      if(c) list = list.map((x)=> [x, km([c[1], c[0]], [x.geometry.coordinates[1], x.geometry.coordinates[0]])]).sort((p, r)=> p[1] - r[1]).map((p)=> p[0]);
      list = list.slice(0, 5);
    }
    return list.map((r)=>{
      const pr = r.properties || {}, [lng, lat] = r.geometry.coordinates;
      const name = pr.name || [pr.street, pr.housenumber].filter(Boolean).join(" ") || pr.city || q;
      const addr = [[pr.street, pr.housenumber].filter(Boolean).join(" "), pr.district, pr.city, pr.state, pr.country]
        .filter((x, k, a)=> x && x !== name && a.indexOf(x) === k).join(", ");
      return { name, addr, lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
    });
  }

  /* ---------- 公告：首頁和公告頁共用 ---------- */
  function ago(iso){
    const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    return m < 1 ? T("act.now") : m < 60 ? T("act.min", { n: m }) : m < 1440 ? T("act.hour", { n: Math.floor(m / 60) }) : T("act.day", { n: Math.floor(m / 1440) });
  }
  const isoDay = (plus = 0)=>{ const d = new Date(); d.setDate(d.getDate() + plus); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  // 內文裡的網址變成可以點的連結（只認 http、https；太長的縮短顯示）
  function linkText(text){
    const out = []; let at = 0;
    for(const m of String(text).matchAll(/https?:\/\/[^\s<>"'，。、；！？（）「」『』【】]+/gi)){
      const url = m[0].replace(/[.,;:!?]+$/, ""), bare = url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
      out.push(text.slice(at, m.index), h("a", { href: url, target: "_blank", rel: "noopener noreferrer", title: url, text: bare.length > 42 ? bare.slice(0, 41) + "…" : bare }));
      at = m.index + url.length;
    }
    return out.concat(text.slice(at)).filter(Boolean);
  }
  const notice = {
    ended: (n)=> !!n.until && n.until < isoDay(),
    // 要我按「收到」的：還在顯示、不是我貼的、還沒按
    todo: (n, me)=> !notice.ended(n) && n.by !== me && !n.got.includes(me),
    order: (list)=> list.slice().sort((a, b)=> Number(b.pinned) - Number(a.pinned) || Date.parse(b.at) - Date.parse(a.at)),
    gotText: (n)=> n.got.length ? T("notice.nGot", { n: n.got.length }) : ""
  };

  window.GPoll = { ago, isoDay, linkText, notice, findPlaces, snap, tabs, h, ico, dayLabel, closesText, resultText, state, row, sort, avatar, ring, ynName, numFmt, median, kindIcon };
})();
