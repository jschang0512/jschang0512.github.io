// ============================================================
// 年度回顧：把這個群組一年的帳整理成一張一張的卡片，最後產生一張
// 可以分享的圖。全部用現有的 expenses 資料在前端算，不用動資料庫。
// 金額一律算「我的份額」（shares 裡我的那一份），不是整筆帳的總額。
// ============================================================
(function(){
  const track = document.getElementById("rcTrack");
  const stage = document.getElementById("rcStage");
  const progress = document.getElementById("rcProgress");
  const yearsEl = document.getElementById("rcYears");
  const prevBtn = document.getElementById("rcPrev");
  const nextBtn = document.getElementById("rcNext");
  // 回顧是整個群組的，標誌用群組的三顆圓點
  const LOGO_PATHS = '<circle class="s1" cx="256" cy="172" r="76"/><circle class="s2" cx="337.4" cy="313" r="76"/><circle class="s3" cx="174.6" cy="313" r="76"/>';
  const LOGO_VIEW = "60 46 392 392";
  const MIN_EXPENSES = 3;
  const TRAVEL_TYPES = ["transit", "car", "flight", "hotel", "ticket"];
  const HOME = window.SB_RECAP_HOME || "summary.html";
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 載入中：派派在轉、下面三顆點跳，資料多的群組等比較久也知道還在跑
  (function loadingScreen(){
    const status = document.getElementById("rcStatus");
    if(!status) return;
    const usePai = typeof sbPieMascotSVG === "function" && !(window.sbNagMode && sbNagMode() === "off");
    const art = usePai ? sbPieMascotSVG(0, "smile", true) : `<svg viewBox="${LOGO_VIEW}">${LOGO_PATHS}</svg>`;
    status.insertAdjacentHTML("afterbegin", `<div class="rc-load-pai" aria-hidden="true">${art}</div>`);
    status.insertAdjacentHTML("beforeend", '<p class="rc-load-dots" aria-hidden="true"><i></i><i></i><i></i></p>');
  })();

  function showStatus(title, text, withBack){
    track.innerHTML = `<section class="rc-slide rc-status is-on">
      <h1>${escapeHtml(title)}</h1><p>${escapeHtml(text)}</p>
      ${withBack ? `<a class="rc-btn" href="${HOME}">${escapeHtml(t("recap.emptyBack"))}</a>` : ""}
    </section>`;
    progress.innerHTML = "";
    prevBtn.hidden = nextBtn.hidden = true;
  }

  if(typeof window.supabase === "undefined"){
    showStatus(t("recap.loadFailTitle"), t("summary.configLoadFailText"), true);
    return;
  }
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  // PostgREST 一次最多回 1000 筆，一整年的帳可能超過，要分頁抓完
  async function fetchAllExpenses(groupId){
    const PAGE = 1000;
    const rows = [];
    for(let from = 0; ; from += PAGE){
      const { data, error } = await sb.from("expenses")
        .select("id,amount,description,note,category,expense_date,currency,payers,shares")
        .eq("group_id", groupId)
        .order("expense_date", { ascending:true })
        .range(from, from + PAGE - 1);
      if(error) throw error;
      rows.push(...(data || []));
      if(!data || data.length < PAGE) return rows;
    }
  }

  async function fetchAllRepayments(groupId){
    const PAGE = 1000;
    const rows = [];
    for(let from = 0; ; from += PAGE){
      const { data, error } = await sb.from("repayments")
        .select("id,amount,currency,payment_date,from_member,to_member,offset_group")
        .eq("group_id", groupId)
        .order("payment_date", { ascending:true })
        .range(from, from + PAGE - 1);
      if(error) throw error;
      rows.push(...(data || []));
      if(!data || data.length < PAGE) return rows;
    }
  }

  // 旅遊、活動、投票：回顧多三張卡。任何一個抓不到都當作沒有，不讓整頁失敗
  async function fetchGroupLife(groupId, myId){
    const safe = async (q) => { try{ const { data, error } = await q; return error ? [] : (data || []); }catch(e){ return []; } };
    const [trips, events, polls, myVotes] = await Promise.all([
      safe(sb.from("trips").select("id,title,start_date,end_date").eq("group_id", groupId)),
      safe(sb.from("events").select("id,title,event_date,status,created_by").eq("group_id", groupId)),
      safe(sb.from("polls").select("id,title,kind,created_at,created_by").eq("group_id", groupId)),
      safe(sb.from("poll_votes").select("poll_id").eq("member_id", myId))
    ]);
    const evIds = events.map(e => e.id);
    const regs = evIds.length ? await safe(sb.from("event_registrations").select("event_id,member_id,status").in("event_id", evIds).eq("status", "going")) : [];
    return { trips, events, polls, myVotes, regs };
  }
  function groupLifeFor(life, year, myId){
    if(!life) return null;
    const y = String(year);
    const dayDiff = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000) + 1;
    const trips = life.trips.filter(tr => (tr.start_date || "").slice(0, 4) === y)
      .map(tr => ({ title: tr.title || "", days: tr.end_date ? Math.max(1, dayDiff(tr.start_date, tr.end_date)) : 1, start: tr.start_date }))
      .sort((a, b) => a.start < b.start ? -1 : 1);
    const events = life.events.filter(e => (e.event_date || "").slice(0, 4) === y && e.status !== "cancelled");
    const going = {};
    life.regs.forEach(r => { going[r.event_id] = (going[r.event_id] || 0) + 1; });
    const mine = new Set(life.regs.filter(r => r.member_id === myId).map(r => r.event_id));
    const bigEvent = events.slice().sort((a, b) => (going[b.id] || 0) - (going[a.id] || 0))[0];
    const polls = life.polls.filter(p => (p.created_at || "").slice(0, 4) === y);
    const voted = new Set(life.myVotes.map(v => v.poll_id));
    return {
      trips, tripDays: trips.reduce((n, tr) => n + tr.days, 0),
      longest: trips.slice().sort((a, b) => b.days - a.days)[0] || null,
      events: events.length, eventsGoing: events.filter(e => mine.has(e.id)).length, eventsMade: events.filter(e => e.created_by === myId).length,
      bigEvent: bigEvent && going[bigEvent.id] > 1 ? { title: bigEvent.title, n: going[bigEvent.id] } : null,
      polls: polls.length, pollsVoted: polls.filter(p => voted.has(p.id)).length, pollsMade: polls.filter(p => p.created_by === myId).length
    };
  }

  // 留言只是回顧的其中一張，抓不到也不該讓整頁失敗
  async function fetchFeedback(groupId){
    try{
      const { data, error } = await sb.from("feedback").select("id,created_by,created_at").eq("group_id", groupId);
      return error ? [] : (data || []);
    }catch(e){ return []; }
  }

  // 一次抓齊所有幣別對臺幣的匯率。回傳 { JPY: 0.21, ... }，抓不到就是空物件。
  async function fetchTwdRates(){
    const sources = [
      { url:"https://open.er-api.com/v6/latest/TWD", pick:d => d && d.rates, upper:true },
      { url:"https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/twd.json", pick:d => d && d.twd, upper:false }
    ];
    for(const src of sources){
      try{
        const res = await fetch(src.url);
        if(!res.ok) continue;
        const table = src.pick(await res.json());
        if(!table) continue;
        const rates = {};
        Object.keys(table).forEach(k => { if(table[k] > 0) rates[k.toUpperCase()] = 1 / table[k]; });
        return rates;
      }catch(e){}
    }
    return {};
  }

  // 只有一種幣別就照原幣顯示；有外幣才換成臺幣，換不到的就不計入，並在畫面上講清楚。
  async function buildConverter(rows){
    const counts = {};
    rows.forEach(r => { counts[r.currency] = (counts[r.currency] || 0) + 1; });
    const codes = Object.keys(counts);
    if(codes.length <= 1) return { base: codes[0] || "TWD", toBase: { [codes[0]]: 1 }, converted: false, skipped: false };
    const rates = await fetchTwdRates();
    const toBase = { TWD: 1 };
    codes.forEach(c => { if(rates[c]) toBase[c] = rates[c]; });
    if(Object.keys(toBase).length === 1 && !counts.TWD){
      const main = codes.sort((a, b) => counts[b] - counts[a])[0];
      return { base: main, toBase: { [main]: 1 }, converted: false, skipped: true };
    }
    return { base: "TWD", toBase, converted: true, skipped: codes.some(c => !toBase[c]) };
  }

  function moneyText(code, amount){
    const meta = CURRENCIES.find(c => c.code === code);
    const sym = meta ? meta.symbol : code + " ";
    return sym + Math.round(amount).toLocaleString("en-US");
  }

  function formatDate(iso){
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(recapLocale(), { month:"long", day:"numeric" });
  }
  function recapLocale(){
    const lang = getLang();
    return lang === "zh-Hant" ? "zh-TW" : lang;
  }
  function monthName(i){
    return new Date(2000, i, 1).toLocaleDateString(recapLocale(), { month:"long" });
  }
  // 2023/1/1 是星期日，i 跟 Date.getDay() 同一套編號
  function weekdayName(i, style){
    return new Date(2023, 0, 1 + i).toLocaleDateString(recapLocale(), { weekday: style });
  }
  function isoWeekday(iso){
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).getDay();
  }
  // 今年還沒過完，平均只算到今天
  function daysInYearSoFar(year){
    const now = new Date();
    const end = year === now.getFullYear() ? now : new Date(year, 11, 31);
    return Math.round((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) - Date.UTC(year, 0, 1)) / 86400000) + 1;
  }

  function computeStats(rows, repayments, feedback, year, myId, memberById, conv){
    const stats = { total:0, count:0, days:new Set(), months:Array(12).fill(0), weekdays:Array(7).fill(0), byDay:{}, titles:{}, currencies:new Set(), cats:{}, food:{}, all:{}, priciest:null, first:null, paidCount:0, paidForOthers:0, repayCount:0, repaySent:0, repayReceived:0, repayWith:{}, travel:{}, helpers:{}, fronted:{}, lively:null, messages:0, myMessages:0, talkers:{}, hours:Array(24).fill(0), logged:0, late:0, withAmt:{} };
    rows.forEach(r => {
      if(!r.expense_date || !r.expense_date.startsWith(String(year))) return;
      const rate = conv.toBase[r.currency];
      if(!rate) return;
      const meta = getCategoryMeta(r.description, r.note, r.category);
      if(meta.type === "xcur") return;
      const shares = Array.isArray(r.shares) ? r.shares : [];
      const mine = shares.find(s => s.member_id === myId);
      const myShare = mine ? Number(mine.amount) * rate : 0;
      if(myShare <= 0) return;

      if(r.currency !== conv.base) stats.foreign = true;
      stats.total += myShare;
      stats.count += 1;
      stats.days.add(r.expense_date);
      stats.months[Number(r.expense_date.slice(5, 7)) - 1] += myShare;
      stats.weekdays[isoWeekday(r.expense_date)] += myShare;
      stats.currencies.add(r.currency);
      const day = stats.byDay[r.expense_date] || (stats.byDay[r.expense_date] = { amount:0, count:0 });
      day.amount += myShare;
      day.count += 1;

      const cat = stats.cats[meta.type] || (stats.cats[meta.type] = { meta, amount:0, count:0 });
      cat.amount += myShare;
      cat.count += 1;

      const isMeal = meta.type === "food" || meta.type === "drink";
      const isTravel = TRAVEL_TYPES.includes(meta.type);
      const payers = (Array.isArray(r.payers) ? r.payers : []).filter(p => Number(p.amount) > 0);
      const paidTotal = payers.reduce((sum, p) => sum + Number(p.amount), 0);
      const myPaid = payers.filter(p => p.member_id === myId).reduce((sum, p) => sum + Number(p.amount), 0);
      // 自己記的帳是幾點記的（固定支出是系統自動產生的，不算）
      if(r.created_by === myId && r.created_at && !/\[recurring:/.test(r.description || "")){
        const h = new Date(r.created_at).getHours();
        if(!isNaN(h)){
          stats.hours[h] += 1;
          stats.logged += 1;
          if(h >= 22 || h < 4) stats.late += 1;
        }
      }
      shares.forEach(s => {
        if(s.member_id === myId || !(Number(s.amount) > 0) || !memberById[s.member_id]) return;
        stats.all[s.member_id] = (stats.all[s.member_id] || 0) + 1;
        stats.withAmt[s.member_id] = (stats.withAmt[s.member_id] || 0) + myShare;
        if(isMeal) stats.food[s.member_id] = (stats.food[s.member_id] || 0) + 1;
        if(isTravel) stats.travel[s.member_id] = (stats.travel[s.member_id] || 0) + 1;
        // 多人一起付的帳，依各自付的比例算誰墊了誰的份額
        if(myPaid > 0) stats.fronted[s.member_id] = (stats.fronted[s.member_id] || 0) + Number(s.amount) * rate * myPaid / paidTotal;
      });
      payers.forEach(p => {
        if(p.member_id === myId || !memberById[p.member_id]) return;
        const h = stats.helpers[p.member_id] || (stats.helpers[p.member_id] = { amount:0, count:0 });
        h.amount += myShare * Number(p.amount) / paidTotal;
        h.count += 1;
      });

      const title = sbCleanExpenseTitle(r.description) || meta.name;
      if(!stats.priciest || myShare > stats.priciest.myShare){
        stats.priciest = { title, myShare, date: r.expense_date };
      }
      if(!stats.first || r.expense_date < stats.first.date) stats.first = { title, myShare, date: r.expense_date };
      const seen = stats.titles[title] || (stats.titles[title] = { title, amount:0, count:0 });
      seen.amount += myShare;
      seen.count += 1;

      const people = shares.filter(s => Number(s.amount) > 0).length;
      if(!stats.lively || people > stats.lively.people || (people === stats.lively.people && myShare > stats.lively.myShare)){
        stats.lively = { title, people, myShare, date: r.expense_date, ids: shares.filter(s => Number(s.amount) > 0).map(s => s.member_id) };
      }

      const paid = (Array.isArray(r.payers) ? r.payers : []).find(p => p.member_id === myId);
      if(paid && Number(paid.amount) > 0){
        stats.paidCount += 1;
        stats.paidForOthers += Math.max(0, Number(paid.amount) * rate - myShare);
      }
    });
    // offset_group 是跨幣別債務轉移的內部沖帳，不是真的有人還錢
    repayments.forEach(p => {
      if(p.offset_group || !p.payment_date || !p.payment_date.startsWith(String(year))) return;
      const rate = conv.toBase[p.currency];
      if(!rate || (p.from_member !== myId && p.to_member !== myId)) return;
      stats.repayCount += 1;
      if(p.from_member === myId) stats.repaySent += Number(p.amount) * rate;
      else stats.repayReceived += Number(p.amount) * rate;
      const other = p.from_member === myId ? p.to_member : p.from_member;
      if(memberById[other]) stats.repayWith[other] = (stats.repayWith[other] || 0) + 1;
    });
    feedback.forEach(f => {
      if(!String(f.created_at || "").startsWith(String(year))) return;
      stats.messages += 1;
      if(f.created_by === myId) stats.myMessages += 1;
      if(memberById[f.created_by]) stats.talkers[f.created_by] = (stats.talkers[f.created_by] || 0) + 1;
    });
    stats.catList = Object.values(stats.cats).sort((a, b) => b.amount - a.amount);
    stats.topDay = Object.keys(stats.byDay).sort((a, b) => stats.byDay[b].amount - stats.byDay[a].amount)[0];
    stats.topTitle = Object.values(stats.titles).sort((a, b) => b.count - a.count || b.amount - a.amount)[0];
    return stats;
  }

  // 派派頒的年度稱號：照順序挑第一個符合的
  function pickAward(stats){
    const top = stats.catList[0] ? stats.catList[0].meta.type : "";
    const weekend = stats.weekdays[0] + stats.weekdays[6];
    const pct = (a, b) => Math.round(a / b * 100);
    if(stats.logged >= 10 && stats.late / stats.logged >= 0.25) return { id: "night", vars: { pct: pct(stats.late, stats.logged) } };
    if(stats.count >= 200) return { id: "logger", vars: { n: stats.count } };
    if(TRAVEL_TYPES.includes(top)) return { id: "travel", vars: { pct: pct(stats.catList[0].amount, stats.total) } };
    if(top === "food" || top === "drink") return { id: "foodie", vars: { pct: pct(stats.catList[0].amount, stats.total) } };
    if(stats.repayCount >= 5 && stats.repaySent > 0) return { id: "repay", vars: { n: stats.repayCount } };
    if(stats.paidForOthers >= stats.total * 0.3) return { id: "host", vars: { pct: pct(stats.paidForOthers, stats.total) } };
    if(weekend > stats.total / 2) return { id: "weekend", vars: { pct: pct(weekend, stats.total) } };
    return { id: "steady", vars: { days: stats.days.size } };
  }
  function hourName(h){
    // 中文說「晚上 9 點」比 toLocaleTimeString 的「下午9時」自然
    if(getLang() === "zh-Hant"){
      const part = h < 5 ? "凌晨" : h < 11 ? "早上" : h < 13 ? "中午" : h < 18 ? "下午" : "晚上";
      return part + " " + (h % 12 || 12) + " 點";
    }
    return new Date(2000, 0, 1, h).toLocaleTimeString(recapLocale(), { hour: "numeric" });
  }

  function topOf(counts){
    const id = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    return id ? { id, count: counts[id] } : null;
  }

  function disk(turn, extra){
    return `<svg class="rc-disk" viewBox="${LOGO_VIEW}" style="--turn:${turn}deg;${extra || ""}" aria-hidden="true">${LOGO_PATHS}</svg>`;
  }

  // 大字一個字一個字跳出來；螢幕閱讀器讀的是整段，不是一個一個字
  // glue：開頭兩個字、結尾兩個字黏在一起不換行（引號不會自己掉到下一行）
  function letters(text, glue){
    const chs = Array.from(text).map((ch, i) => `<span class="rc-ch" style="--c:${i}">${escapeHtml(ch)}</span>`);
    if(glue && chs.length >= 4){
      const n = chs.length;
      chs.splice(n - 2, 2, `<span class="rc-glue">${chs[n - 2]}${chs[n - 1]}</span>`);
      chs.splice(0, 2, `<span class="rc-glue">${chs[0]}${chs[1]}</span>`);
    }
    return `<span class="rc-sr">${escapeHtml(text)}</span><span aria-hidden="true">${chs.join("")}</span>`;
  }

  function faceHTML(ctx, id, cls){
    const name = ctx.memberById[id];
    const m = ctx.member(id);
    return m && m.avatar_url
      ? `<span class="${cls}" style="background-image:url('${escapeHtml(m.avatar_url)}')"></span>`
      : `<span class="${cls}" style="background:${getAvatarColor(name)}">${escapeHtml(name.slice(0, 1))}</span>`;
  }
  // 人物卡的大頭貼
  function faceRing(ctx, id){
    return `<div class="rc-face rc-rise">${faceHTML(ctx, id, "rc-avatar")}</div>`;
  }

  // 派派旁白：固定在每張卡片底部（派派提醒關掉時不顯示）
  function pai(key, vars, mood){
    if(typeof sbPieMascotSVG !== "function" || (window.sbNagMode && sbNagMode() === "off")) return "";
    if(t(key) === key) return "";
    return `<p class="rc-pai">${sbPieMascotSVG(0, mood || "smile")}<span>${escapeHtml(t(key, vars || {}))}</span></p>`;
  }

  // layout：money（金額壓在底部）、person、chart、poster（帳名排成海報）、center
  // 帳名越短字越大，像海報標題
  // 選項按鈕裡的「帳名」：最後一個字和」黏在一起
  function quoted(text){
    const a = Array.from(text), last = a.pop() || "";
    return "「" + escapeHtml(a.join("")) + '<span class="rc-glue">' + escapeHtml(last) + "」</span>";
  }
  function poster(text){
    const n = Array.from(text).length;
    return `<p class="rc-poster" style="--n:${Math.min(n, 7)}">${letters("「" + text + "」", true)}</p>`;
  }

  // 背景樣式輪流換：半透明的漸層一層疊在底色上，慢慢流動。
  // 只有 mesh、sunrise 疊 logo 大圓：條紋、圓環、點陣、斜切本身就有形狀，再疊會太雜。
  // 封面是 mesh，所以從 stripes 開始輪
  const BG_STYLES = ["mesh", "stripes", "split", "aurora", "rings", "sunrise", "dots"];
  const BG_WITH_DISK = ["mesh", "sunrise"];
  const BUSY_BG = ["stripes", "rings", "dots"];
  const CALM_BG = { chart: "sunrise", person: "mesh" };
  let bgTurn = 0;
  function card(o){
    let bg = o.bg || BG_STYLES[bgTurn++ % BG_STYLES.length];
    // 圖表和大頭貼本身就是圖形：圖表卡一律用柔和的光暈，人物卡避開線條、圓環、點陣；兩種都不疊大圓
    if(!o.bg && CALM_BG[o.layout] && (o.layout === "chart" || BUSY_BG.includes(bg))) bg = CALM_BG[o.layout];
    const withDisk = o.disk !== false && !CALM_BG[o.layout] && (o.disk === true || BG_WITH_DISK.includes(bg));
    return `<section class="rc-slide ${o.tone || ""} l-${o.layout || "money"} bg-${bg}${withDisk ? " has-disk" : ""}" ${o.attrs || ""}>${withDisk ? disk(o.turn || 0) : ""}<div class="rc-body">${o.body}</div>${o.foot || ""}</section>`;
  }

  // 封面主圖：自己這一年的類別圓餅，跟分享圖的圓餅同一套
  // 封面：年度收據從印表機口一格一格吐出來，最後撕下來歪一點
  // 封面的收據：這一年整個群組一起做了什麼（記帳、旅遊、活動、投票），最後一行是你這一年花了多少
  function receipt(ctx){
    const { stats, year, myName, base } = ctx;
    const life = ctx.life || {};
    const rows = [
      ["#F76707", t("recap.rcBills"), t("recap.rcBillsN", { n: stats.count })],
      ["#4C8DDB", t("recap.rcTrips"), t("recap.rcTripsN", { n: (life.trips || []).length })],
      ["#F59F00", t("recap.rcEvents"), t("recap.rcEventsN", { n: life.events || 0 })],
      ["#8E7CC3", t("recap.rcPolls"), t("recap.rcPollsN", { n: life.polls || 0 })]
    ];
    const lines = rows.map(([c, label, val], i) => `<li style="--l:${i}"><i style="background:${c}"></i><span>${escapeHtml(label)}</span><b>${escapeHtml(val)}</b></li>`).join("");
    return `<div class="rc-receipt" aria-hidden="true">
      <div class="rc-printer"></div>
      <div class="rc-paper-clip"><div class="rc-paper">
        <p class="rc-paper-head">GROUPS</p>
        <p class="rc-paper-sub">${escapeHtml(String(year))} · ${escapeHtml(myName || "")}</p>
        <ol class="rc-paper-lines">${lines}</ol>
        <p class="rc-paper-total" style="--l:${rows.length}"><span>${escapeHtml(t("recap.rcSpent"))}</span><b>${escapeHtml(moneyText(base, stats.total))}</b></p>
      </div></div>
    </div>`;
  }


  // 每一天花多少分成 0–4 級（0 是沒花錢，其他照有花錢的日子四等分），日曆卡和分享圖共用
  function dayLevels(stats, year){
    const amounts = Object.values(stats.byDay).map(d => d.amount).filter(v => v > 0).sort((a, b) => a - b);
    const q = p => amounts.length ? amounts[Math.min(amounts.length - 1, Math.floor(p * amounts.length))] : 0;
    const cuts = [q(.25), q(.5), q(.75)];
    return Array.from({ length: 12 }, (_, m) => Array.from({ length: new Date(year, m + 1, 0).getDate() }, (_, d) => {
      const key = `${year}-${String(m + 1).padStart(2, "0")}-${String(d + 1).padStart(2, "0")}`;
      const v = stats.byDay[key] ? stats.byDay[key].amount : 0;
      return v <= 0 ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4;
    }));
  }

  // 一整年的日曆格子：一天一格，花越多顏色越深；照日子先後一格一格亮起來
  function yearGrid(ctx, peak){
    let n = 0;
    const rows = dayLevels(ctx.stats, ctx.year).map((days, m) =>
      `<div class="rc-cal-row${m === peak ? " is-peak" : ""}"><span>${m + 1}</span><div>${days.map(lv => `<i class="lv${lv}" style="--n:${n++}"></i>`).join("")}</div></div>`).join("");
    return `<div class="rc-cal rc-rise" style="--i:3" aria-hidden="true">${rows}</div>`;
  }

  // 24 小時的鐘：周圍 24 根光條照記帳次數長出來，指針轉一圈停在最常記帳的時段
  function clock(hours, peak){
    const max = Math.max(...hours) || 1, C = 110, r0 = 54, len = 48;
    const bars = hours.map((v, h) => {
      const l = 4 + v / max * len;
      const w = h === peak ? 10 : 6;
      return `<g transform="rotate(${h * 15} ${C} ${C})"><rect x="${C - w / 2}" y="${(C - r0 - l).toFixed(1)}" width="${w}" height="${l.toFixed(1)}" rx="${w / 2}"${h === peak ? ' class="is-peak"' : ""} style="--i:${h}"/></g>`;
    }).join("");
    const nums = [0, 6, 12, 18].map(h => {
      const a = h / 24 * Math.PI * 2 - Math.PI / 2;
      return `<text x="${(C + Math.cos(a) * 36).toFixed(1)}" y="${(C + Math.sin(a) * 36 + 4).toFixed(1)}">${h}</text>`;
    }).join("");
    return `<svg class="rc-clock" viewBox="0 0 220 220" aria-hidden="true" style="--peak-a:${peak * 15}deg">
      <circle class="rc-clock-face" cx="${C}" cy="${C}" r="${r0 - 6}"/>${nums}${bars}
      <g class="rc-clock-hand"><line x1="${C}" y1="${C}" x2="${C}" y2="${C - r0 + 20}"/><circle cx="${C}" cy="${C}" r="5"/><circle class="rc-clock-tip" cx="${C}" cy="${C - r0 + 20}" r="4"/></g>
    </svg>`;
  }

  // 你和最常一起的人：兩個頭像繞圈轉開，停下來後中間連一條線，線上是一起的次數
  function orbit(ctx, id, count){
    if(!ctx.myId) return faceRing(ctx, id);
    return `<div class="rc-orbit" aria-hidden="true">
      <div class="rc-orbit-spin">
        <span class="rc-orbit-a">${faceHTML(ctx, ctx.myId, "rc-orbit-face")}</span>
        <span class="rc-orbit-b">${faceHTML(ctx, id, "rc-orbit-face")}</span>
      </div>
      <i class="rc-orbit-line"></i>
      <b class="rc-orbit-count">${count}</b>
    </div>`;
  }

  // 猜金額的三個選項：都取三位有效數字，才不會一眼看出哪個是真的
  function guessOptions(total){
    const round3 = v => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 2)); return Math.round(v / p) * p; };
    const opts = [{ v: round3(total), right: true }, { v: round3(total * 0.58), right: false }, { v: round3(total * 1.65), right: false }];
    const shift = Math.round(total) % 3;
    return opts.slice(shift).concat(opts.slice(0, shift));
  }

  // 先猜再揭曉：問題在上、選項在下，點了標出對錯，停一下換成答案。
  // 只有一個選項的是「點一下揭曉」，點了直接翻開。選項位置用 seed 轉一轉，正解不會總在同一格
  function quiz(question, options, reveal, seed){
    const shift = options.length ? Math.abs(Math.round(seed || 0)) % options.length : 0;
    const opts = options.slice(shift).concat(options.slice(0, shift));
    return `<p class="rc-label rc-rise">${escapeHtml(question)}</p>
      <div class="rc-guess rc-rise" style="--i:1" role="group" aria-label="${escapeHtml(question)}">
        ${opts.map(o => `<button type="button" class="rc-guess-btn${options.length === 1 ? " rc-tap" : ""}" ${o.right ? "data-right" : ""}>${o.html}</button>`).join("")}
      </div>
      <p class="rc-guess-msg" role="status"></p>
      <div class="rc-reveal">${reveal}</div>`;
  }

  function bars(values, peak, cls, labelOf){
    const max = values[peak] || 1;
    return `<div class="rc-months ${cls || ""} rc-rise" style="--i:3" aria-hidden="true">${values.map((v, i) => `<div class="rc-month${i === peak ? " is-peak" : ""}" style="--i:${i}"><i style="--h:${(v / max).toFixed(3)};--i:${i}"></i><span>${escapeHtml(labelOf(i))}</span></div>`).join("")}</div>`;
  }

  // 紙花：派派頒獎時噴一次，形狀是 logo 的切片
  // 滑過一次就不再出現手勢提示
  function swipedBefore(){
    try { return localStorage.getItem("sb-recap-swiped") === "1"; } catch(e){ return true; }
  }
  // 答對：按鈕上炸開一圈小光點
  function spark(){
    let out = "";
    for(let i = 0; i < 10; i++) out += `<i style="--a:${i * 36 + (i % 2) * 12}deg;--l:${38 + (i % 3) * 14}px"></i>`;
    return `<span class="rc-spark" aria-hidden="true">${out}</span>`;
  }
  function buzz(pattern){
    try { if(navigator.vibrate) navigator.vibrate(pattern); } catch(e){}
  }

  function confetti(){
    const colors = ["#F6EEDF", "#F0B8C8", "#9298D2", "#FFD27A", "#BFE3CF"];
    let out = "";
    for(let i = 0; i < 22; i++){
      const ang = (i / 22) * Math.PI * 2 + (i % 3) * 0.3;
      const dist = 120 + (i * 37 % 90);
      out += `<i style="--x:${(Math.cos(ang) * dist).toFixed(0)}px;--y:${(Math.sin(ang) * dist - 40).toFixed(0)}px;--r:${(i * 67) % 360}deg;--d:${(i % 5) * 40}ms;--c:${colors[i % colors.length]}"></i>`;
    }
    return `<div class="rc-confetti" aria-hidden="true">${out}</div>`;
  }

  function buildSlides(ctx){
    const { stats, year, groupName, myName, base, conv, memberById } = ctx;
    const out = [];
    bgTurn = 1;
    const noteHTML = stats.foreign || conv.skipped
      ? `<p class="rc-note">${escapeHtml(t(conv.skipped ? "recap.noteSkipped" : "recap.noteConverted"))}</p>` : "";
    const money = v => escapeHtml(moneyText(base, v));

    // ---------- 封面 ----------
    out.push(card({ tone:"is-cover", layout:"cover", disk:false, bg:"mesh", body:`
      ${receipt(ctx)}
      <p class="rc-cover-group rc-rise" style="--i:3">${escapeHtml(myName || "")}</p>
      <p class="rc-cover-year">${letters(String(year))}</p>
      <h1 class="rc-cover-title rc-rise" style="--i:6">${escapeHtml(groupName ? t("recap.coverWith", { group: groupName }) : t("recap.coverTitle", { name: myName }))}</h1>
    `, foot:`<p class="rc-hint rc-rise" style="--i:8">${escapeHtml(t("recap.coverHint"))}${swipedBefore() ? "" : '<span class="rc-swipe" aria-hidden="true"><i></i></span>'}</p>` }));

    // ---------- 先看這一年一起做了什麼：旅遊、活動、投票（封面後的前三張）----------
    const life = ctx.life;
    if(life && life.trips.length){
      const names = life.trips.slice(0, 4).map(tr => `<li>${escapeHtml(tr.title)}<small>${escapeHtml(t("recap.tripDays", { n: tr.days }))}</small></li>`).join("");
      out.push(card({ tone:"is-ocean", layout:"money", turn:190, body:`
        <p class="rc-label rc-rise">${escapeHtml(t("recap.tripsLabel"))}</p>
        <ul class="rc-list rc-rise" style="--i:2">${names}${life.trips.length > 4 ? `<li class="is-more">${escapeHtml(t("recap.andMore", { n: life.trips.length - 4 }))}</li>` : ""}</ul>
        <div class="rc-bottom">
          <p class="rc-big rc-slam">${escapeHtml(t("recap.tripsValue", { n: life.trips.length }))}</p>
          <p class="rc-detail rc-rise" style="--i:4">${t("recap.tripsDetail", { days: `<b>${life.tripDays}</b>` })}</p>
          ${life.longest && life.trips.length > 1 ? `<p class="rc-detail rc-rise" style="--i:5">${t("recap.tripsLongest", { title: `<b>${escapeHtml(life.longest.title)}</b>`, n: life.longest.days })}</p>` : ""}
        </div>
      `, foot: pai("recap.paiTrips", {}, "joy") }));
    }
    if(life && life.events){
      out.push(card({ tone:"is-plum", layout:"money", turn:330, body:`
        <p class="rc-label rc-rise">${escapeHtml(t("recap.eventsLabel"))}</p>
        <div class="rc-bottom">
          <p class="rc-big rc-slam">${escapeHtml(t("recap.eventsValue", { n: life.events }))}</p>
          <p class="rc-detail rc-rise" style="--i:4">${t(life.eventsGoing ? "recap.eventsGoing" : "recap.eventsNone", { n: `<b>${life.eventsGoing}</b>` })}</p>
          ${life.eventsMade ? `<p class="rc-detail rc-rise" style="--i:5">${t("recap.eventsMade", { n: `<b>${life.eventsMade}</b>` })}</p>` : ""}
          ${life.bigEvent ? `<p class="rc-detail rc-rise" style="--i:6">${t("recap.eventsBig", { title: `<b>${escapeHtml(life.bigEvent.title)}</b>`, n: life.bigEvent.n })}</p>` : ""}
        </div>
      `, foot: pai("recap.paiEvents", {}, "joy") }));
    }
    if(life && life.polls){
      out.push(card({ tone:"is-mist", layout:"money", turn:100, body:`
        <p class="rc-label rc-rise">${escapeHtml(t("recap.pollsLabel"))}</p>
        <div class="rc-bottom">
          <p class="rc-big rc-slam">${escapeHtml(t("recap.pollsValue", { n: life.polls }))}</p>
          <p class="rc-detail rc-rise" style="--i:4">${t("recap.pollsVoted", { n: `<b>${life.pollsVoted}</b>` })}</p>
          ${life.pollsMade ? `<p class="rc-detail rc-rise" style="--i:5">${t("recap.pollsMade", { n: `<b>${life.pollsMade}</b>` })}</p>` : ""}
        </div>
      `, foot: pai(life.pollsVoted >= life.polls ? "recap.paiPollsAll" : "recap.paiPolls", {}, "smirk") }));
    }

    // ---------- 第一章：錢都去哪了 ----------

    // 先猜再揭曉
    const equivBase = stats.topTitle && stats.topTitle.count >= 3 ? stats.topTitle : null;
    const equivN = equivBase ? Math.round(stats.total / (equivBase.amount / equivBase.count)) : 0;
    out.push(card({ tone:"is-brand", layout:"money", turn:96, attrs:'data-quiz="total"', body: quiz(t("recap.guessLabel"),
      guessOptions(stats.total).map(o => ({ html: money(o.v), right: o.right })), `
        <p class="rc-label">${escapeHtml(t("recap.totalLabel"))}</p>
        <p class="rc-big" data-count-later="${Math.round(stats.total)}" data-code="${base}">${money(stats.total)}</p>
        <p class="rc-detail">${t("recap.totalDetail", { count:`<b>${stats.count}</b>`, days:`<b>${stats.days.size}</b>` })}</p>
        <p class="rc-hint-line">${escapeHtml(t("recap.totalHint"))}</p>
        ${equivN >= 2 ? `<p class="rc-equiv">${escapeHtml(t("recap.equiv", { n: equivN, title: equivBase.title }))}</p>` : ""}
        ${noteHTML}
    `, 0), foot: pai(stats.count >= 200 ? "recap.paiTotalMany" : "recap.paiTotal", { count: stats.count }, "sweet") }));

    const perDay = stats.total / daysInYearSoFar(year);
    out.push(card({ tone:"is-ocean", layout:"money", turn:150, body:`
      <p class="rc-label rc-rise">${escapeHtml(t("recap.avgLabel"))}</p>
      <div class="rc-bottom">
        <p class="rc-big rc-slam" data-count="${Math.round(perDay)}" data-code="${base}">${money(perDay)}</p>
        <p class="rc-detail rc-rise" style="--i:4">${t("recap.avgDetail", { amount:`<b>${money(stats.total / stats.count)}</b>` })}</p>
      </div>
    `, foot: pai(stats.days.size < 60 ? "recap.paiAvgLight" : "recap.paiAvg", {}, stats.days.size < 60 ? "sweet" : "smirk") }));

    const top = stats.catList[0];
    const topThree = stats.catList.slice(0, 3);
    out.push(card({ tone:"is-cat", layout:"chart", turn:210, attrs:`style="--cat:${top.meta.color}"`, body:`
      <span class="rc-cat-icon rc-pop">${top.meta.icon}</span>
      <p class="rc-label rc-rise" style="--i:1">${escapeHtml(t("recap.catLabel"))}</p>
      <p class="rc-big is-name">${letters(top.meta.name)}</p>
      <p class="rc-detail rc-rise" style="--i:4">${t("recap.catDetail", { pct:`<b>${Math.round(top.amount / stats.total * 100)}</b>`, count:`<b>${top.count}</b>` })}</p>
      ${topThree.length > 1 ? `<ol class="rc-rank rc-rise" style="--i:5">${topThree.map((c, i) => `<li style="--i:${i}">
        <span class="rc-rank-name">${escapeHtml(c.meta.name)}</span><span class="rc-rank-amt">${money(c.amount)}</span>
        <span class="rc-rank-bar"><i style="--w:${(c.amount / top.amount).toFixed(3)}"></i></span>
      </li>`).join("")}</ol>` : ""}
    `, foot: pai("recap.paiCat", { cat: top.meta.name }, "sideeye") }));

    if(stats.topTitle.count >= 3){
      const storeBody = `
        <p class="rc-label rc-rise">${escapeHtml(t("recap.storeLabel"))}</p>
        ${poster(stats.topTitle.title)}
        <p class="rc-detail rc-rise" style="--i:6">${t("recap.storeDetail", { count:`<b>${stats.topTitle.count}</b>`, amount:`<b>${money(stats.topTitle.amount)}</b>` })}</p>`;
      // 第二常出現、而且次數比較少的那筆，拿來當二選一的對手
      const rival = Object.values(stats.titles)
        .filter(x => x.title !== stats.topTitle.title && x.count >= 2 && x.count < stats.topTitle.count)
        .sort((a, b) => b.count - a.count)[0];
      out.push(card({ tone:"is-cream", layout:"poster", turn:70, attrs: rival ? "data-quiz" : "",
        body: rival
          ? quiz(t("recap.quizStore"), [{ html: quoted(stats.topTitle.title), right: true }, { html: quoted(rival.title) }], storeBody, stats.topTitle.count + rival.count)
          : storeBody,
        foot: pai("recap.paiStore", { title: stats.topTitle.title }, "sideeye") }));
    }

    out.push(card({ tone:"is-mist", layout:"poster", turn:200, body:`
      <p class="rc-label rc-rise">${escapeHtml(t("recap.firstLabel"))}</p>
      ${poster(stats.first.title)}
      <p class="rc-detail rc-rise" style="--i:6">${escapeHtml(t("recap.firstDetail", { date: formatDate(stats.first.date), amount: moneyText(base, stats.first.myShare) }))}</p>
    `, foot: pai("recap.paiFirst", {}, "smile") }));

    if(stats.currencies.size >= 2){
      const names = Array.from(stats.currencies).map(code => {
        const c = CURRENCIES.find(x => x.code === code);
        return c ? c.label : code;
      });
      out.push(card({ tone:"is-plum", layout:"money", turn:350, body:`
        <p class="rc-label rc-rise">${escapeHtml(t("recap.currencyLabel"))}</p>
        <div class="rc-bottom">
          <p class="rc-big rc-slam">${escapeHtml(t("recap.currencyValue", { n: names.length }))}</p>
          <p class="rc-detail rc-rise" style="--i:4">${escapeHtml(names.join("、"))}</p>
        </div>
      `, foot: pai("recap.paiCurrency", {}, "joy") }));
    }

    // ---------- 第二章：跟誰一起 ----------

    // 一起吃飯的次數太少就不具代表性，改講一起分帳的次數
    const foodTop = topOf(stats.food);
    const partner = foodTop && foodTop.count >= 3 ? { ...foodTop, meal:true } : topOf(stats.all);

    // 同一個人不要連續好幾張：最佳旅伴、最常幫你先付的人如果跟前面的是同一個，
    // 就不另開一張，改在那個人的卡片多一行
    const buddyTop = topOf(stats.travel);
    const buddy = buddyTop && buddyTop.count >= 3 ? buddyTop : null;
    const helperId = Object.keys(stats.helpers).sort((a, b) => stats.helpers[b].amount - stats.helpers[a].amount)[0];
    const extra = {};
    const addExtra = (id, html) => { (extra[id] = extra[id] || []).push(html); };
    const buddyOwn = !!buddy && !(partner && buddy.id === partner.id);
    if(buddy && !buddyOwn) addExtra(buddy.id, t("recap.alsoBuddy", { count:`<b>${buddy.count}</b>` }));
    const helperOwn = !!helperId && !(partner && helperId === partner.id) && !(buddyOwn && helperId === buddy.id);
    if(helperId && !helperOwn) addExtra(helperId, t("recap.alsoHelper", { count:`<b>${stats.helpers[helperId].count}</b>`, amount:`<b>${money(stats.helpers[helperId].amount)}</b>` }));
    const extraLines = (id, from) => (extra[id] || []).map((html, n) => `<p class="rc-detail rc-rise" style="--i:${from + n}">${html}</p>`).join("");

    if(partner){
      const name = memberById[partner.id];
      const partnerBody = `
        ${orbit(ctx, partner.id, partner.count)}
        <p class="rc-label rc-rise" style="--i:2">${escapeHtml(t(partner.meal ? "recap.partnerFoodLabel" : "recap.partnerAllLabel"))}</p>
        <p class="rc-big is-name">${letters(name)}</p>
        <p class="rc-detail rc-rise" style="--i:5">${t(partner.meal ? "recap.partnerFoodDetail" : "recap.partnerAllDetail", { count:`<b>${partner.count}</b>` })}</p>
        ${extra[partner.id] ? extraLines(partner.id, 6) : `<p class="rc-detail rc-rise" style="--i:6">${t("recap.partnerPeople", { n:`<b>${Object.keys(stats.all).length}</b>` })}</p>`}`;
      // 干擾選項：一起分過帳的其他人，最多兩個；沒有別人就不用猜
      const others = Object.keys(stats.all).filter(id => id !== partner.id).sort((a, b) => stats.all[b] - stats.all[a]).slice(0, 2);
      out.push(card({ tone:"is-plum", layout:"person", turn:300, attrs: others.length ? "data-quiz" : "",
        body: others.length
          ? quiz(t(partner.meal ? "recap.quizPartnerFood" : "recap.quizPartnerAll"),
              [{ html: escapeHtml(name), right: true }].concat(others.map(id => ({ html: escapeHtml(memberById[id]) }))), partnerBody, partner.count)
          : partnerBody,
        foot: pai("recap.paiPartner", { name }, "sweet") }));
      ctx.partnerName = name;
    }

    const spender = topOf(stats.withAmt);
    if(spender && partner && spender.id !== partner.id){
      out.push(card({ tone:"is-wine", layout:"person", turn:80, body:`
        ${faceRing(ctx, spender.id)}
        <p class="rc-label rc-rise" style="--i:2">${escapeHtml(t("recap.spendWithLabel"))}</p>
        <p class="rc-big is-name">${letters(memberById[spender.id])}</p>
        <p class="rc-detail rc-rise" style="--i:5">${t("recap.spendWithDetail", { amount:`<b>${money(stats.withAmt[spender.id])}</b>` })}</p>
      `, foot: pai("recap.paiSpendWith", { name: memberById[spender.id] }, "smirk") }));
    }

    const crew = Object.keys(stats.all).sort((a, b) => stats.all[b] - stats.all[a]).slice(0, 3);
    if(crew.length >= 2){
      out.push(card({ tone:"is-mist", layout:"chart", turn:200, body:`
        <p class="rc-label rc-rise">${escapeHtml(t("recap.crewLabel"))}</p>
        <ol class="rc-crew">${crew.map((id, i) => `<li class="rc-crew-row" style="--i:${i + 1}">
          ${faceHTML(ctx, id, "rc-crew-face")}
          <span class="rc-crew-name">${escapeHtml(memberById[id])}</span>
          <span class="rc-crew-count">${escapeHtml(t("recap.crewCount", { count: stats.all[id] }))}</span>
        </li>`).join("")}</ol>
      `, foot: pai("recap.paiCrew", {}, "sweet") }));
    }

    if(buddyOwn){
      out.push(card({ tone:"is-ocean", layout:"person", turn:120, body:`
        ${faceRing(ctx, buddy.id)}
        <p class="rc-label rc-rise" style="--i:2">${escapeHtml(t("recap.buddyLabel"))}</p>
        <p class="rc-big is-name">${letters(memberById[buddy.id])}</p>
        <p class="rc-detail rc-rise" style="--i:5">${t("recap.buddyDetail", { count:`<b>${buddy.count}</b>` })}</p>
        ${extraLines(buddy.id, 6)}
      `, foot: pai("recap.paiBuddy", { name: memberById[buddy.id] }, "joy") }));
    }

    if(helperOwn){
      const helper = stats.helpers[helperId];
      out.push(card({ tone:"is-pine", layout:"person", turn:40, body:`
        ${faceRing(ctx, helperId)}
        <p class="rc-label rc-rise" style="--i:2">${escapeHtml(t("recap.helperLabel"))}</p>
        <p class="rc-big is-name">${letters(memberById[helperId])}</p>
        <p class="rc-detail rc-rise" style="--i:5">${t("recap.helperDetail", { count:`<b>${helper.count}</b>`, amount:`<b>${money(helper.amount)}</b>` })}</p>
      `, foot: pai("recap.paiHelper", { name: memberById[helperId] }, "sweet") }));
    }

    if(stats.paidCount > 0 && stats.paidForOthers > 0){
      const frontedId = Object.keys(stats.fronted).sort((a, b) => stats.fronted[b] - stats.fronted[a])[0];
      out.push(card({ tone:"is-brand", layout:"money", turn:250, body:`
        <p class="rc-label rc-rise">${escapeHtml(t("recap.paidLabel"))}</p>
        <div class="rc-bottom">
          <p class="rc-big rc-slam" data-count="${Math.round(stats.paidForOthers)}" data-code="${base}">${money(stats.paidForOthers)}</p>
          <p class="rc-detail rc-rise" style="--i:4">${t("recap.paidDetail", { count:`<b>${stats.paidCount}</b>` })}</p>
          ${frontedId ? `<p class="rc-detail rc-rise" style="--i:5">${t("recap.frontedDetail", { name:`<b>${escapeHtml(memberById[frontedId])}</b>`, amount:`<b>${money(stats.fronted[frontedId])}</b>` })}</p>` : ""}
        </div>
      `, foot: pai("recap.paiPaid", {}, "smirk") }));
    }

    if(stats.lively.people >= 3){
      // 點一下，那天一起的人一個一個跳出來（最多 8 個，其他的用「還有 N 人」）
      const crowd = stats.lively.ids.filter(id => memberById[id]);
      const shown = crowd.slice(0, 8);
      out.push(card({ tone:"is-cream", layout:"poster", turn:310, attrs:"data-quiz", body: quiz(t("recap.livelyLabel"), [{ html: escapeHtml(t("recap.livelyTap")), right: true }], `
        <p class="rc-label">${escapeHtml(t("recap.livelyLabel"))}</p>
        ${poster(stats.lively.title)}
        <div class="rc-people">${shown.map((id, i) => `<span class="rc-person" style="--i:${i}">${faceHTML(ctx, id, "rc-person-face")}<small>${escapeHtml(memberById[id])}</small></span>`).join("")}${stats.lively.people > shown.length ? `<span class="rc-person rc-person-more" style="--i:${shown.length}">${escapeHtml(t("recap.livelyMore", { n: stats.lively.people - shown.length }))}</span>` : ""}</div>
        <p class="rc-detail">${t("recap.livelyDetail", { date: escapeHtml(formatDate(stats.lively.date)), n:`<b>${stats.lively.people}</b>` })}</p>
      `, 0), foot: pai("recap.paiLively", {}, "joy") }));
    }

    if(stats.messages > 0){
      const talker = topOf(stats.talkers);
      out.push(card({ tone:"is-plum", layout:"money", turn:170, body:`
        <p class="rc-label rc-rise">${escapeHtml(t("recap.messagesLabel"))}</p>
        <div class="rc-bottom">
          <p class="rc-big rc-slam">${escapeHtml(t("recap.messagesValue", { n: stats.messages }))}</p>
          <p class="rc-detail rc-rise" style="--i:4">${t("recap.messagesMine", { n:`<b>${stats.myMessages}</b>` })}</p>
          ${talker ? `<p class="rc-detail rc-rise" style="--i:5">${t("recap.messagesTop", { name:`<b>${escapeHtml(memberById[talker.id])}</b>` })}</p>` : ""}
        </div>
      `, foot: pai("recap.paiMessages", {}, "smile") }));
    }

    // ---------- 第三章：你的節奏 ----------

    const peak = stats.months.indexOf(Math.max(...stats.months));
    const peakAmt = stats.months[peak];
    const monthBody = `
      <p class="rc-label rc-rise">${escapeHtml(t("recap.monthLabel"))}</p>
      <p class="rc-big is-name">${letters(monthName(peak))}</p>
      <p class="rc-detail rc-rise" style="--i:3">${t("recap.monthDetail", { amount:`<b>${money(peakAmt)}</b>` })}</p>
      ${stats.days.size >= 15 ? yearGrid(ctx, peak) : bars(stats.months, peak, "", i => String(i + 1))}`;
    // 選項：最高的、第二高的（比較難猜）、最低的有花錢的月份，照月份先後排，才不會從順序看出答案
    const ranked = stats.months.map((v, i) => ({ v, i })).filter(m => m.v > 0).sort((a, b) => b.v - a.v);
    const monthOpts = ranked.length >= 2 ? [ranked[0], ranked[1]].concat(ranked.length >= 3 ? [ranked[ranked.length - 1]] : []) : [];
    out.push(card({ tone:"is-mist", layout:"chart", turn:150, attrs: monthOpts.length ? "data-quiz" : "",
      body: monthOpts.length
        ? quiz(t("recap.quizMonth"), monthOpts.map((m, n) => ({ i: m.i, html: escapeHtml(monthName(m.i)), right: n === 0 })).sort((x, y) => x.i - y.i), monthBody, 0)
        : monthBody, foot: pai("recap.paiMonth", { month: monthName(peak) }, "stare") }));

    const peakDay = stats.weekdays.indexOf(Math.max(...stats.weekdays));
    out.push(card({ tone:"is-cream", layout:"chart", turn:20, body:`
      <p class="rc-label rc-rise">${escapeHtml(t("recap.weekdayLabel"))}</p>
      <p class="rc-big is-name">${letters(weekdayName(peakDay, "long"))}</p>
      <p class="rc-detail rc-rise" style="--i:3">${t("recap.weekdayDetail", { amount:`<b>${money(stats.weekdays[peakDay])}</b>` })}</p>
      ${bars(stats.weekdays, peakDay, "is-week", i => weekdayName(i, "narrow"))}
    `, foot: pai("recap.paiWeekday", { day: weekdayName(peakDay, "long") }, "smirk") }));

    if(stats.logged >= 10){
      const peakHour = stats.hours.indexOf(Math.max(...stats.hours));
      const lateish = peakHour >= 22 || peakHour < 4;
      out.push(card({ tone:"is-ocean", layout:"chart", turn:230, body:`
        <p class="rc-label rc-rise">${escapeHtml(t("recap.hourLabel"))}</p>
        <p class="rc-big is-name">${letters(hourName(peakHour))}</p>
        <p class="rc-detail rc-rise" style="--i:3">${t("recap.hourDetail", { n:`<b>${stats.logged}</b>`, count:`<b>${stats.hours[peakHour]}</b>` })}</p>
        ${clock(stats.hours, peakHour)}
      `, foot: pai(lateish ? "recap.paiHourLate" : "recap.paiHour", {}, lateish ? "sleep" : "smile") }));
    }


    // 那天只有最貴的那一筆的話，跟壓軸那張講的是同一件事，不用重複
    const topDay = stats.byDay[stats.topDay];
    if(topDay.count > 1) out.push(card({ tone:"is-brand", layout:"money", turn:270, body:`
      <p class="rc-label rc-rise">${escapeHtml(t("recap.dayLabel"))}</p>
      <div class="rc-bottom">
        <p class="rc-big is-name">${letters(formatDate(stats.topDay))}</p>
        <p class="rc-detail rc-rise" style="--i:6">${t("recap.dayDetail", { amount:`<b>${money(topDay.amount)}</b>`, count:`<b>${topDay.count}</b>` })}</p>
      </div>
    `, foot: pai("recap.paiDay", {}, "shock") }));

    // ---------- 第四章：壓軸 ----------

    if(stats.repayCount > 0){
      out.push(card({ tone:"is-pine", layout:"money", turn:60, body:`
        <p class="rc-label rc-rise">${escapeHtml(t("recap.repayLabel"))}</p>
        <div class="rc-bottom">
          <p class="rc-big rc-slam">${escapeHtml(t("recap.repayValue", { n: stats.repayCount }))}</p>
          <p class="rc-detail rc-rise" style="--i:4">${t("recap.repayDetail", { sent:`<b>${money(stats.repaySent)}</b>`, received:`<b>${money(stats.repayReceived)}</b>` })}</p>
          ${topOf(stats.repayWith) ? `<p class="rc-detail rc-rise" style="--i:5">${t("recap.repayWith", { name:`<b>${escapeHtml(memberById[topOf(stats.repayWith).id])}</b>` })}</p>` : ""}
        </div>
      `, foot: pai("recap.paiRepay", {}, "joy") }));
    }

    // 最貴的一筆：自己點開
    const p = stats.priciest;
    out.push(card({ tone:"is-wine", layout:"money", turn:40, attrs:"data-quiz", body: quiz(t("recap.priciestLabel"), [{ html: escapeHtml(t("recap.tapReveal")), right: true }], `
        <p class="rc-label">${escapeHtml(t("recap.priciestLabel"))}</p>
        <p class="rc-big" data-count-later="${Math.round(p.myShare)}" data-code="${base}">${money(p.myShare)}</p>
        <p class="rc-detail"><b>${escapeHtml(p.title)}</b>・${escapeHtml(formatDate(p.date))}</p>
    `, 0), foot: pai("recap.paiPriciest", {}, "shock") }));

    const award = pickAward(stats);
    ctx.award = t("recap.award." + award.id);
    out.push(card({ tone:"is-award", layout:"center", turn:20, disk:false, bg:"sunrise", body:`
      <p class="rc-label rc-rise">${escapeHtml(t("recap.awardLabel"))}</p>
      <div class="rc-award">
        ${confetti()}
        <span class="rc-award-pie">${typeof sbPieMascotSVG === "function" ? sbPieMascotSVG(0, "joy", true, { outfit: "crown" }) : ""}</span>
      </div>
      <p class="rc-stamp"><span>${escapeHtml(ctx.award)}</span></p>
      <p class="rc-detail rc-rise" style="--i:9">${escapeHtml(t("recap.awardWhy." + award.id, award.vars))}</p>
    ` }));

    ctx.tiles = [
      { ...SHARE_TONES.cream, label:t("recap.finalTotal"), value:moneyText(base, stats.total), sub:t("recap.totalDetail", { count:stats.count, days:stats.days.size }) },
      { ...SHARE_TONES.indigo, label:t("recap.priciestLabel"), value:moneyText(base, p.myShare), sub:p.title },
      ctx.partnerName
        ? { ...SHARE_TONES.indigo, label:t(partner.meal ? "recap.partnerFoodLabel" : "recap.partnerAllLabel"), value:ctx.partnerName, sub:t(partner.meal ? "recap.partnerFoodDetail" : "recap.partnerAllDetail", { count:partner.count }) }
        : { ...SHARE_TONES.indigo, label:t("recap.avgLabel"), value:moneyText(base, perDay), sub:t("recap.avgDetail", { amount:moneyText(base, stats.total / stats.count) }) },
      { ...SHARE_TONES.rose, label:t("recap.monthLabel"), value:monthName(peak), sub:t("recap.monthDetail", { amount:moneyText(base, peakAmt) }) }
    ];
    const canShare = !!(navigator.canShare && navigator.share);
    const finalKey = stats.repayCount > 0 ? "recap.paiFinalGood" : stats.count >= 100 ? "recap.paiFinalBusy" : "recap.paiFinal";
    ctx.paiLine = typeof sbPieMascotSVG === "function" && !(window.sbNagMode && sbNagMode() === "off") ? t(finalKey, { name: myName }) : "";
    out.push(card({ tone:"is-final", layout:"final", turn:330, disk:false, bg:"mesh", body:`
      <h2 class="rc-final-title rc-rise">${escapeHtml(t("recap.finalTitle", { name: myName, year }))}</h2>
      <p class="rc-final-award rc-rise" style="--i:1">${escapeHtml(ctx.award)}</p>
      ${finalCharts(ctx)}
      <div class="rc-tiles">${ctx.tiles.map((tile, i) => `<div class="rc-tile" style="--i:${i};--tbg:${tile.bg};--tfg:${tile.fg};--tsoft:${tile.soft}">
        <span class="rc-tile-label">${escapeHtml(tile.label)}</span>
        <b class="rc-tile-value">${escapeHtml(tile.value)}</b>
        <span class="rc-tile-sub">${escapeHtml(tile.sub)}</span>
      </div>`).join("")}</div>
      <p class="rc-tiles-cap rc-rise" style="--i:6">${escapeHtml(t("recap.finalTiles"))}</p>
      <div class="rc-actions rc-rise" style="--i:7">
        ${canShare ? `<button type="button" class="rc-btn" id="rcShareBtn">${sbIcon("upload")}${escapeHtml(t("recap.share"))}</button>` : ""}
        <button type="button" class="rc-btn${canShare ? " is-ghost" : ""}" id="rcSaveBtn">${sbIcon("download")}${escapeHtml(t("recap.save"))}</button>
        <button type="button" class="rc-btn is-ghost" id="rcReplayBtn" ${canShare ? 'style="grid-column:1 / -1"' : ""}>${sbIcon("rotate")}${escapeHtml(t("recap.replay"))}</button>
      </div>
      <p class="rc-share-msg" id="rcShareMsg" role="status"></p>
    `, foot: pai(finalKey, { name: myName }, "joy") }));
    return out;
  }

  // 分享圖用的類別切片：前三名加「其他」，顏色跟分享圖的圓餅一樣
  function catSlices(stats){
    const cats = stats.catList;
    const shown = cats.slice(0, 3).map((s, i) => ({ name: s.meta.name, amount: s.amount, color: SHARE_PIE[i] }));
    const rest = cats.slice(3).reduce((sum, s) => sum + s.amount, 0);
    if(rest > 0) shown.push({ name: t("recap.otherCat"), amount: rest, color: SHARE_PIE[3] });
    return shown;
  }
  // 最後一頁的兩張小圖：錢花在哪（比例條）、每個月花多少（長條）
  function finalCharts(ctx){
    const { stats } = ctx;
    const slices = catSlices(stats);
    const max = Math.max(...stats.months) || 1;
    const peak = stats.months.indexOf(max);
    return `<div class="rc-mini rc-rise" style="--i:2">
      <p class="rc-mini-label">${escapeHtml(t("recap.finalCats"))}</p>
      <div class="rc-catbar" aria-hidden="true">${slices.map((sl, i) => `<i style="--w:${(sl.amount / stats.total).toFixed(4)};--c:${sl.color};--i:${i}"></i>`).join("")}</div>
      <ul class="rc-catkey">${slices.map(sl => `<li><i style="--c:${sl.color}"></i>${escapeHtml(sl.name)} <b>${Math.round(sl.amount / stats.total * 100)}%</b></li>`).join("")}</ul>
      <p class="rc-mini-label">${escapeHtml(t("recap.finalMonths"))}</p>
      <div class="rc-minibars" aria-hidden="true">${stats.months.map((v, i) => `<span class="${i === peak ? "is-peak" : ""}" style="--i:${i}"><i style="--h:${(v / max).toFixed(3)}"></i><small>${i + 1}</small></span>`).join("")}</div>
    </div>`;
  }

  // 所有「先猜再揭曉」的卡片：點了就標出對錯，停一下再換成答案
  function wireQuizzes(){
    track.querySelectorAll("[data-quiz]").forEach(slide => {
      const btns = slide.querySelectorAll(".rc-guess-btn");
      const msg = slide.querySelector(".rc-guess-msg");
      const keys = slide.dataset.quiz === "total" ? ["recap.guessRight", "recap.guessWrong"] : ["recap.quizRight", "recap.quizWrong"];
      slide.querySelector(".rc-guess").addEventListener("click", e => {
        const btn = e.target.closest(".rc-guess-btn");
        if(!btn || slide.classList.contains("is-guessed")) return;
        slide.classList.add("is-guessed");
        msg.textContent = "";
        // 只有一個按鈕的是「點一下揭曉」，直接翻開
        if(btns.length === 1){ revealQuiz(slide); return; }
        const right = btn.hasAttribute("data-right");
        btns.forEach(b => {
          b.disabled = true;
          if(b.hasAttribute("data-right")) b.classList.add("is-right");
        });
        if(!right) btn.classList.add("is-wrong");
        // 答對震一下、按鈕炸光點；答錯震兩下、正確答案閃兩次
        if(right){ btn.insertAdjacentHTML("beforeend", spark()); buzz(25); }
        else { slide.querySelector(".rc-guess").classList.add("is-missed"); buzz([40, 60, 40]); }
        msg.textContent = t(right ? keys[0] : keys[1]);
        setTimeout(() => revealQuiz(slide), reducedMotion ? 0 : 1100);
      });
    });
  }
  function revealQuiz(slide){
    slide.classList.add("is-revealed");
    slide.scrollTop = 0;
    fitBigText();
    slide.querySelectorAll("[data-count-later]").forEach(el => {
      el.dataset.count = el.dataset.countLater;
      countUp(el);
    });
  }
  function resetQuizzes(){
    track.querySelectorAll("[data-quiz]").forEach(slide => {
      slide.classList.remove("is-guessed", "is-revealed");
      slide.querySelector(".rc-guess-msg").textContent = "";
      slide.querySelectorAll(".rc-guess-btn").forEach(b => { b.disabled = false; b.classList.remove("is-right", "is-wrong"); });
      slide.querySelectorAll(".rc-spark").forEach(el => el.remove());
      slide.querySelector(".rc-guess").classList.remove("is-missed", "is-nudge");
      slide.querySelectorAll("[data-count-later]").forEach(el => { delete el.dataset.count; });
    });
  }

  // ---------- 分享圖：1080×1920（手機直式），直接畫，不靠截圖 ----------
  function fitFont(c, text, weight, size, maxW){
    let s = size;
    c.font = `${weight} ${s}px ${FONT}`;
    while(s > 24 && c.measureText(text).width > maxW){
      s -= 2;
      c.font = `${weight} ${s}px ${FONT}`;
    }
    return s;
  }
  // 分享圖只用靛藍、米白、玫瑰三個色系，類別原本的鮮豔色放在一起會太花
  const SHARE_TONES = {
    cream:{ bg:"#F6EEDF", fg:"#23254F", soft:"#5F5A6E" },
    indigo:{ bg:"#343772", fg:"#F5F4FF", soft:"#C9CCF2" },
    rose:{ bg:"#F0B8C8", fg:"#3F1630", soft:"#6B2C48" }
  };
  const SHARE_PIE = ["#F6EEDF", "#F0B8C8", "#9298D2", "#565A9C"];
  const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
  function truncate(c, text, maxW){
    if(c.measureText(text).width <= maxW) return text;
    let s = text;
    while(s.length > 1 && c.measureText(s + "…").width > maxW) s = s.slice(0, -1);
    return s + "…";
  }

  function roundRectPath(c, x, y, w, h, rad){
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  // 把這一年的花費切成幾片，跟 logo 一樣每片往外推開一點：每個人的圖都不一樣
  function drawYearPie(c, cx, cy, radius, slices){
    const total = slices.reduce((sum, s) => sum + s.amount, 0);
    let start = -Math.PI / 2;
    slices.forEach(s => {
      const sweep = s.amount / total * Math.PI * 2;
      const mid = start + sweep / 2;
      const push = slices.length > 1 ? 9 : 0;
      const x = cx + Math.cos(mid) * push, y = cy + Math.sin(mid) * push;
      c.beginPath();
      c.moveTo(x, y);
      c.arc(x, y, radius, start, start + sweep);
      c.closePath();
      c.fillStyle = s.color;
      c.fill();
      start += sweep;
    });
  }

  function loadPaiImage(){
    if(typeof sbPieStandaloneSVG !== "function") return Promise.resolve(null);
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sbPieStandaloneSVG(0, "joy"));
    });
  }

  async function renderShareImage(ctx){
    if(document.fonts && document.fonts.load){
      await Promise.all([document.fonts.load(`900 120px ${FONT}`), document.fonts.load(`700 44px ${FONT}`), document.fonts.load(`600 30px ${FONT}`)]).catch(()=>{});
    }
    const W = 1080, H = 1920, PAD = 84, INNER = W - PAD * 2;
    const INK = "#F5F4FF", SOFT = "#C9CCF2";
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext("2d");
    c.fillStyle = "#23254F";
    c.fillRect(0, 0, W, H);
    c.textBaseline = "alphabetic";

    c.fillStyle = SOFT;
    c.font = `700 30px ${FONT}`;
    c.textAlign = "left";
    c.fillText("GROUPS", PAD, 132);
    c.textAlign = "right";
    c.font = `600 30px ${FONT}`;
    c.fillText(truncate(c, ctx.groupName, INNER - 260), W - PAD, 132);
    c.textAlign = "left";

    // 年份撐滿整個版面寬，是這張圖的主角
    const yearText = String(ctx.year);
    let yearSize = 200;
    c.font = `900 ${yearSize}px ${FONT}`;
    yearSize = Math.floor(yearSize * INNER / c.measureText(yearText).width);
    c.font = `900 ${yearSize}px ${FONT}`;
    c.fillStyle = "#F6EEDF";
    const yearBase = 186 + c.measureText(yearText).actualBoundingBoxAscent;
    c.fillText(yearText, PAD + c.measureText(yearText).actualBoundingBoxLeft, yearBase);

    const title = t("recap.coverTitle", { name: ctx.myName }) + (ctx.award ? "・" + ctx.award : "");
    c.fillStyle = INK;
    fitFont(c, title, 700, 52, INNER);
    c.fillText(title, PAD, yearBase + 104);

    // 花費圓餅和圖例
    const pieTop = yearBase + 160, radius = 140;
    const shown = catSlices(ctx.stats);
    const pieX = PAD + radius + 10, pieY = pieTop + radius + 10;
    drawYearPie(c, pieX, pieY, radius, shown);

    const legendX = PAD + radius * 2 + 84, rowH = 84;
    let ly = pieY - (shown.length - 1) * rowH / 2;
    shown.forEach(s => {
      const pct = Math.round(s.amount / ctx.stats.total * 100) + "%";
      c.fillStyle = s.color;
      roundRectPath(c, legendX, ly - 14, 28, 28, 8);
      c.fill();
      c.textBaseline = "middle";
      c.fillStyle = INK;
      c.font = `700 38px ${FONT}`;
      c.textAlign = "right";
      c.fillText(pct, W - PAD, ly + 1);
      const pctW = c.measureText(pct).width;
      c.textAlign = "left";
      c.font = `600 34px ${FONT}`;
      c.fillText(truncate(c, s.name, W - PAD - pctW - 24 - legendX - 48), legendX + 48, ly + 1);
      c.textBaseline = "alphabetic";
      ly += rowH;
    });

    // 圓餅下面：每個月花多少的長條，最高的那個月用米白
    const barsTop = pieTop + radius * 2 + 110, barsH = 120, mGap = 12;
    c.fillStyle = SOFT;
    c.font = `600 28px ${FONT}`;
    c.fillText(t("recap.finalMonths"), PAD, barsTop - 26);
    const months = ctx.stats.months, mMax = Math.max(...months) || 1, mPeak = months.indexOf(mMax);
    const barW = (INNER - mGap * 11) / 12;
    months.forEach((v, i) => {
      const h = Math.max(6, v / mMax * barsH);
      const x = PAD + i * (barW + mGap);
      c.fillStyle = i === mPeak ? "#F6EEDF" : "rgba(146,152,210,.55)";
      roundRectPath(c, x, barsTop + barsH - h, barW, h, 8);
      c.fill();
      c.fillStyle = i === mPeak ? INK : SOFT;
      c.font = `${i === mPeak ? 700 : 600} 22px ${FONT}`;
      c.textAlign = "center";
      c.fillText(String(i + 1), x + barW / 2, barsTop + barsH + 34);
      c.textAlign = "left";
    });

    // 下方四格：跟回顧卡片同一套底色
    const gap = 24, tileW = (INNER - gap) / 2;
    // 長條下面一條：派派和她的年度總評（派派提醒關掉時不畫）
    const paiImg = ctx.paiLine ? await loadPaiImage() : null;
    const afterBars = barsTop + barsH + 60;
    const tilesTop = afterBars + (paiImg ? 120 : 24);
    if(paiImg){
      const sy = afterBars + 10, size = 84;
      // 深藍底上派派會糊掉：墊一個奶油色圓底
      c.fillStyle = "#F6EEDF";
      c.beginPath();
      c.arc(PAD + size / 2, sy + size / 2, size / 2, 0, Math.PI * 2);
      c.fill();
      c.drawImage(paiImg, PAD + 10, sy + 10, size - 20, size - 20);
      c.fillStyle = INK;
      c.textBaseline = "middle";
      fitFont(c, ctx.paiLine, 700, 40, INNER - size - 28);
      c.fillText(ctx.paiLine, PAD + size + 28, sy + size / 2 + 2);
      c.textBaseline = "alphabetic";
    }
    const tileH = (H - PAD - tilesTop - gap) / 2;
    ctx.tiles.forEach((tile, i) => {
      const x = PAD + (i % 2) * (tileW + gap);
      const y = tilesTop + Math.floor(i / 2) * (tileH + gap);
      c.fillStyle = tile.bg;
      roundRectPath(c, x, y, tileW, tileH, 36);
      c.fill();
      const tx = x + 40, maxW = tileW - 80;
      c.fillStyle = tile.soft;
      c.font = `600 30px ${FONT}`;
      c.fillText(truncate(c, tile.label, maxW), tx, y + 72);
      c.fillStyle = tile.fg;
      fitFont(c, tile.value, 900, 68, maxW);
      c.fillText(tile.value, tx, y + tileH - 104);
      c.fillStyle = tile.soft;
      c.font = `600 28px ${FONT}`;
      c.fillText(truncate(c, tile.sub, maxW), tx, y + tileH - 46);
    });
    return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  }

  function wireShare(ctx){
    const msg = document.getElementById("rcShareMsg");
    const fileName = `splitbill-${ctx.year}.png`;
    function download(blob){
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      msg.textContent = t("recap.saved");
    }
    const saveBtn = document.getElementById("rcSaveBtn");
    saveBtn.addEventListener("click", async () => {
      saveBtn.disabled = true;
      try{ download(await renderShareImage(ctx)); }
      catch(e){ msg.textContent = t("recap.shareFailed"); }
      saveBtn.disabled = false;
    });
    const shareBtn = document.getElementById("rcShareBtn");
    if(shareBtn) shareBtn.addEventListener("click", async () => {
      shareBtn.disabled = true;
      try{
        const blob = await renderShareImage(ctx);
        const file = new File([blob], fileName, { type:"image/png" });
        if(navigator.canShare({ files:[file] })) await navigator.share({ files:[file] });
        else download(blob);
      }catch(e){
        if(e && e.name !== "AbortError") msg.textContent = t("recap.shareFailed");
      }
      shareBtn.disabled = false;
    });
    document.getElementById("rcReplayBtn").addEventListener("click", () => {
      slides.forEach(s => s.classList.remove("is-on"));
      track.querySelectorAll("[data-done]").forEach(el => { delete el.dataset.done; el.classList.remove("is-landed"); });
      resetQuizzes();
      goTo(0);
    });
  }

  // ---------- 卡片切換 ----------
  // 用 transform 自己移動，不靠原生橫向捲動：手機瀏覽器對捲動吸附的行為
  // 不一致，有時根本滑不動；這樣手指拖多少卡片就跟多少，滑鼠也能拖。
  let slides = [];
  let rail = null;
  let index = 0;
  function placeRail(dragPx, animate){
    if(!rail) return;
    rail.style.transition = animate && !reducedMotion ? "transform .38s cubic-bezier(.16,1,.3,1)" : "none";
    rail.style.transform = `translate3d(calc(${-index * 100}% + ${dragPx}px),0,0)`;
    // 拖的時候卡片跟著手指微微轉向、往後退一點，放開再彈回來
    const s = slides[index];
    slides.forEach(x => { if(x !== s && x.style.transform){ x.style.transition = "transform .45s cubic-bezier(.16,1,.3,1)"; x.style.transform = ""; } });
    if(s && !reducedMotion){
      s.style.transition = animate ? "transform .45s cubic-bezier(.34,1.4,.5,1)" : "none";
      s.style.transform = dragPx ? `perspective(1000px) rotateY(${(dragPx * -.045).toFixed(2)}deg) scale(${(1 - Math.min(.07, Math.abs(dragPx) / 2600)).toFixed(3)})` : "";
    }
  }
  // 換卡時舊卡的內容往滑走的方向淡出、帶一點模糊，新卡的內容接著浮上來，兩張中間不會有空白的斷點
  let outTimer = null;
  // 題目還沒作答（或答案還沒翻開）不能往下一張：選項抖一下、提示先選答案，卡片彈回原位
  const quizLocked = slide => slide && slide.hasAttribute("data-quiz") && !slide.classList.contains("is-revealed");
  function nudgeQuiz(slide){
    const group = slide.querySelector(".rc-guess");
    if(!slide.classList.contains("is-guessed")){
      slide.querySelector(".rc-guess-msg").textContent = t("recap.quizFirst");
      group.classList.remove("is-nudge");
      void group.offsetWidth;
      group.classList.add("is-nudge");
    }
  }
  // origin：點的位置（從那裡擴散成下一張）；false 表示是拖曳換卡，維持左右滑
  function goTo(i, origin){
    if(!slides.length) return;
    const target = Math.max(0, Math.min(slides.length - 1, i));
    if(target > index && quizLocked(slides[index])){
      nudgeQuiz(slides[index]);
      placeRail(0, true);
      return;
    }
    if(target > index){
      try { localStorage.setItem("sb-recap-swiped", "1"); } catch(e){}
    }
    if(origin !== false && target !== index && !reducedMotion && document.startViewTransition){
      const r = stage.getBoundingClientRect(), fwd = target > index;
      const o = origin || { x: fwd ? r.right - 40 : r.left + 40, y: r.top + r.height / 2 };
      const root = document.documentElement;
      root.style.setProperty("--rc-vx", Math.round(o.x - r.left) + "px");
      root.style.setProperty("--rc-vy", Math.round(o.y - r.top) + "px");
      root.classList.add("rc-vt");
      try {
        const vt = document.startViewTransition(() => { setActive(target); placeRail(0, false); });
        vt.finished.finally(() => root.classList.remove("rc-vt"));
        return;
      } catch(e){ root.classList.remove("rc-vt"); }
    }
    if(target !== index && !reducedMotion){
      const old = slides[index];
      clearTimeout(outTimer);
      slides.forEach(s => s.classList.remove("is-out", "is-out-back"));
      old.classList.add(target > index ? "is-out" : "is-out-back");
      outTimer = setTimeout(() => old.classList.remove("is-out", "is-out-back"), 600);
    }
    setActive(target);
    placeRail(0, true);
  }

  const drag = { id:null, x:0, y:0, dx:0, t:0, active:false };
  track.addEventListener("pointerdown", e => {
    if(!rail || drag.id !== null || (e.pointerType === "mouse" && e.button !== 0) || e.target.closest("button, a")) return;
    Object.assign(drag, { id:e.pointerId, x:e.clientX, y:e.clientY, dx:0, t:e.timeStamp, active:false });
  });
  track.addEventListener("pointermove", e => {
    if(e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if(!drag.active){
      if(Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)){ drag.id = null; return; }
      if(Math.abs(dx) < 8) return;
      drag.active = true;
      track.setPointerCapture(e.pointerId);
    }
    // 第一張往右、最後一張往左拉不動，只給一點阻力當回饋
    const atEdge = (index === 0 && dx > 0) || (index === slides.length - 1 && dx < 0);
    drag.dx = atEdge ? dx * .3 : dx;
    placeRail(drag.dx, false);
  });
  function endDrag(e, cancelled){
    if(e.pointerId !== drag.id) return;
    const { active, dx, t:startT } = drag;
    drag.id = null;
    // 沒拖動就是點一下：點右邊三分之二下一張、左邊上一張（最後一張要按按鈕，不跳）
    if(!active){
      if(cancelled || slides[index].classList.contains("is-final")) return;
      const r = track.getBoundingClientRect();
      goTo(index + (e.clientX - r.left > r.width / 3 ? 1 : -1), { x: e.clientX, y: e.clientY });
      return;
    }
    const fast = Math.abs(dx) > 24 && Math.abs(dx) / Math.max(1, e.timeStamp - startT) > .35;
    const far = Math.abs(dx) > track.clientWidth * .2;
    goTo(!cancelled && (fast || far) ? index + (dx < 0 ? 1 : -1) : index, false);
  }
  track.addEventListener("pointerup", e => endDrag(e, false));
  track.addEventListener("pointercancel", e => endDrag(e, true));

  // 金額從 0 跑到最終值；先用最終文字算好字級，跑動時才不會忽大忽小
  function countUp(el){
    if(reducedMotion || el.dataset.done) return;
    el.dataset.done = "1";
    const end = Number(el.dataset.count), code = el.dataset.code;
    const delay = Number(el.dataset.delay || 0), dur = 900;
    if(delay) el.textContent = moneyText(code, 0);
    setTimeout(() => {
      const start = performance.now();
      (function frame(now){
        const p = Math.min(1, Math.max(0, (now - start) / dur));
        el.textContent = moneyText(code, end * (1 - Math.pow(1 - p, 3)));
        if(p < 1) requestAnimationFrame(frame);
        else el.classList.add("is-landed");
      })(start);
    }, delay);
  }

  function setActive(i){
    index = i;
    const slide = slides[i];
    slide.classList.add("is-on");
    // 畫面外的卡片不能被 Tab 走到
    slides.forEach((s, n) => { s.inert = n !== i; });
    progress.querySelectorAll("i").forEach((seg, n) => seg.classList.toggle("is-done", n <= i));
    stage.classList.toggle("is-light-slide", slide.classList.contains("is-cream") || slide.classList.contains("is-mist"));
    prevBtn.disabled = i === 0;
    nextBtn.disabled = i === slides.length - 1;
    yearsEl.style.visibility = i === 0 ? "" : "hidden";
    slide.querySelectorAll("[data-count]").forEach(countUp);
  }

  function fitBigText(){
    // 最後一張的小方塊：金額寧可縮小也不要被截成「NT$159,…」
    track.querySelectorAll(".rc-tile-value").forEach(el => {
      el.style.fontSize = "";
      let size = parseFloat(getComputedStyle(el).fontSize);
      while(size > 13 && el.scrollWidth > el.clientWidth){
        size -= 1;
        el.style.fontSize = size + "px";
      }
    });
    track.querySelectorAll(".rc-big:not(.is-name)").forEach(el => {
      el.style.fontSize = "";
      const maxW = el.parentElement.clientWidth;
      let size = parseFloat(getComputedStyle(el).fontSize);
      while(size > 26 && el.scrollWidth > maxW){
        size -= 2;
        el.style.fontSize = size + "px";
      }
    });
    placeSplits();
  }

  // 斜切背景的斜線：右端貼著內文最下面、左端往下斜，但不碰到派派那一條；
  // 中間的空白不夠斜就改成水平線，再不夠就不畫線（只留淡淡的光）
  function placeSplits(){
    track.querySelectorAll(".rc-slide.bg-split").forEach(slide => {
      const body = slide.querySelector(".rc-body");
      let bottom = 0;
      Array.from(body.children).forEach(el => {
        if(el.offsetParent === null || !el.offsetHeight) return;
        bottom = Math.max(bottom, body.offsetTop + el.offsetTop + el.offsetHeight);
      });
      const pai = slide.querySelector(".rc-pai");
      const limit = (pai && pai.offsetHeight ? pai.offsetTop : slide.clientHeight) - 22;
      const top = bottom + 26;
      const room = limit - top;
      slide.classList.toggle("is-split-off", room < 24);
      slide.style.setProperty("--split-r", top + "px");
      slide.style.setProperty("--split-l", (top + Math.min(room, slide.clientWidth * .45)) + "px");
    });
  }

  // 整疊卡片上面飄著一層細小的光點，換卡時不跟著卡片走，看起來像同一個空間一路往下看
  function addMotes(){
    if(reducedMotion || stage.querySelector(".rc-motes")) return;
    const layer = document.createElement("div");
    layer.className = "rc-motes";
    layer.setAttribute("aria-hidden", "true");
    let html = "";
    for(let n = 0; n < 10; n++){
      const x = (n * 61 + 7) % 100, size = 3 + (n * 7) % 6, dur = 14 + (n * 5) % 12, delay = -((n * 3.7) % dur);
      html += `<i style="--x:${x}%;--s:${size}px;--t:${dur}s;--d:${delay}s;--o:${(.18 + (n % 4) * .06).toFixed(2)}"></i>`;
    }
    layer.innerHTML = html;
    stage.insertBefore(layer, stage.querySelector(".rc-arrow"));
  }

  function mount(ctx){
    track.innerHTML = `<div class="rc-rail">${buildSlides(ctx).join("")}</div>`;
    rail = track.firstElementChild;
    slides = Array.from(rail.children);
    addMotes();
    progress.innerHTML = slides.map(() => "<i></i>").join("");
    prevBtn.hidden = nextBtn.hidden = false;
    fitBigText();
    wireShare(ctx);
    wireQuizzes();
    setActive(0);
    placeRail(0, false);
    track.focus({ preventScroll:true });
  }

  prevBtn.addEventListener("click", () => goTo(index - 1));
  nextBtn.addEventListener("click", () => goTo(index + 1));
  document.addEventListener("keydown", e => {
    if(e.key === "ArrowRight"){ e.preventDefault(); goTo(index + 1); }
    else if(e.key === "ArrowLeft"){ e.preventDefault(); goTo(index - 1); }
    else if(e.key === "Escape") location.href = HOME;
  });
  window.addEventListener("resize", fitBigText);

  function defaultYear(years){
    const wanted = recapYearFor(new Date());
    return years.includes(wanted) ? wanted : years[0];
  }

  (async function boot(){
    // 開放期間以外直接回首頁；網址加 ?preview=1 可以提前看
    if(!recapYearFor(new Date()) && new URLSearchParams(location.search).get("preview") !== "1"){
      location.replace(HOME);
      return;
    }
    try{
      const { data:{ session } } = await sb.auth.getSession();
      if(!session || !session.user){
        location.href = window.SB_RECAP_LOGIN || "index.html?redirect=recap.html";
        return;
      }
      const { MEMBERS, memberById, myMember } = await loadGroupMembers(sb, session.user, true);
      if(!myMember || !myMember.group_id){
        location.href = HOME;
        return;
      }
      const [rows, repayments, feedback, life] = await Promise.all([fetchAllExpenses(myMember.group_id), fetchAllRepayments(myMember.group_id), fetchFeedback(myMember.group_id), fetchGroupLife(myMember.group_id, myMember.id)]);
      const conv = await buildConverter(rows.concat(repayments));
      const member = id => MEMBERS.find(m => m.id === id);
      const groupName = (myMember.groups && myMember.groups.name) || "";

      const statsByYear = {};
      Array.from(new Set(rows.map(r => Number((r.expense_date || "").slice(0, 4))).filter(Boolean))).forEach(y => {
        const s = computeStats(rows, repayments, feedback, y, myMember.id, memberById, conv);
        if(s.count >= MIN_EXPENSES) statsByYear[y] = s;
      });
      const years = Object.keys(statsByYear).map(Number).sort((a, b) => b - a);
      if(!years.length){
        showStatus(t("recap.emptyTitle"), t("recap.emptyText"), true);
        return;
      }

      function show(year){
        mount({ stats: statsByYear[year], life: groupLifeFor(life, year, myMember.id), year, groupName, myName: myMember.name, myId: myMember.id, base: conv.base, conv, member, memberById });
        yearsEl.querySelectorAll(".rc-year").forEach(b => b.setAttribute("aria-pressed", String(Number(b.dataset.year) === year)));
      }
      if(years.length > 1){
        yearsEl.innerHTML = years.slice(0, 4).map(y => `<button type="button" class="rc-year" data-year="${y}">${y}</button>`).join("");
        yearsEl.classList.remove("hidden");
        yearsEl.addEventListener("click", e => {
          const b = e.target.closest(".rc-year");
          if(b) show(Number(b.dataset.year));
        });
      }
      show(defaultYear(years));
    }catch(e){
      console.error("年度回顧載入失敗：", e);
      showStatus(t("recap.loadFailTitle"), t("recap.loadFailText"), true);
    }
  })();
})();
