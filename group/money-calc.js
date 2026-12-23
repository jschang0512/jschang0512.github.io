/* money-calc.js — /group/money.html 的計算，全部是純函式，不碰畫面也不上網（splitbill/tests/money-calc-test.mjs 會檢查）。
   book 是資料庫 money_all() 的整份回答：{ accounts, items, months, trades, dividends, installments, fixed, worth, moves, checks, split, split_spent, split_off, scores, guessed, was, closes, skips, prices, annual_return, goal, floor, pay_day, invest_day, pay_to }，
   頁面再加上 now（現在的月份）。月份一律用 "YYYY-MM"；金額是台幣，股價是當地的幣別。 */
(function(root){
  const num = (x)=> Number(x) || 0;
  const sum = (list, f)=> list.reduce((a, x)=> a + f(x), 0);
  const ym = (d)=> String(d).slice(0, 7);
  function addMonth(m, n){
    const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n;
    return Math.floor(t / 12) + "-" + String(t % 12 + 1).padStart(2, "0");
  }
  const monthsBetween = (a, b)=> Number(b.slice(0, 4)) * 12 + Number(b.slice(5, 7)) - Number(a.slice(0, 4)) * 12 - Number(a.slice(5, 7));
  // 1 元外幣是幾元台幣；還沒有匯率時回傳 null
  function rate(prices, cur){
    if(cur === "TWD") return 1;
    const p = prices && prices[cur + "TWD"];
    return p ? num(p.price) : null;
  }

  /* ---------- 帳戶 ---------- */
  // 這張卡還沒繳的：額度 − 分期佔住的（還沒到期的期數，加上手動填的）− App 上的剩餘額度
  const held = (book, a)=> num(a.installment_left) + sum((book.installments || []).filter((i)=> a.id && i.account_id === a.id), (i)=> instLeft(i, book.now));
  const cardUsed = (book, a, amount = a.amount)=> num(a.card_limit) - held(book, a) - num(amount);
  function cashValue(a, prices, amount = a.amount){ const r = rate(prices, a.currency); return r == null ? 0 : num(amount) * r; }

  /* ---------- 分期 ---------- */
  // 每期一樣多（算到小數兩位），除不盡的放在最後一期
  const instPay = (i)=> Math.round(num(i.total) / i.periods * 100) / 100;
  // 這個月是第幾期（從 0 開始）；沒有現在的月份就當作還沒開始
  const instNo = (i, m)=> m ? monthsBetween(ym(i.start_month), m) : -1;
  function instAt(i, m){
    const k = instNo(i, m);
    if(k < 0 || k >= i.periods) return null;
    return { name: i.name, no: k + 1, of: i.periods, pay: k === i.periods - 1 ? Math.round((num(i.total) - instPay(i) * (i.periods - 1)) * 100) / 100 : instPay(i) };
  }
  // 過了這個月還剩多少沒繳（這個月的那一期算在卡費裡，不算在這裡）
  function instLeft(i, m){
    const k = instNo(i, m);
    return k < 0 ? num(i.total) : k >= i.periods - 1 ? 0 : Math.round((num(i.total) - instPay(i) * (k + 1)) * 100) / 100;
  }
  const instEnd = (i)=> addMonth(ym(i.start_month), i.periods - 1);
  const instsAt = (list, m)=> (list || []).map((i)=> instAt(i, m)).filter(Boolean);

  /* ---------- 每月固定支出 ---------- */
  const fixedAt = (book, m)=> (book.fixed || []).filter((f)=> ym(f.start_month) <= m && (!f.end_month || ym(f.end_month) >= m));
  // 一個月的生活費拆開：spread 是平均花在每一天的，over 是生活費以外還要付的（另外算的固定支出，或固定支出比生活費還多的部分）
  function lead(book, row, m){
    const all = fixedAt(book, m), inn = sum(all.filter((f)=> f.in_living), (f)=> num(f.amount)), living = row ? num(row.living) : 0;
    const more = all.filter((f)=> !f.in_living).map((f)=> ({ n: f.name, a: -num(f.amount) })).concat(inn > living ? [{ n: "固定支出超過生活費的部分", a: living - inn }] : []);
    return { spread: Math.max(0, living - inn), more, over: -sum(more, (x)=> x.a) };
  }

  /* ---------- 股票 ---------- */
  // 平均成本法：賣出時照當時的均價扣成本，差額算已實現
  // gain 是現值減成本；gainAll 再加上領過的股息，pct 照 gainAll 算
  function holdings(trades, prices, dividends){
    const by = new Map();
    trades.slice().sort((a, b)=> a.traded_on < b.traded_on ? -1 : a.traded_on > b.traded_on ? 1 : String(a.created_at || "").localeCompare(String(b.created_at || "")))
      .forEach((t)=>{
        if(!by.has(t.symbol)) by.set(t.symbol, { symbol: t.symbol, market: t.market, shares: 0, cost: 0, costCur: 0, realized: 0, dividends: 0, last: null, trades: [] });
        const h = by.get(t.symbol), q = num(t.shares), total = num(t.total);
        h.trades.push(t); h.last = t;
        if(t.side === "sell"){
          const part = h.shares > 0 ? Math.min(1, q / h.shares) : 0, cost = h.cost * part;
          h.realized += total - cost; h.cost -= cost; h.costCur -= h.costCur * part; h.shares -= q;
          if(h.shares < 1e-9){ h.shares = 0; h.cost = 0; h.costCur = 0; }
        }else{ h.shares += q; h.cost += total; h.costCur += t.market === "TW" ? total : q * num(t.price); }
      });
    (dividends || []).forEach((d)=>{ const h = by.get(d.symbol); if(h) h.dividends += num(d.total); });
    return [...by.values()].map((h)=>{
      const p = prices && prices[h.symbol], cur = h.market === "US" ? "USD" : "TWD", r = rate(prices, cur);
      const price = p ? num(p.price) : num(h.last.price);
      const value = r == null ? h.cost : h.shares * price * r, gain = value - h.cost, gainAll = gain + h.dividends;
      return Object.assign(h, { cur, price, priceDate: p ? p.price_date : h.last.traded_on, priced: !!p, avg: h.shares ? h.costCur / h.shares : 0,
        value, gain, gainAll, pct: h.cost ? gainAll / h.cost : 0 });
    }).sort((a, b)=> b.value - a.value || b.trades.length - a.trades.length);
  }

  // 那一天手上有幾股（含當天買的）
  const sharesOn = (trades, symbol, day)=> Math.max(0, Number(sum(trades.filter((t)=> t.symbol === symbol && t.traded_on <= day), (t)=> num(t.shares) * (t.side === "sell" ? -1 : 1)).toFixed(6)));

  /* ---------- 現在有多少 ---------- */
  // 分帳還沒結清的：別人欠我是正的。設定成不算的群組（split_off）跳過
  const splitValue = (book, s)=>{ const r = rate(book.prices, s.currency); return r == null ? 0 : num(s.balance) * r; };
  const splitTotal = (book)=> sum((book.split || []).filter((s)=> !(book.split_off || []).includes(s.group_id)), (s)=> splitValue(book, s));
  // amounts：{ 帳戶 id: 數字 }，正在填「更新餘額」時先用填的數字算
  function totals(book, amounts){
    const at = (a)=> amounts && amounts[a.id] != null ? amounts[a.id] : a.amount;
    const cash = sum(book.accounts.filter((a)=> a.kind === "cash"), (a)=> cashValue(a, book.prices, at(a)));
    const card = sum(book.accounts.filter((a)=> a.kind === "card"), (a)=> cardUsed(book, a, at(a)));
    const of = (k)=> sum(book.items.filter((i)=> i.kind === k), (i)=> num(i.amount));
    const owe = of("owe"), lent = of("lent"), out = of("out"), inn = of("in");
    const stock = sum(holdings(book.trades, book.prices), (h)=> h.value);
    const split = splitTotal(book), net = cash - card - owe + lent - out + inn + split;
    return { cash, card, owe, lent, out, in: inn, split, net, stock, total: net + stock };
  }

  /* ---------- 預測 ---------- */
  const extras = (m)=> sum(m.items || [], (i)=> num(i.a));
  const flow = (m)=> num(m.salary) - num(m.living) - num(m.invest) + extras(m);
  // 每個月：est = 原本預估（存過的就用存過的，不再變），actual = 實際，value = 有實際就用實際。
  // 後面的月份永遠從「上一個月的 value」往下算，所以填了實際，之後的預估會跟著動。
  // 分期：還沒固定的月份照分期表算；固定下來的月份用當時存的那個數字（inst），之後改分期不會動到以前。
  function forecast(months, installments, fixed){
    let prev = null;
    return months.slice().sort((a, b)=> a.month < b.month ? -1 : 1).map((m)=>{
      const at = instsAt(installments, ym(m.month)), now = sum(at, (x)=> x.pay), inst = m.planned != null ? num(m.inst) : now;
      const insts = !inst ? [] : Math.abs(inst - now) < .01 ? at : [{ name: "分期", pay: inst }];
      const f = flow(m) - inst - lead({ fixed }, m, ym(m.month)).over, est = m.planned != null ? num(m.planned) : (prev == null ? 0 : prev) + f;
      const actual = m.actual != null ? num(m.actual) : null, row = { month: ym(m.month), row: m, flow: f, inst, insts, prev, est, actual, value: actual != null ? actual : est };
      prev = row.value;
      return row;
    });
  }
  // 股票照固定的年報酬率往後推：從現在的現值開始，之後每個月先長大、再加當月投入的錢
  function stockPath(start, months, yearly){
    const r = Math.pow(1 + yearly, 1 / 12);
    let v = start;
    return months.map((m)=> (v = v * r + num(m.invest)));
  }
  // 照 path（[{ month, value }]，從小到大）哪個月會到目標；到不了就是 null
  const reach = (path, amount)=>{ const x = path.find((p)=> p.value >= amount); return x ? x.month : null; };
  // 這個月實際買了多少（賣出不算）
  const bought = (trades, month)=> sum(trades.filter((t)=> t.side === "buy" && ym(t.traded_on) === month), (t)=> num(t.total));

  // 總金額的預設值：台股多抓 1 元手續費（賣出少 1 元），美股換成台幣
  function tradeTotal(market, side, shares, price, usd){
    const v = num(shares) * num(price);
    if(!v) return 0;
    return market === "TW" ? Math.max(0, Math.round(v) + (side === "sell" ? -1 : 1)) : Math.round(v * (usd || 0));
  }
  const marketOf = (symbol)=> /^\d/.test(symbol) ? "TW" : "US";
  // 使用者打的數字：可以有逗號、空白、全形、NT$、開頭的減號；不是數字就回傳 null
  function parseAmount(s){
    const t = String(s == null ? "" : s).normalize("NFKC").replace(/NT\$|US\$|[$,\s]/gi, "").replace(/^[−–—]/, "-");
    return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
  }

  // 座標軸的刻度：涵蓋 lo～hi，間隔是 1、2、2.5、5 乘上 10 的次方
  function ticks(lo, hi, n = 4){
    if(!(hi > lo)){ hi = lo + 1; }
    const raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((x)=> x * mag).find((x)=> x >= raw - 1e-9);
    const out = [];
    for(let i = Math.floor(lo / step + 1e-9); i * step < hi + step - 1e-9; i++) out.push(Number((i * step).toPrecision(12)));
    return out;
  }

  /* ---------- 日期 ---------- */
  const pad2 = (n)=> String(n).padStart(2, "0");
  const daysIn = (m)=> new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
  const addDays = (iso, n)=> new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
  const daysBetween = (a, b)=> Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  // 每個月固定的那一天：31 號在小月就是月底
  const dayOf = (m, d)=> m + "-" + pad2(Math.min(d, daysIn(m)));
  const cents = (n)=> Math.round(n * 100) / 100;

  /* ---------- 花了多少 ---------- */
  const lastCheck = (book)=> (book.checks || [])[(book.checks || []).length - 1] || null;
  // 上次對餘額以後記的東西，讓淨額變了多少。extra 是正要一起存的幾筆（{ kind, twd }）
  function since(book, extra){
    const last = lastCheck(book);
    if(!last) return 0;
    const t = Date.parse(last.at), after = (x)=> Date.parse(x.created_at) > t, from = ym(last.day);
    const sign = { income: 1, spend: -1, open: 1 };
    return sum((book.moves || []).filter(after).concat(extra || []), (m)=> (sign[m.kind] || 0) * num(m.twd))
      + sum((book.trades || []).filter((x)=> after(x) && x.traded_on >= last.day), (x)=> num(x.total) * (x.side === "sell" ? 1 : -1))
      + sum((book.dividends || []).filter((x)=> after(x) && x.paid_on >= last.day), (x)=> num(x.total))
      - sum(book.installments || [], (i)=> (after(i) ? num(i.total) : instLeft(i, from)) - instLeft(i, book.now))
      + sum(splitNew(book).filter((s)=> s.move), (s)=> -s.share + (s.paid > 0 ? 1 : -1) * num(s.move.twd));   // 分帳和這裡都記過的：真的少的只有自己的份
  }
  // 現在的淨額，跟「上次的淨額加上後來記的東西」差多少：負的是有花費沒記到，正的是有錢進來沒記到
  function gap(book, net, extra){ const last = lastCheck(book); return last ? cents(net - num(last.net) - since(book, extra)) : null; }
  // 上次對餘額以後，分帳裡的每一筆（換成台幣）：share 我的份；paid 我先付的，還款也在這裡（還別人是正的、收到是負的）。
  // move：自己也記過同一筆（差一天以內、金額一樣），那筆錢帳戶已經扣過了；out 是還要再從帳戶扣多少
  function splitNew(book){
    const last = lastCheck(book), used = new Set();
    if(!last) return [];
    const t = Date.parse(last.at), fresh = (s)=> s.day > last.day || (s.day === last.day && !!s.at && Date.parse(s.at) > t);
    return (book.split_spent || []).filter((s)=> fresh(s) && !(book.split_off || []).includes(s.group_id)).map((s)=>{
      const r = rate(book.prices, s.currency) || 0, share = num(s.amount) * r, paid = num(s.paid) * r, same = (m, v)=> Math.abs(v) >= .5 && Math.abs(num(m.twd) - Math.abs(v)) < 1;
      const move = Math.abs(paid) < .5 ? null : (book.moves || []).find((m)=> !used.has(m) && m.kind === (paid > 0 ? "spend" : "income") && Date.parse(m.created_at) > t && Math.abs(daysBetween(m.day, s.day)) <= 1 && (same(m, paid) || (paid > 0 && same(m, share)))) || null;
      if(move) used.add(move);
      return { day: s.day, name: s.name || "", group_id: s.group_id, back: !!s.back, share, paid, move, out: cents(paid - (move ? num(move.twd) * (paid > 0 ? 1 : -1) : 0)) };
    });
  }
  // from～to（都包含）花了多少：自己記的、對餘額算出來的（平均攤在那幾天）、上次對餘額以後分帳裡自己的份。兩邊都記過的只算自己的份
  function spentIn(book, from, to){
    const fresh = splitNew(book).filter((s)=> !(s.move && s.move.plan)), twice = new Set(fresh.map((s)=> s.move).filter(Boolean));
    const moves = sum((book.moves || []).filter((m)=> m.kind === "spend" && !m.plan && !twice.has(m) && m.day >= from && m.day <= to), (m)=> num(m.twd));
    const checks = sum((book.checks || []).filter((c)=> c.as_kind === "spend"), (c)=> -num(c.gap) * share(c, from, to));
    const split = sum(fresh.filter((s)=> s.day >= from && s.day <= to), (s)=> s.share);
    return { moves, checks, split, total: moves + checks + split };
  }
  // 這次對餘額涵蓋的日子（上次的隔天～這次），有幾成落在 from～to
  function share(c, from, to){
    const a = c.from_day < c.day ? addDays(c.from_day, 1) : c.day, lo = a > from ? a : from, hi = c.day < to ? c.day : to;
    return lo > hi ? 0 : (daysBetween(lo, hi) + 1) / (daysBetween(a, c.day) + 1);
  }
  // 這個月還能花多少。月中才開始記的話，生活費照剩下的天數算；還沒付的固定支出（due）先扣起來
  function budget(book, today){
    const m = ym(today), row = monthRow(book, m), first = (book.checks || [])[0];
    const living = row ? num(row.living) : 0, start = first && first.day > m + "-01" ? first.day : m + "-01", dim = daysIn(m), mine = fixedAt(book, m).filter((f)=> f.in_living);
    const full = lead(book, row, m).spread * (dim - Number(start.slice(8)) + 1) / dim + sum(mine.filter((f)=> !f.day || dayOf(m, f.day) >= start), (f)=> num(f.amount));
    const due = sum(mine.filter((f)=> fixedDue(book, today, m, f) !== false), (f)=> num(f.amount)), spent = spentIn(book, start, today), days = dim - Number(today.slice(8)) + 1;
    // carry() 估過的：到昨天為止沒記到的也算花掉了
    if(book.est){ spent.guess = book.est.month + sum(book.est.lines.filter((x)=> x.kind === "fixed" && x.fix.in_living && x.month === m), (x)=> -x.amount); spent.total += spent.guess; }
    const left = full - spent.total - due, t = spentIn(book, today, today), used = t.moves + t.split;
    // now：今天還能花多少。這個月剩下的平均分給今天和之後每一天，再扣掉今天已經花的
    return { living, start, part: start !== m + "-01", full, spent, due, left, days, perDay: left / days, now: (left + used) / days - used };
  }

  /* ---------- 計畫 ---------- */
  const PAY = "薪水";
  const monthRow = (book, m)=> (book.months || []).find((x)=> ym(x.month) === m) || null;
  // 計畫裡的這一筆，這個月已經記過了嗎
  const done = (book, m, name, kind)=> (book.moves || []).some((x)=> x.plan && x.name === name && (!kind || x.kind === kind) && ym(x.day) === m);
  // 有日期的計畫什麼時候算進來：還沒到就是那天；過了、但之後還沒對過餘額，帳上可能還沒有，排在今天；對過了就是已經發生（null）。
  // carry() 估過的帳本，昨天以前的都已經估進去了（asof）
  function when(book, today, d){ const last = lastCheck(book), seen = book.asof || (last && last.day); return today < d ? d : seen && seen < d ? today : null; }
  const paid = (book, m, f)=> (book.moves || []).some((x)=> x.kind === "spend" && x.name === f.name && ym(x.day) === m);
  // 固定支出這個月還沒付的話在哪一天；沒有指定日子是 null，已經付了是 false
  function fixedDue(book, today, m, f){
    const now = ym(today), row = monthRow(book, m);
    if(paid(book, m, f)) return false;
    if(!f.day) return m > now || !row || row.actual == null ? null : false;
    return m > now ? dayOf(m, f.day) : when(book, today, dayOf(m, f.day)) || false;
  }
  // 大筆也一樣。只知道月初、月中、月底的（w），d 是那段時間的第一天：還沒到就算在第一天，在那段時間裡就算今天，過完了才跟有日子的一樣
  const PARTS = [null, [1, 10], [11, 20], [21, 31]];
  function itemDue(book, today, m, i){
    const now = ym(today), row = monthRow(book, m), part = PARTS[i.w];
    if(done(book, m, i.n)) return false;
    if(!i.d) return m > now || !row || row.actual == null ? null : false;
    if(m > now) return dayOf(m, i.d);
    if(!part) return when(book, today, dayOf(m, i.d)) || false;
    const a = dayOf(m, part[0]), z = dayOf(m, part[1]);
    return today < a ? a : today <= z ? today : when(book, today, z) || false;
  }
  // 沒有指定日子的算在哪一天：要付的大筆先算在月初（這個月的就算今天），剩下的錢才不會高估；其他的算在月底
  const placed = (e, today)=> e.day || (e.kind === "item" && e.amount < 0 ? (e.month === ym(today) ? today : dayOf(e.month, 1)) : dayOf(e.month, 31));
  // 不刷卡的分期也一樣
  function instDue(book, today, m, i){
    const now = ym(today), row = monthRow(book, m);
    if(done(book, m, i.name)) return false;
    if(!i.day) return m > now || !row || row.actual == null ? null : false;
    return m > now ? dayOf(m, i.day) : when(book, today, dayOf(m, i.day)) || false;
  }
  function payPending(book, today, row){
    const m = ym(today);
    if(!row || !num(row.salary) || done(book, m, PAY, "income")) return false;
    if(!book.pay_day) return row.actual == null && Number(today.slice(8)) <= 10;
    return when(book, today, dayOf(m, book.pay_day)) != null;
  }
  // 這個月剩下的日子還會進出多少
  function rest(book, today){
    const m = ym(today), row = monthRow(book, m), out = [], dim = daysIn(m), left = dim - Number(today.slice(8));
    if(!row) return { parts: out, invest: 0 };
    if(payPending(book, today, row)) out.push({ n: PAY, a: num(row.salary) });
    const spread = lead(book, row, m).spread;
    if(spread && left) out.push({ n: "剩下 " + left + " 天的生活費", a: -cents(spread * left / dim) });
    fixedAt(book, m).filter((f)=> fixedDue(book, today, m, f) !== false).forEach((f)=> out.push({ n: f.name, a: -num(f.amount) }));
    (row.items || []).filter((i)=> itemDue(book, today, m, i) !== false).forEach((i)=> out.push({ n: i.n, a: num(i.a) }));
    (book.installments || []).filter((i)=> !i.account_id && instDue(book, today, m, i) !== false).forEach((i)=>{ const x = instAt(i, m); if(x) out.push({ n: i.name, a: -x.pay }); });
    const invest = row.actual == null ? Math.max(0, num(row.invest) - bought(book.trades || [], m)) : 0;
    if(invest) out.push({ n: "投資", a: -invest });
    return { parts: out, invest };
  }
  /* ---------- 沒有對餘額的這幾天 ---------- */
  // 帳上的數字停在上次對餘額那天。從那天到今天，計畫裡該進出的、平常會花的先估進來，
  // 「現在剩」和之後每一天才不會因為沒記，就少算一次薪水，或越放越多。g 是 spendModel() 的結果（照計畫的生活費估就不用給）。
  // 回傳一本新的帳本：估出來的差放在一個看不見的現金帳戶（id 是 est），過了繳款日的卡費當作繳了。今天對過就原封不動。
  // est：from 上次對的那天、days 幾天、spend 估的平常花費、lines 當作已經發生的每一筆、cash 帳戶差多少、month 這個月到昨天為止估花了多少、at 每一天各差多少 { cash, net, stock }
  function carry(book, today, g){
    const last = lastCheck(book), fresh = splitNew(book).filter((s)=> s.day <= today);
    if(!last || last.day > today || (last.day === today && !fresh.some((s)=> Math.abs(s.out) >= .5))) return book;
    const from = last.day, due = buysDue(book, today).filter((x)=> x.day >= from && x.day < today), now = ym(today), lines = [], bills = new Map(), moves = book.moves || [], passed = (d)=> d > from && d < today, t = Date.parse(last.at);
    const add = (kind, name, d, amount, more)=>{ if(passed(d) && Math.abs(amount) >= .5) lines.push(Object.assign({ kind, name, day: d, month: ym(d), amount, guess: true }, more)); };
    for(let m = ym(from); m <= now; m = addMonth(m, 1)){
      const row = monthRow(book, m), open = !row || row.actual == null;   // open：這個月還沒記結存，沒有指定日子的才算在月底
      if(row && num(row.salary) && (book.pay_day || open) && !done(book, m, PAY, "income")) add("pay", PAY, dayOf(m, book.pay_day || 10), num(row.salary));
      ((row && row.items) || []).forEach((i)=>{ if((i.d || open) && !done(book, m, i.n)) add("item", i.n, dayOf(m, i.w ? PARTS[i.w][1] : i.d || 31), num(i.a)); });
      fixedAt(book, m).forEach((f)=>{ if((f.day || open) && !paid(book, m, f)) add("fixed", f.name, dayOf(m, f.day || 31), -num(f.amount), { fix: f }); });
      (book.installments || []).filter((i)=> !i.account_id).forEach((i)=>{ const x = instAt(i, m); if(x && (i.day || open) && !done(book, m, i.name)) add("inst", i.name, dayOf(m, i.day || 31), -x.pay); });
      const mine = due.filter((x)=> ym(x.day) === m); mine.forEach((x)=> add("invest", x.symbol + " 定期定額", x.day > from ? x.day : addDays(from, 1), -x.total, { due: x }));
      if(row && m < now && open) add("invest", "投資", dayOf(m, 31), -Math.max(0, num(row.invest) - bought(book.trades || [], m) - sum(mine, (x)=> x.total)));
      book.accounts.filter((a)=> a.kind === "card" && a.due_day).forEach((a)=>{
        const d = dayOf(m, a.due_day);
        if(!passed(d) || moves.some((x)=> x.kind === "move" && x.to_id === a.id && x.day > from && Math.abs(daysBetween(x.day, d)) <= 20)) return;
        const later = sum(moves.filter((x)=> x.from_id === a.id && x.day > d), (x)=> num(x.amount)), was = bills.get(a.id) || 0, owe = cents(cardUsed(Object.assign({}, book, { now: m }), a) - was - later);
        if(owe >= .5){ bills.set(a.id, was + owe); add("card", a.name, d, -owe, { id: a.id }); }
      });
    }
    // 平常的花費：每天照估的扣，已經記下來的（和分帳裡自己的份）抵掉。一次很大筆的不拿來抵
    const each = new Map(), rate_ = (d)=>{ const m = ym(d); if(!each.has(m)){ const r = monthRow(book, m), v = !r ? 0 : r.part != null ? num(r.living) - num(r.big) : g ? g.expect(num(r.living)) : num(r.living); each.set(m, lead(book, { living: v }, m).spread / daysIn(m)); } return each.get(m); };
    const inn = new Set((book.fixed || []).filter((f)=> f.in_living).map((f)=> f.name)), first = addDays(from, 1), yes = addDays(today, -1), big = Math.max(3000, rate_(today) * 30.44 * .4), got = [];
    const twice = new Set(fresh.map((s)=> s.move).filter(Boolean)), dayIn = (d)=> d > from ? d : first;
    moves.filter((x)=> x.kind === "spend" && !x.plan && !twice.has(x) && Date.parse(x.created_at) > t && x.day >= from && !inn.has(x.name) && num(x.twd) < big).forEach((x)=> got.push([dayIn(x.day), num(x.twd)]));
    fresh.filter((s)=> s.share < big && !(s.move && s.move.plan)).forEach((s)=> got.push([dayIn(s.day), s.share]));
    const missing = (a, z)=>{ let v = 0; for(let d = a; d <= z; d = addDays(d, 1)) v += rate_(d); return Math.max(0, v - sum(got.filter((x)=> x[0] >= a && x[0] <= z), (x)=> x[1])); };
    // 分帳裡我先付的，帳戶已經少了（別人欠我的那一塊，分帳那邊會加回來）
    const at = {};
    for(let d = first < today ? first : today; d <= today; d = addDays(d, 1)){ const on = lines.filter((x)=> x.day <= d), owed = fresh.filter((s)=> s.day <= d), cash = cents(sum(on, (x)=> x.amount) - missing(first, d) - sum(owed, (s)=> s.out)); at[d] = { cash, net: cents(cash - sum(on.filter((x)=> x.kind === "card"), (x)=> x.amount) + sum(owed, (s)=> s.paid - s.share)), stock: cents(-sum(on.filter((x)=> x.kind === "invest"), (x)=> x.amount)) }; }
    const m0 = now + "-01", est = { from, days: daysBetween(from, today), spend: cents(missing(first, today)), lines: lines.sort((a, b)=> a.day < b.day ? -1 : 1), cash: at[today].cash, month: missing(first > m0 ? first : m0, yes), at };
    const buy = lines.filter((x)=> x.kind === "invest").map((x)=> ({ symbol: "est", market: "TW", side: "buy", shares: -x.amount, price: 1, total: -x.amount, traded_on: x.day, created_at: x.day, guess: true }));   // 估成已經投資的，照成本算進股票
    return Object.assign({}, book, { asof: yes > from ? yes : from, est, trades: (book.trades || []).concat(buy), accounts: book.accounts.map((a)=> bills.has(a.id) ? Object.assign({}, a, { amount: num(a.amount) + bills.get(a.id) }) : a).concat({ id: "est", kind: "cash", name: "", currency: "TWD", amount: est.cash }) });
  }

  // 從現在的實際金額往後推：每個月底的存款（淨額）、股票、總資產。
  function project(book, today){
    const m = ym(today), t = totals(book), now = rest(book, today), r = Math.pow(1 + num(book.annual_return), 1 / 12);
    let net = t.net + sum(now.parts, (x)=> x.a), stock = t.stock + now.invest;
    const out = [{ month: m, row: monthRow(book, m), parts: now.parts, start: t.net, net, stock, total: net + stock }];
    (book.months || []).filter((x)=> ym(x.month) > m).sort((a, b)=> a.month < b.month ? -1 : 1).forEach((row)=>{
      const mm = ym(row.month), insts = instsAt(book.installments, mm), start = net, fx = lead(book, row, mm);
      net = net + flow(row) - fx.over - sum(insts, (x)=> x.pay);
      stock = stock * r + num(row.invest);
      out.push({ month: mm, row, insts, more: fx.more, start, net, stock, total: net + stock });
    });
    return out;
  }
  // m 這個月計畫裡要進出、還沒記過的。沒有指定日子的 day 是 null。過了發薪日還沒記的薪水排在今天；過了投資的日子還沒買完的，算在月底
  // 刷卡的分期：這個月的已經在卡費裡，之後的月份才另外列（bill）
  function planned(book, today, m){
    const row = monthRow(book, m), k = m > ym(today), open = k || !row || row.actual == null, out = [], add = (x)=>{ if(Math.abs(x.amount) >= .5) out.push(Object.assign({ month: m, day: null }, x)); };
    if(row){
      const d = book.pay_day ? dayOf(m, book.pay_day) : null;
      if(k ? num(row.salary) && !done(book, m, PAY, "income") : payPending(book, today, row)) add({ kind: "pay", name: PAY, day: d && d < today ? today : d, amount: num(row.salary) });
      if(open && num(row.invest)) add({ kind: "invest", name: "投資", day: book.invest_day && dayOf(m, book.invest_day) >= today ? dayOf(m, book.invest_day) : null, amount: -Math.max(0, num(row.invest) - bought(book.trades || [], m)) });
      (row.items || []).forEach((i)=>{ const at = itemDue(book, today, m, i); if(at !== false) add({ kind: "item", name: i.n, amount: num(i.a), day: at, part: i.w || null }); });
    }
    fixedAt(book, m).forEach((f)=>{ const at = fixedDue(book, today, m, f); if(at !== false) add({ kind: "fixed", name: f.name, amount: -num(f.amount), day: at, fix: f }); });
    (book.installments || []).forEach((i)=>{
      const x = instAt(i, m), card = i.account_id && book.accounts.find((a)=> a.id === i.account_id), at = i.account_id ? null : instDue(book, today, m, i);
      if(x && (i.account_id ? k : at !== false)) add({ kind: "inst", name: i.name, amount: -x.pay, bill: i.account_id || null, day: card ? (card.due_day ? dayOf(m, card.due_day) : null) : at });
    });
    return out;
  }
  // 每張卡下一次要繳的
  function cardDues(book, today){
    const now = ym(today);
    return book.accounts.filter((a)=> a.kind === "card" && a.due_day).map((a)=>{ const d = dayOf(now, a.due_day) >= today ? dayOf(now, a.due_day) : dayOf(addMonth(now, 1), a.due_day); return { kind: "card", name: a.name, id: a.id, month: ym(d), day: d, amount: -cardUsed(book, a) }; }).filter((x)=> Math.abs(x.amount) >= .5);
  }
  // 每天結束時帳戶裡有多少（卡費到繳款日才扣），從這個月 1 號到 m 那個月的月底；m 是以前的月份就只有那個月。
  // 以前讀每天的紀錄，沒有那天就跟前一天一樣；今天是現在的數字，今天還沒發生的算進明天。
  // 以後照計畫加減：生活費平均扣在每一天，沒有指定日子的算在月底
  function balances(book, today, m){
    const out = {}, now = ym(today), dues = cardDues(book, today), worth = (book.worth || []).filter((w)=> w.bank != null && w.day < today);
    const back = m < now ? m : now;
    for(let i = 1; i <= daysIn(back); i++){
      const d = back + "-" + pad2(i), w = worth.filter((x)=> x.day <= d).pop();
      if(w && d < today) out[d] = cents(num(w.bank) + (book.est && book.est.at[d] ? book.est.at[d].cash : 0));
    }
    if(m < now) return out;
    let have = out[today] = totals(book).cash;
    for(let x = now; x <= m; x = addMonth(x, 1)){
      const row = monthRow(book, x), dim = daysIn(x), live = lead(book, row, x).spread / dim, on = {};
      planned(book, today, x).concat(dues.filter((e)=> e.month === x)).forEach((e)=>{ const d = placed(e, today); on[d] = (on[d] || 0) + e.amount; });
      for(let i = x === now ? Number(today.slice(8)) : 1; i <= dim; i++){
        const d = x + "-" + pad2(i);
        have += on[d] || 0;
        if(d !== today) out[d] = cents(have -= live);
      }
    }
    return out;
  }
  // 月曆的一個月：days[日期] 是那天進出的錢（of 是記過的那一筆，沒有 of 的是計畫），loose 是計畫裡沒有指定日子的，guess 是估成已經發生、還沒記的。
  // 自己帳戶之間轉帳不算進出（amount 是 0）；繳卡費算出去
  function calendar(book, today, m){
    const days = {}, loose = [], put = (x)=> (x.day ? days[x.day] || (days[x.day] = []) : loose).push(x), isCard = (id)=> book.accounts.some((a)=> a.id === id && a.kind === "card"), here = (d)=> ym(d) === m;
    (book.moves || []).filter((x)=> here(x.day) && ["spend", "income", "move"].includes(x.kind)).forEach((x)=>{
      const fee = x.kind === "move" && isCard(x.to_id);
      put({ kind: x.kind, name: x.name || (x.kind === "income" ? "收入" : x.kind === "spend" ? "花費" : fee ? "繳卡費" : "轉帳"), day: x.day, amount: x.kind === "income" ? num(x.twd) : x.kind === "spend" || fee ? -num(x.twd) : 0, of: x });
    });
    (book.trades || []).filter((x)=> !x.guess && here(x.traded_on)).forEach((x)=> put({ kind: "trade", name: (x.side === "sell" ? "賣出 " : "買進 ") + x.symbol, day: x.traded_on, amount: num(x.total) * (x.side === "sell" ? 1 : -1), of: x }));
    (book.dividends || []).filter((x)=> here(x.paid_on)).forEach((x)=> put({ kind: "dividend", name: x.symbol + " 股息", day: x.paid_on, amount: num(x.total), of: x }));
    if(book.est) book.est.lines.filter((x)=> x.month === m).forEach(put);   // 過了、還沒記的：當作已經發生，等著確認
    if(m >= ym(today)) planned(book, today, m).concat(cardDues(book, today).filter((x)=> x.month === m)).filter((x)=> !x.day || x.day >= today).forEach(put);
    return { days, loose };
  }
  // 對餘額時要問的：這段時間計畫裡該有、但還沒記的
  function asks(book, today){
    const last = lastCheck(book), now = ym(today), out = [];
    for(let m = last ? ym(last.day) : now; m <= now; m = addMonth(m, 1)){
      const row = monthRow(book, m);
      if(!row) continue;
      const d = book.pay_day ? dayOf(m, book.pay_day) : null;
      if(num(row.salary) && !done(book, m, PAY, "income") && (d ? d <= today && (!last || d > last.day) : row.actual == null)) out.push({ kind: "income", name: PAY, month: m, day: d || today, amount: num(row.salary), on: !!d });
      // 有日期的：過了那天、上次對餘額以後的才問，而且先勾起來；另外算的固定支出也一樣
      const ask = (name, a, d)=>{ const at = d ? dayOf(m, d) : null; if(at ? at <= today && (!last || at > last.day) : row.actual == null) out.push({ kind: a < 0 ? "spend" : "income", name, month: m, day: at || (m === now ? today : dayOf(m, 31)), amount: Math.abs(a), on: !!at }); };
      (row.items || []).filter((i)=> !done(book, m, i.n)).forEach((i)=>{
        const p = PARTS[i.w]; if(!p) return ask(i.n, num(i.a), i.d);
        // 只知道大概的：那段時間開始就問，過完了才先勾
        const a = dayOf(m, p[0]), z = dayOf(m, p[1]); if(a <= today && (!last || z > last.day)) out.push({ kind: num(i.a) < 0 ? "spend" : "income", name: i.n, month: m, day: z < today ? z : today, amount: Math.abs(num(i.a)), on: z < today });
      });
      fixedAt(book, m).filter((f)=> !f.in_living && !done(book, m, f.name)).forEach((f)=> ask(f.name, -num(f.amount), f.day));
    }
    return out;
  }
  /* ---------- 先留起來、買得起嗎 ---------- */
  // 計畫裡勾了「先留起來」的大筆（項目的 s 是從哪天開始留）：從那天到付錢那天，平均每天留一點。每年的就從上一次付完開始
  function keeps(book, today){
    const last = new Map(), out = [];
    (book.months || []).slice().sort((a, b)=> a.month < b.month ? -1 : 1).forEach((r)=> (r.items || []).filter((i)=> i.s && num(i.a) < 0).forEach((i)=>{
      const m = ym(r.month), due = dayOf(m, i.d || 1), was = last.get(i.n), from = was && was > i.s ? was : i.s; last.set(i.n, due);
      if(due <= today || from >= due || itemDue(book, today, m, i) === false) return;
      const x = { name: i.n, amount: -num(i.a), due, from, days: daysBetween(from, due) };
      x.month = x.amount / (x.days / 30.44); x.saved = keptOf(x, today); out.push(x);
    }));
    return out;
  }
  const keptOf = (x, day)=> day <= x.from || day >= x.due ? 0 : x.amount * daysBetween(x.from, day) / x.days;
  const keptAt = (list, day)=> sum(list, (x)=> keptOf(x, day));
  // 買東西的條件（HOLD 是還要能撐幾個月）：
  //   一、買完以後，付得出接下來 30 天的生活費、大筆、固定支出、分期和卡費，之外還能再撐兩個月，都不靠之後的薪水。投資可以先停，不算
  //   二、這三個月照預估每天都不低於 floor；分期的話，繳完以前每天都是
  // 更久以後會不夠的（later）只提醒，不擋：計畫越遠越會變
  // 分期的話，買的那天不用付，但要留的多了那幾期。look 是 outlook() 的結果；先留起來的錢都不能動
  const HOLD = 2, AHEAD = 30, PERIODS = [1, 3, 6, 12, 24];
  function buyer(book, today, look){
    const D = look.days, n = D.length, list = keeps(book, today), floor = num(book.floor), kept = D.map((d)=> keptAt(list, d.day)), left = D.map((d, i)=> d.cash - kept[i]), on = new Map();
    look.events.forEach((e)=>{ const d = e.day <= today ? addDays(today, 1) : e.day; if(!on.has(d)) on.set(d, []); on.get(d).push(e); });
    // 從今天累計到那天花了多少：live 平常的、big 大筆、bill 固定支出分期卡費、tied 其中生活費以外又停不掉的（另外算的固定支出、分期）
    const live = [0], big = [0], bill = [0], tied = [0];
    for(let i = 1; i < n; i++){
      const ev = on.get(D[i].day) || [], out = (f)=> -sum(ev.filter((e)=> e.amount < 0 && f(e)), (e)=> e.amount), guess = D[i].big - D[i - 1].big, extra = (e)=> e.kind === "inst" || (e.kind === "fixed" && !e.fix.in_living);
      live.push(live[i - 1] + Math.max(0, D[i - 1].cash - D[i].cash + sum(ev, (e)=> e.amount) - guess)); big.push(big[i - 1] + guess + out((e)=> e.kind === "item")); bill.push(bill[i - 1] + out((e)=> ["fixed", "inst", "card"].includes(e.kind))); tied.push(tied[i - 1] + out(extra));
    }
    const next = (book.months || []).filter((r)=> ym(r.month) > ym(today) && num(r.living) > 0).sort((x, y)=> x.month < y.month ? -1 : 1)[0], usual = book.guess ? book.guess.soon : next ? num(next.living) : 0;
    const span = (c, i, from, to)=> c[Math.min(n - 1, i + to)] - c[Math.min(n - 1, i + from)];
    const need = (i)=>{ const x = { live: span(live, i, 0, AHEAD), big: span(big, i, 0, AHEAD), bill: span(bill, i, 0, AHEAD), hold: HOLD * usual + span(tied, i, AHEAD, AHEAD + 61) }; x.all = x.live + x.big + x.bill + x.hold; return x; };
    const spare = left.map((v, i)=> v - need(i).all), last = Math.max(0, n - 1 - AHEAD), low = new Array(n), NEAR = AHEAD * (1 + HOLD) + 1;   // low：那天以後最少的是哪一天
    for(let i = n - 1; i >= 0; i--) low[i] = i === n - 1 || left[i] <= left[low[i + 1]] ? i : low[i + 1];
    // 刷哪張卡：額度夠的、有繳款日的、剩最多的。room 是額度扣掉分期佔住的；沒填額度的不檢查
    const cards = book.accounts.filter((x)=> x.kind === "card").map((x)=> ({ id: x.id, name: x.name, due: x.due_day || 31, set: !!x.due_day, room: num(x.card_limit) ? num(x.card_limit) - held(book, x) : Infinity })), cardFor = (total)=> cards.filter((c)=> c.room >= total).sort((x, y)=> y.set - x.set || y.room - x.room)[0] || null;
    const way = (price, k, rate)=>{
      const r = num(rate) / 12, total = k > 1 && r > 0 ? Math.round(price * r / (1 - Math.pow(1 + r, -k)) * k) : price, card = k > 1 && cards.length ? cardFor(total) : null;
      return { n: k, total, extra: cents(total - price), pay: k > 1 ? instPay({ total, periods: k }) : price, card, full: k > 1 && cards.length > 0 && !card };
    };
    // 第 i 天買，之後哪幾天要付多少
    const dues = (w, i)=> w.n === 1 ? [{ day: D[i].day, pay: w.pay }] : Array.from({ length: w.n }, (_, k)=> ({ day: dayOf(addMonth(ym(D[i].day), k + 1), w.card ? w.card.due : Number(D[i].day.slice(8))), pay: k === w.n - 1 ? cents(w.total - w.pay * (w.n - 1)) : w.pay }));
    // 買完以後每天剩多少；f 回傳 false 就停
    const walk = (w, i, f, to = n - 1)=>{ const q = dues(w, i); let paid = 0, k = 0; for(let d = i; d <= to; d++){ while(k < q.length && q[k].day <= D[d].day) paid += q[k++].pay; if(f(d, left[d] - paid, paid) === false) return false; } return true; };
    const first = (w)=> w.n === 1 ? w.pay : w.pay * Math.min(w.n, 1 + HOLD);   // 買的當下要準備好的
    const near = left.map((_, i)=>{ let x = Infinity; for(let d = i; d <= Math.min(n - 1, i + NEAR); d++) x = Math.min(x, left[d]); return x; });
    const holds = (w, i)=> spare[i] >= first(w) - .005, soon = (w, i)=> w.n === 1 ? near[i] - w.pay >= floor - .005 : walk(w, i, (d, v)=> v >= floor - .005, Math.min(n - 1, Math.max(i + NEAR, daysBetween(D[0].day, dues(w, i).pop().day)))), fits = (w, i)=> holds(w, i) && soon(w, i), safe = (w, i)=> w.n === 1 ? left[low[i]] - w.pay >= floor - .005 : walk(w, i, (d, v)=> v >= floor - .005);
    // 買完以後最緊的一天；bad 是花得比較多的時候（範圍的下緣）
    const tight = (w, i)=>{ let t = null; walk(w, i, (d, v, paid)=>{ if(!t || v < t.left) t = { day: D[d].day, left: v, bad: D[d].cashLo - kept[d] - paid }; }); return t; };
    // 每種付法：ok 最早哪天符合條件、sure 最早哪天買了以後到計畫結束都夠（都是第幾天，沒有就是 -1）
    const ways = (price, rate)=> PERIODS.map((k)=>{
      const w = way(price, k, rate); w.ok = w.sure = -1;
      if(!w.full) for(let i = 0; i <= last; i++) if(fits(w, i)){ if(w.ok < 0) w.ok = i; if(safe(w, i)){ w.sure = i; break; } }
      return w;
    });
    // 推薦：先找最早的那天。等一個月就能更省、或期數更少的，就等；一樣省就先挑之後都夠的；要付利息的話，最多等三個月看有沒有更省的
    const best = (list_)=>{
      const can = list_.filter((w)=> w.ok >= 0); if(!can.length) return null;
      const e = Math.min(...can.map((w)=> w.ok)), all = can.map((w)=> ({ way: w, at: w.ok, safe: w.ok === w.sure })), cheap = Math.min(...all.filter((x)=> x.at <= e + 31).map((x)=> x.way.extra));
      return all.filter((x)=> x.at <= e + (cheap >= 1 ? 92 : 31)).sort((x, y)=> x.way.extra - y.way.extra || y.safe - x.safe || x.way.n - y.way.n)[0];
    };
    // 第 i 天一次付清，最多可以花多少
    // calm 是不會讓之後任何一天不夠的上限
    const room = (i)=> Math.max(0, cents(Math.min(spare[i], near[i] - floor))), calm = (i)=> Math.max(0, cents(Math.min(spare[i], left[low[i]] - floor)));
    const at = (day)=> Math.max(0, Math.min(last, daysBetween(today, day))), top = Array.from({ length: last + 1 }, (_, i)=> i).reduce((x, i)=> room(i) > room(x) ? i : x, 0);
    const check = (w, i)=>{ const x = need(i), now = w.n === 1 ? w.pay : 0, rest = w.n === 1 ? 0 : first(w), has = left[i] - now; return { have: D[i].cash, kept: kept[i], now, left: has, need: x, rest, over: cents(has - rest - x.all), next: has - rest >= x.all - x.hold - .005, hold: holds(w, i), soon: soon(w, i), later: safe(w, i), tight: tight(w, i), was: left[low[i]], usual }; };
    return { days: D, last, top, ways, best, room, calm, at, check, walk, dues, floor, usual, low: (i)=> D[low[i]].day };
  }

  /* ---------- 預測準不準 ---------- */
  // 以前每次記結存，實際跟計畫差多少：{ from、to 哪幾個月, n 隔了幾個月, plan 計畫的生活費, err 實際 − 計畫 }。開始對餘額以後改看 checks
  // 存起來的預估，有的是從前一個月的「實際」接下去，有的是從前一個月的「預估」接下去（slip）；後面這種要扣掉前一個月本來就差的，不然會算兩次
  function slip(p, k){
    const off = num(p.actual) - num(p.planned);
    if(p.planned == null || k.planned == null || Math.abs(off) < 1) return 0;
    const f = flow(k) - num(k.inst), far = (from)=> Math.min(Math.abs(num(k.planned) - from - f), Math.abs(num(k.planned) - from - f + num(k.salary) - num(p.salary)));   // 月底發薪的，預估裡放的是上個月那份薪水
    return far(num(p.planned)) < far(num(p.actual)) ? off : 0;
  }
  function misses(book, today){
    const rows = (book.months || []).filter((r)=> ym(r.month) <= ym(today)).sort((a, b)=> a.month < b.month ? -1 : 1), first = (book.checks || [])[0], out = [];
    const closed = (m)=> (book.checks || []).slice(1).some((c)=> { const d = Number(c.day.slice(8)), k = ym(c.day); return (k === m && d >= 25) || (k === addMonth(m, 1) && d <= 7); });
    let i = -1;
    rows.forEach((r, j)=>{
      if(r.actual == null) return;
      const m = ym(r.month);
      if(i >= 0 && r.planned != null && (!first || m < ym(first.day) || (m === ym(first.day) && !closed(m)))){ const part = rows.slice(i + 1, j + 1); out.push({ from: ym(part[0].month), to: m, n: part.length, plan: sum(part, (x)=> num(x.living)), err: cents(num(r.actual) - num(r.planned) - slip(rows[i], rows[i + 1])) }); }
      i = j;
    });
    return out;
  }

  /* ---------- 之後會花多少 ---------- */
  // 過去實際花的，拆成兩種。
  // segs：平常的花費，一段一段的 { from, to 月份, n 幾個月, spent 花了多少, plan 計畫寫多少, off 不能用 }。以前看結存，開始對餘額以後看每次對出來的。
  //   多出來的比生活費還多：隔壁那段剛好又少回去的，是晚一點才付，兩段併成一段；不然就是有沒記到的收入（off），不能拿來算
  // big：偶爾一次的大筆 { month, name, amount }，只看對過餘額的月份。每個月都一樣的是分期或固定支出，不算
  function spendPast(book, today){
    const now = ym(today), rows = (book.months || []).slice().sort((x, y)=> x.month < y.month ? -1 : 1), seen = new Map(), key = (i)=> i.n + "|" + num(i.a), segs = [], big = [];
    rows.forEach((r)=> (r.items || []).forEach((i)=>{ const k = key(i); seen.set(k, (seen.get(k) || []).concat(ym(r.month))); }));
    const often = (k)=>{ const l = seen.get(k) || []; return l.length > 2 && monthsBetween(l[0], l[l.length - 1]) / (l.length - 1) <= 2; }, isBig = (i)=> num(i.a) < 0 && !/^分期/.test(i.n) && !often(key(i));
    misses(book, today).forEach((x)=> segs.push({ from: x.from, to: x.to, n: x.n, plan: x.plan, spent: x.plan - x.err }));
    for(let i = 0; i < segs.length; i++){
      const s = segs[i]; if(s.spent > 0) continue;
      const j = [i + 1, i - 1].find((k)=> segs[k] && addMonth(segs[Math.min(i, k)].to, 1) === segs[Math.max(i, k)].from && segs[k].spent - segs[k].plan >= (s.plan - s.spent) / 2);
      if(j == null) continue;
      const a = segs[Math.min(i, j)], z = segs[Math.max(i, j)]; segs.splice(Math.min(i, j), 2, { from: a.from, to: z.to, n: a.n + z.n, plan: a.plan + z.plan, spent: a.spent + z.spent }); i = -1;
    }
    segs.forEach((s)=>{ s.off = s.spent <= 0; });
    const last = lastCheck(book), upto = last && ym(last.day) < now ? ym(last.day) : now, done_ = rows.filter((r)=> ym(r.month) < upto || (ym(r.month) === upto && r.actual != null)), usual = sum(done_, (r)=> num(r.living)) / (done_.length || 1) || 1e4, fixed = new Set((book.fixed || []).map((f)=> f.name));
    done_.forEach((r)=> (r.items || []).filter(isBig).forEach((i)=> big.push({ month: ym(r.month), name: i.n, amount: -num(i.a) })));
    // 記下來的花費裡，一次就花掉四成生活費的也是大筆
    const huge = (book.moves || []).filter((m)=> m.kind === "spend" && !m.plan && !fixed.has(m.name) && num(m.twd) >= Math.max(3000, usual * .4));
    huge.forEach((m)=> big.push({ month: ym(m.day), name: m.name || "花費", amount: num(m.twd) }));
    const c = book.checks || []; let a = c[0];
    c.slice(1).forEach((x)=>{
      const n = daysBetween(a.day, x.day) / 30.44;
      if(x.as_kind === "skip" && Math.abs(num(x.gap)) >= .5){ a = x; return; }
      if(n < .6) return;   // 太短的併到下一次
      const from = addDays(a.day, 1), spent = spentIn(book, from, x.day).total - sum(huge.filter((m)=> m.day >= from && m.day <= x.day), (m)=> num(m.twd)); let plan = 0;
      for(let d = from; d <= x.day; d = addDays(d, 1)){ const r = monthRow(book, ym(d)); if(r) plan += num(r.living) / daysIn(ym(d)); }
      segs.push({ from: ym(from), to: ym(x.day), n, plan, spent, off: spent <= 0 }); a = x;
    });
    return { segs, big, huge, months: done_.length, isBig };
  }
  // 平常的花費用「會慢慢變的水準」來看（卡爾曼濾波）：一開始相信計畫，每多一段紀錄就往實際靠，越近的越重要。
  // 每個月會跳多少、水準變多快都不知道，所以各種可能都算一次，跟紀錄比較像的說話比較大聲
  const JUMP = [[.1, .7], [.18, 1], [.3, 1], [.45, .7], [.7, .4]], DRIFT = [[0, 1], [.03, 1], [.07, .7], [.14, .4]];
  function learn(segs, usual){
    const all = JUMP.flatMap(([r, w1])=> DRIFT.map(([q, w2])=>{
      let m = 1, p = .35 * .35, like = Math.log(w1 * w2), last = null;
      segs.forEach((s)=>{ p += q * q * (last ? Math.max(1, monthsBetween(last, s.to)) : 0); last = s.to; const v = p + r * r / s.n, miss = s.spent / s.n / usual - m, k = p / v; like -= .5 * (Math.log(v) + miss * miss / v); m += k * miss; p *= 1 - k; });
      return { m, p, r, q, like };
    })), top = Math.max(...all.map((x)=> x.like));
    all.forEach((x)=>{ x.w = Math.exp(x.like - top); });
    const w = sum(all, (x)=> x.w), mean = (f)=> sum(all, (x)=> x.w * f(x)) / w, m = mean((x)=> x.m);
    return { level: m * usual, sd: Math.sqrt(mean((x)=> x.p + (x.m - m) ** 2)) * usual, drift: Math.sqrt(mean((x)=> x.q * x.q)) * usual, noise: Math.sqrt(mean((x)=> x.r * x.r)) * usual };
  }
  // level 平常一個月花多少（sd 有多不確定、drift 每個月會變多少、noise 每個月的起伏）；base 計畫之後寫多少；
  // expect(v)：計畫寫 v 的月份，大概會花多少。wrote 是有紀錄的那段時間計畫寫的，跟它一樣就是 level。
  //   實際比計畫少的人：調低但還沒低過實際，只是改得比較準，預測不變；再低就照寫的。實際比計畫多的人：調高就照寫的。
  //   往反方向改（實際花得比計畫少，計畫又變成兩倍），照比例變
  // big 大筆：rate 平均一個月多少、often 幾成的月份會有、sizes 以前一次多少、planned 計畫之後一年已經排的（平均一個月）；
  // proof 拿前面的紀錄猜後面：model、plan 各平均差多少。紀錄太少是 null
  function spendModel(book, today){
    const now = ym(today), next = (book.months || []).filter((r)=> ym(r.month) > now).sort((a, b)=> a.month < b.month ? -1 : 1), base = num((next.find((r)=> num(r.living) > 0) || {}).living), past = spendPast(book, today), use = past.segs.filter((s)=> !s.off), n = sum(use, (s)=> s.n);
    if(!base || (n < 3 && past.months < 6)) return null;
    const usual = sum(use, (s)=> s.plan) / n || base, known = n >= 3, l = learn(known ? use : [], known ? usual : base), tests = known ? use.slice(1).map((s, i)=> ({ n: s.n, model: Math.abs(learn(use.slice(0, i + 1), usual).level - s.spent / s.n), plan: Math.abs(s.plan - s.spent) / s.n })) : [], tn = sum(tests, (x)=> x.n);
    const span = new Set(); use.forEach((s)=>{ for(let m = s.from; m <= s.to; m = addMonth(m, 1)) span.add(m); });
    const plans = (book.months || []).filter((r)=> span.has(ym(r.month)) && num(r.living) > 0).sort((a, b)=> a.month < b.month ? 1 : -1).slice(0, 6).map((r)=> num(r.living)).sort((a, b)=> a - b), wrote = known && plans.length ? plans[Math.floor(plans.length / 2)] : l.level, L = l.level;
    const expect = (v)=> Math.abs(v - wrote) < .5 ? L : wrote >= L ? (v > wrote ? L * v / wrote : Math.min(v, L)) : v > wrote ? v : L * v / wrote;
    let big = null;
    if(past.months >= 6 && past.big.length){
      const by = new Map(), year = next.slice(0, 12), want = (r)=> -sum((r.items || []).filter(past.isBig), (i)=> num(i.a)); past.big.forEach((x)=> by.set(x.month, (by.get(x.month) || 0) + x.amount));
      const sizes = [...by.values()], planned = sum(year, want) / year.length;
      big = { list: past.big, huge: past.huge, months: past.months, hits: by.size, sizes, planned, often: by.size / past.months, rate: sum(sizes, (x)=> x) / past.months, want };
    }
    return Object.assign(l, { months: known ? n : 0, segs: past.segs, base, soon: expect(base), expect, big, proof: tests.length > 1 ? { n: tests.length, model: sum(tests, (x)=> x.model * x.n) / tn, plan: sum(tests, (x)=> x.plan * x.n) / tn } : null });
  }
  // 把計畫裡之後的生活費換成預測的：平常的看 expect（計畫寫 0 的月份還是 0），
  // 大筆是以前的平均減掉那一年已經排的，平均算在每一天（那個月的 big）。其他的都跟計畫一樣。
  // 上次對餘額以後過了幾天，那幾天份的大筆還不知道有沒有花：沒記到就當作還沒花，併到下個月
  function foresee(book, today){
    const g = spendModel(book, today), now = ym(today);
    if(!g) return book;
    const order = book.months.filter((r)=> ym(r.month) > now).sort((a, b)=> a.month < b.month ? -1 : 1), extra = new Map();
    if(g.big) for(let i = 0; i < order.length; i += 12){ const year = order.slice(i, i + 12), left = Math.max(0, g.big.rate - sum(year, g.big.want) / year.length); if(!i) extra.set(now, left); year.forEach((r)=> extra.set(ym(r.month), left)); }
    const last = lastCheck(book);
    if(g.big && last && last.day < today && order.length){
      const late = (extra.get(now) || 0) / daysIn(now) * daysBetween(last.day, today) - sum(g.big.huge.filter((x)=> Date.parse(x.created_at) > Date.parse(last.at)), (x)=> num(x.twd)), k = ym(order[0].month);
      if(late > 0) extra.set(k, (extra.get(k) || 0) + late);
    }
    return Object.assign({}, book, { guess: g, months: book.months.map((r)=>{
      const m = ym(r.month), was = num(r.living), big = was ? cents(extra.get(m) || 0) : 0;
      const usual = g.expect(was), part = usual / g.level;   // part：平常一個月的幾倍
      return m < now ? r : Object.assign({}, r, { part, big, living: cents(usual + big) });
    }) });
  }
  // 存款每個月的誤差（標準差）：照以前差多少算；紀錄不夠就用生活費的三成
  function cashSwing(book, today){
    const list = misses(book, today), n = sum(list, (x)=> x.n), mid = n ? sum(list, (x)=> x.err) / n : 0;
    if(list.length >= 3) return Math.sqrt(sum(list, (x)=> Math.pow(x.err - x.n * mid, 2) / x.n) / (list.length - 1));
    const row = monthRow(book, ym(today)); return row ? num(row.living) * .3 : 0;
  }
  // 股票一年的起伏：自己每次買賣的價格，加上一般的數字（ETF 兩成、個股四成五，當作兩年的紀錄）。自己的紀錄越久，就越看自己的。照現在的金額加權
  function stockSwing(book){
    const held = holdings(book.trades || [], book.prices).filter((h)=> h.value > 0), all = sum(held, (h)=> h.value);
    if(!all) return .2;
    return sum(held, (h)=>{
      const by = new Map(); h.trades.forEach((t)=> by.set(t.traded_on, num(t.price)));
      if(h.priced && h.priceDate) by.set(String(h.priceDate).slice(0, 10), h.price);
      const p = [...by].filter((x)=> x[1] > 0).sort((a, b)=> a[0] < b[0] ? -1 : 1), years = p.length > 2 ? daysBetween(p[0][0], p[p.length - 1][0]) / 365 : 0, base = /^00/.test(h.symbol) ? .2 : .45;
      const moved = years ? p.slice(1).reduce((a, x, i)=> a + Math.pow(Math.log(x[1] / p[i][1]), 2), 0) : 0;
      return Math.min(.8, Math.sqrt((moved + base * base * 2) / (years + 2))) * h.value;
    }) / all;
  }
  // 之前的預測實際差多少，拿來調整存款的範圍：一直都很準就收窄，常常超出就放寬。一開始當作已經有六次剛好，一兩次不會動太多
  function tune(book){
    const by = new Map();
    (book.scores || []).filter((x)=> num(x.wide) > 0).forEach((x)=> by.set(x.day, (by.get(x.day) || []).concat(Math.min(16, Math.pow((num(x.real) - num(x.said)) / num(x.wide) * 1.2816, 2)))));
    const z = [...by.values()].map((l)=> sum(l, (x)=> x) / l.length);
    return z.length ? Math.min(2.5, Math.max(.6, Math.sqrt((6 + sum(z, (x)=> x)) / (6 + z.length)))) : 1;
  }
  // 每個月底大概會落在哪裡：照上面的起伏，把之後走 400 次，取中間的八成。花費有預測的話，平常的和大筆的分開走。亂數固定，同樣的資料每次都一樣
  // path 是 project() 的結果；回傳 [{ month, lo, hi, netLo, netHi }]，跟 path 一一對應。「現在」也是估的話，多一個 now：{ lo, hi } 是現在就可能差多少
  function spread(book, today, path, runs = 400){
    const gs = book.guess, B = gs && gs.big, avg = B ? sum(B.sizes, (x)=> x) / B.sizes.length : 0, sc = gs ? 0 : cashSwing(book, today), ss = stockSwing(book) / Math.sqrt(12), g = Math.log(1 + num(book.annual_return)) / 12, n = path.length, dim = daysIn(ym(today)), part = (dim - Number(today.slice(8))) / dim, k0 = book.est ? book.est.days / 30.44 : 0, q0 = tune(book), start = new Float64Array(runs);
    let seed = 0; const rnd = ()=>{ seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const z = ()=> Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()), tot = path.map(()=> new Float64Array(runs)), net = path.map(()=> new Float64Array(runs));
    for(let r = 0; r < runs; r++){
      seed = 20261220 + r * 7919;   // 每一次都從固定的地方開始：只看一年和看全部，同一個月的數字一樣
      let off = 0, stock = path[0].stock, e = gs ? z() * gs.sd : 0;
      if(k0){ if(gs){ e = Math.max(-gs.level, e + z() * gs.drift * Math.sqrt(k0)); off = -(e * k0 + z() * gs.noise * Math.sqrt(k0)); } else off = z() * sc * Math.sqrt(k0); start[r] = off * q0; }
      for(let i = 0; i < n; i++){
        const k = i ? 1 : part, put = i ? path[i].stock - path[i - 1].stock * Math.exp(g) : 0;   // put：那個月放進去的
        if(gs){
          const row = path[i].row || {}, f = num(row.part), big = num(row.big), a = rnd(), b = rnd();
          e = Math.max(-gs.level, e + z() * gs.drift * Math.sqrt(k)); off -= f * (e * k + z() * gs.noise * Math.sqrt(k));
          if(big) off -= (a < B.often * k ? B.sizes[Math.floor(b * B.sizes.length)] * big / (B.often * avg) : 0) - big * k;
        }else off += z() * sc * Math.sqrt(k);
        stock = stock * Math.exp((i ? g : 0) + z() * ss * Math.sqrt(k)) + put;
        net[i][r] = path[i].net + off * q0; tot[i][r] = net[i][r] + stock;
      }
    }
    const at = (a, q)=> a[Math.round(q * (runs - 1))];
    const out = path.map((p, i)=>{ const a = tot[i].sort(), b = net[i].sort(); return { month: p.month, lo: at(a, .1), hi: at(a, .9), netLo: at(b, .1), netHi: at(b, .9) }; });
    if(k0){ start.sort(); out.now = { lo: at(start, .1), hi: at(start, .9) }; }
    return out;
  }
  // 從今天到計畫結束，每一天有多少。cash：帳戶裡的錢，跟 balances 一樣；total：總資產（卡費和沒結清的都算，加上股票）。
  // 後面的 Lo、Hi 是十次有八次的範圍。events 是這段時間要進出的每一筆，沒有指定日子的算在月底
  function outlook(book, today){
    const path = project(book, today), band = spread(book, today, path), all = balances(book, today, path[path.length - 1].month), dues = cardDues(book, today), t = totals(book), events = [], days = [];
    const w0 = band.now ? [band.now.lo, band.now.hi] : [0, 0];
    let paid = 0, big = 0, was = { stock: t.stock, c: w0, t: w0 };
    path.forEach((p, i)=>{
      const m = p.month, dim = daysIn(m), from = i ? 0 : Number(today.slice(8)), mine = planned(book, today, m).concat(dues.filter((e)=> e.month === m)).map((e)=> Object.assign({}, e, { day: placed(e, today) }));
      const put = -sum(mine.filter((e)=> e.kind === "invest"), (e)=> e.amount), grow = p.stock - was.stock - put, b = band[i], c = [b.netLo - p.net, b.netHi - p.net], tt = [b.lo - p.total, b.hi - p.total];
      const each = num((p.row || {}).big) / dim; let bought_ = 0; events.push(...mine);
      for(let k = i ? 1 : from; k <= dim; k++){
        const d = m + "-" + pad2(k), f = dim > from ? (k - from) / (dim - from) : 0, mix = (a, z)=> a + (z - a) * f;
        // 今天還沒發生的算進明天
        mine.forEach((e)=>{ if(d > today && (e.day === d || (e.day === today && d === addDays(today, 1)))){ if(e.kind === "card") paid -= e.amount; if(e.kind === "invest") bought_ -= e.amount; } });
        const cash = all[d], total = cash + t.net - t.cash + paid + was.stock + grow * f + bought_;
        if(d > today) big += each;
        days.push({ day: d, big, cash, total: cents(total), cashLo: cash + mix(was.c[0], c[0]), cashHi: cash + mix(was.c[1], c[1]), totalLo: total + mix(was.t[0], tt[0]), totalHi: total + mix(was.t[1], tt[1]) });
      }
      was = { stock: p.stock, c, t: tt };
    });
    return { days, events };
  }
  // 從今天到 day，多了什麼、少了什麼；加起來剛好是兩天的差。key 是 "cash" 或 "total"（總資產不看繳卡費和買股票，錢只是換地方）
  function between(look, day, key){
    const a = look.days[0], z = look.days.find((x)=> x.day === day), WORD = { pay: "薪水", fixed: "每月固定", inst: "分期", card: "現在的卡費", invest: "投資" }, by = new Map();
    if(!z || z === a) return [];
    const ev = look.events.filter((e)=> e.day <= day), live = cents(z.cash - a.cash - sum(ev, (e)=> e.amount) + z.big);
    ev.filter((e)=> key === "cash" || (e.kind !== "card" && e.kind !== "invest")).forEach((e)=>{ const name = WORD[e.kind] || e.name, k = e.kind + name, o = by.get(k) || { kind: e.kind, name, n: 0, amount: 0 }; o.n++; o.amount = cents(o.amount + e.amount); by.set(k, o); });
    if(Math.abs(live) >= .5) by.set("live", { kind: "living", name: "生活費", n: 1, amount: live });
    if(z.big >= .5) by.set("big", { kind: "big", name: "大筆花費", n: 1, amount: -cents(z.big) });
    const rest = key === "total" ? cents(z.total - a.total - sum([...by.values()], (x)=> x.amount)) : 0;
    if(Math.abs(rest) >= .5) by.set("grow", { kind: "grow", name: "股票漲跌", n: 1, amount: rest });
    const ORDER = ["pay", "living", "big", "fixed", "inst", "card", "invest", "grow"], items = [...by.values()].filter((x)=> x.kind === "item").sort((x, y)=> Math.abs(y.amount) - Math.abs(x.amount)), more = items.length > 5 ? items.splice(4) : [];
    if(more.length) items.push({ kind: "item", name: "其他大筆", n: sum(more, (x)=> x.n), amount: cents(sum(more, (x)=> x.amount)) });
    return ORDER.flatMap((k)=> [...by.values()].filter((x)=> x.kind === k)).concat(items);
  }
  /* ---------- 預測為什麼變了 ---------- */
  // 今天的預測是怎麼來的：c 帳戶有多少、e 之後要進出的 [種類, 名稱, 日期, 金額]、s 每個月底累計花多少。存起來，之後才說得出哪裡變了
  function recipe(look, days = 400){
    const D = look.days.slice(0, days + 1), end = D[D.length - 1].day, ev = look.events.filter((e)=> e.day <= end), s = [];
    D.forEach((x, i)=>{ if(i && (i === D.length - 1 || ym(D[i + 1].day) !== ym(x.day))) s.push([x.day, Math.round(D[0].cash + sum(ev.filter((e)=> e.day <= x.day), (e)=> e.amount) - x.cash)]); });
    return { c: Math.round(D[0].cash), e: ev.map((e)=> [e.kind, e.name, e.day, Math.round(e.amount)]), s };
  }
  // day 那天的存款，跟 book.was 那天估的差在哪裡。回傳 { from 哪天估的, was, now, lines: [{ kind, name, day, amount }] }，lines 加起來剛好是 now − was；比不出來是 null。
  // kind：moved 改到後面（part 月初月中月底、near 還是同一個月）、early 改早、gone 拿掉、new 新加的、change 金額變了、income 計畫外的收入、spent 這幾天花的跟估的差多少、rate 之後的花費估得不一樣
  function moved(look, day, today){
    const book = look.book, w = book.was, p = w && w.parts, z = look.days.find((x)=> x.day === day);
    if(!z || !p || !Array.isArray(p.s) || !p.s.length || w.day >= today || day <= today || day > p.s[p.s.length - 1][0]) return null;
    const t = Date.parse(w.at), last = lastCheck(book), after = (x)=> Date.parse(x.created_at) > t, label = (k, n)=> k === "pay" ? PAY : k === "invest" ? "投資" : n, old = p.e.map(([kind, name, d, amount])=> ({ kind, name: label(kind, name), day: d, amount })), next = look.events.map((e)=> ({ kind: e.kind, name: label(e.kind, e.name), day: e.day, amount: e.amount, part: e.part }));
    const spentBy = (d)=>{ let a = [w.day, 0]; for(const b of p.s){ if(d <= b[0]) return a[1] + (b[1] - a[1]) * daysBetween(a[0], d) / Math.max(1, daysBetween(a[0], b[0])); a = b; } return a[1]; };
    const named = (l)=> l.filter((x)=> x.kind !== "card"), oldIn = named(old).filter((x)=> x.day <= day), nextIn = named(next).filter((x)=> x.day <= day), names = new Set(named(old).concat(named(next)).map((x)=> x.name));
    // 那天以後真的記下來的，和估成已經發生的
    const seen = (book.moves || []).filter((m)=> after(m) && (m.kind === "spend" || m.kind === "income") && (m.plan || names.has(m.name))).map((m)=> ({ name: m.name, day: m.day, amount: num(m.twd) * (m.kind === "spend" ? -1 : 1) }))
      .concat((book.trades || []).filter((x)=> !x.guess && after(x)).map((x)=> ({ name: "投資", day: x.traded_on, amount: num(x.total) * (x.side === "sell" ? 1 : -1) })), book.est ? named(book.est.lines).filter((x)=> x.day >= w.day).map((x)=> ({ name: label(x.kind, x.name), day: x.day, amount: x.amount })) : []);
    // 對過餘額、但沒有另外記的：當作照原本的發生了
    oldIn.filter((e)=> e.day < today && last && e.day <= last.day && Date.parse(last.at) > t).forEach((e)=>{
      const has = (l)=> l.some((x)=> x.name === e.name && ym(x.day) === ym(e.day)), shifted = named(next).some((x)=> x.name === e.name && !old.some((o)=> o.name === x.name && ym(o.day) === ym(x.day)));
      if(!has(seen) && !has(named(next)) && !shifted) seen.push({ name: e.name, day: e.day, amount: e.amount });
    });
    const was = p.c + sum(old.filter((x)=> x.day <= day), (x)=> x.amount) - spentBy(day), lines = [], total = (l, n)=> sum(l.filter((x)=> x.name === n), (x)=> x.amount);
    names.forEach((n)=>{
      const a = total(oldIn, n), b = total(nextIn, n) + total(seen, n), diff = cents(b - a); if(Math.abs(diff) < 1) return;
      const later = named(next).find((x)=> x.name === n && x.day > day), before = named(old).find((x)=> x.name === n && x.day > day), first = nextIn.find((x)=> x.name === n);
      lines.push(Object.assign({ name: n, amount: diff }, Math.abs(b) < 1 ? later && !(before && ym(before.day) === ym(later.day)) ? { kind: "moved", day: later.day, part: later.part || null, near: oldIn.some((x)=> x.name === n && ym(x.day) === ym(later.day)) } : { kind: "gone" } : Math.abs(a) < 1 ? before && first ? { kind: "early", day: first.day } : { kind: "new", day: first ? first.day : null } : { kind: "change", more: Math.abs(b) > Math.abs(a) }));
    });
    const extra = sum((book.moves || []).filter((m)=> after(m) && m.kind === "income" && !m.plan && !names.has(m.name)), (m)=> num(m.twd)); if(extra >= 1) lines.push({ kind: "income", amount: extra });
    const rate_ = cents(spentBy(day) - spentBy(today) - (look.days[0].cash + sum(look.events.filter((e)=> e.day <= day), (e)=> e.amount) - z.cash)); if(Math.abs(rate_) >= 1) lines.push({ kind: "rate", amount: rate_ });
    const rest = cents(z.cash - was - sum(lines, (x)=> x.amount)); if(Math.abs(rest) >= 1) lines.push({ kind: "spent", amount: rest });
    return { from: w.day, was, now: z.cash, lines: lines.sort((a, b)=> Math.abs(b.amount) - Math.abs(a.amount)) };
  }

  /* ---------- 定期定額 ---------- */
  // 券商遇到假日會順延到下一個上班日
  const workday = (d)=>{ const k = new Date(d + "T12:00:00Z").getUTCDay(); return k === 6 ? addDays(d, 2) : k === 0 ? addDays(d, 1) : d; };
  // 從以前的買進找出每個月固定買的日子：最近五次裡有四次都在那天（或順延幾天）買。回傳 [{ symbol, dom 幾號, budget 一次大概買多少, last 最近一次 }]
  function regulars(book, today){
    const out = [], by = new Map();
    (book.trades || []).filter((t)=> t.side === "buy" && t.market === "TW" && !t.guess).forEach((t)=> by.set(t.symbol, (by.get(t.symbol) || []).concat(t)));
    by.forEach((list, symbol)=>{
      const used = new Set(), first = list.reduce((a, t)=> t.traded_on < a ? t.traded_on : a, today);
      for(;;){
        let best = null;
        for(let dom = 1; dom <= 28; dom++){
          const past = []; for(let k = 0; past.length < 5 && k < 7; k++){ const d = dayOf(addMonth(ym(today), -k), dom); if(d < first && addDays(d, 4) < first) break; if(addDays(d, 4) <= today) past.push(d); }
          const hits = past.map((d)=> list.filter((t)=> !used.has(t) && t.traded_on >= d && t.traded_on <= addDays(d, 4)).sort((a, b)=> (b.traded_on === workday(d)) - (a.traded_on === workday(d)))[0] || null), n = hits.filter(Boolean).length, score = hits.reduce((s, t, i)=> s + (!t ? 0 : t.traded_on === workday(past[i]) ? 1 : .6), 0);
          if(past.length < 3 || n < Math.max(3, past.length - 1) || (!hits[0] && !hits[1]) || score < past.length * .72) continue;
          if(!best || score / past.length > best.score + 1e-9) best = { dom, score: score / past.length, hits: hits.filter(Boolean) };
        }
        if(!best) break;
        best.hits.forEach((t)=> used.add(t));
        // 設定的金額：每次都買到不超過它的整數股，所以在「那次的總額」和「再多一股」之間；取這個範圍裡最整的數字
        let lo = 0, hi = Infinity; for(const t of best.hits){ const a = Math.max(lo, num(t.total) - 1), b = Math.min(hi, num(t.total) + num(t.price)); if(a >= b) break; lo = a; hi = b; }
        const step = [10000, 5000, 1000, 500, 100, 10].find((s)=> Math.ceil(lo / s) * s < hi);
        out.push({ symbol, dom: best.dom, budget: step ? Math.ceil(lo / step) * step : lo, last: best.hits.reduce((a, t)=> t.traded_on > a ? t.traded_on : a, "") });
      }
    });
    return out.sort((a, b)=> a.dom - b.dom);
  }
  // 已經過了、還沒記的定期定額。股數照那天的收盤價算，沒有那天的就用最近的（rough）
  function buysDue(book, today){
    const out = [];
    regulars(book, today).forEach((r)=>{
      for(let m = addMonth(ym(today), -1); m <= ym(today); m = addMonth(m, 1)){
        const d = dayOf(m, r.dom), day = workday(d), key = r.symbol + " " + d, now = (book.prices || {})[r.symbol], close = (book.closes || []).find((c)=> c.symbol === r.symbol && c.day === day);
        if(d <= r.last || day > today || day < addDays(today, -20) || (day === today && !close) || (book.skips || []).includes(key)) continue;
        if((book.trades || []).some((t)=> !t.guess && t.symbol === r.symbol && t.side === "buy" && t.traded_on >= d && t.traded_on <= addDays(d, 4))) continue;
        const price = close ? num(close.price) : now ? num(now.price) : 0; if(!price) continue;
        const shares = Math.max(1, Math.floor(r.budget / price)); out.push({ key, symbol: r.symbol, day, shares, price, total: tradeTotal("TW", "buy", shares, price), rough: !close });
      }
    });
    return out.sort((a, b)=> a.day < b.day ? -1 : 1);
  }

  // 換成現在的物價：每年漲 2%
  const deflate = (v, months)=> v / Math.pow(1.02, Math.max(0, months) / 12);

  // 這次對餘額要不要順便記成哪個月的結存：月底記這個月，月初而且上個月還沒記就記上個月
  function closing(book, today){
    const m = ym(today), d = Number(today.slice(8)), prev = addMonth(m, -1), p = monthRow(book, prev);
    if(d >= 25) return monthRow(book, m) ? m : null;
    return d <= 7 && p && p.actual == null ? prev : null;
  }

  // 開始對餘額以前，哪幾個月沒有月底的紀錄。day 是要查哪一天：月底才發薪的，看發薪前一天（那時候的預估還沒算進那份薪水）
  function blanks(book, today){
    const first = (book.checks || [])[0], end = first && ym(first.day) < ym(today) ? ym(first.day) : ym(today);
    return (book.months || []).filter((r)=> r.actual == null && ym(r.month) < end).map((r)=>{ const m = ym(r.month), pay = book.pay_day >= 25 ? dayOf(m, book.pay_day) : null; return { month: m, day: pay ? addDays(pay, -1) : dayOf(m, 31), pay: !!pay }; }).sort((a, b)=> a.month < b.month ? -1 : 1);
  }
  // 補上去：values 是 { 月份: 結存 }，回傳要存的列。還沒有固定預估的月份，照補完以後的順序算一個
  function fill(book, values){
    const months = book.months.map((r)=> values[ym(r.month)] == null ? r : Object.assign({}, r, { actual: values[ym(r.month)] }));
    return forecast(months, book.installments, book.fixed).filter((x)=> values[x.month] != null).map((x)=> monthOut(x.row, x.row.planned == null ? { planned: cents(x.est), inst: x.inst || null } : {}));
  }
  // 之後的大筆裡，還沒寫哪一天的
  const undated = (months, from)=> changes(months, from).flatMap((x)=> x.lines).filter((l)=> l.type === "event" && !l.day);
  // list：[{ line: undated() 的一條, day 或 part }]，一次改完；同一個月有兩筆也只存一列
  function setDays(months, list){
    const out = new Map(); let now = months;
    list.forEach(({ line, day, part })=>{ const old = { name: line.name, amount: line.amount, months: line.months, day: null, save: line.save }; setEvent(now, old, Object.assign({}, old, { day, part })).forEach((r)=> out.set(r.month, r)); now = months.map((r)=> out.get(r.month) || r); });
    return [...out.values()];
  }

  const KEYS = ["salary", "living", "invest"];
  // 每個月一列 → 只留下「哪個月起變了什麼」。每年同一個月、同名、同金額的合成一條
  function changes(months, from){
    const rows = months.filter((x)=> ym(x.month) >= from).sort((a, b)=> a.month < b.month ? -1 : 1), out = rows.map((r)=> ({ month: ym(r.month), lines: [] }));
    KEYS.forEach((k)=>{
      let at = -1;
      rows.forEach((r, i)=>{
        if(i && num(r[k]) === num(rows[i - 1][k])) return;
        if(at >= 0) out[at].lines.find((l)=> l.key === k).until = ym(rows[i - 1].month);
        out[i].lines.push({ type: "set", key: k, month: ym(r.month), from: i ? num(rows[i - 1][k]) : null, to: num(r[k]), until: null }); at = i;
      });
    });
    const used = new Set();
    rows.forEach((r, i)=> (r.items || []).forEach((e, j)=>{
      if(used.has(i + ":" + j)) return;
      const hit = [ym(r.month)];
      for(let k = i + 12; k < rows.length; k += 12){
        const n = (rows[k].items || []).findIndex((x, q)=> !used.has(k + ":" + q) && x.n === e.n && num(x.a) === num(e.a) && (x.d || null) === (e.d || null) && (x.w || null) === (e.w || null));
        if(n < 0 || ym(rows[k].month) !== addMonth(ym(r.month), k - i)) break;
        used.add(k + ":" + n); hit.push(ym(rows[k].month));
      }
      out[i].lines.push({ type: "event", name: e.n, amount: num(e.a), day: e.d || null, part: e.w || null, save: e.s || null, month: ym(r.month), months: hit });
    }));
    return out.filter((x)=> x.lines.length);
  }
  // 存回資料庫的一整列；已經固定下來的預估只加減改掉的那一點
  function monthOut(r, next){
    const x = Object.assign({ month: r.month, salary: num(r.salary), living: num(r.living), invest: num(r.invest), items: r.items || [], planned: r.planned == null ? null : num(r.planned), actual: r.actual == null ? null : num(r.actual), inst: r.inst == null ? null : num(r.inst) }, next);
    if(x.planned != null) x.planned = cents(x.planned + flow(x) - flow(r));
    return x;
  }
  // 從 from 起改成 value。all 是之後全部；不然就到下一次變化以前。回傳要存的列
  function setFrom(months, key, from, value, all){
    const rows = months.filter((x)=> ym(x.month) >= from).sort((a, b)=> a.month < b.month ? -1 : 1), was = rows.length ? num(rows[0][key]) : 0;
    let n = rows.length;
    if(!all){ n = rows.findIndex((r)=> num(r[key]) !== was); if(n < 0) n = rows.length; }
    return rows.slice(0, n).filter((r)=> num(r[key]) !== value).map((r)=> monthOut(r, { [key]: value }));
  }
  // 一次或每年的大筆：old、next 都是 { name, amount, months, day 哪一天, part 月初 1 月中 2 月底 3, save 從哪天開始留 }，可以是 null（新增、刪除）
  function setEvent(months, old, next){
    const out = new Map(), row = (m)=>{ if(!out.has(m)){ const r = months.find((x)=> ym(x.month) === m); if(!r) return null; out.set(m, { r, items: (r.items || []).slice() }); } return out.get(m); };
    if(old) old.months.forEach((m)=>{ const x = row(m); if(!x) return; const i = x.items.findIndex((e)=> e.n === old.name && num(e.a) === num(old.amount) && (old.day === undefined || (e.d || null) === (old.day || null))); if(i >= 0) x.items.splice(i, 1); });
    if(next) next.months.forEach((m)=>{ const x = row(m); if(x) x.items.push(Object.assign({ n: next.name, a: next.amount }, next.part ? { d: PARTS[next.part][0], w: next.part } : next.day ? { d: next.day } : null, next.save ? { s: next.save } : null)); });
    return [...out.values()].map((x)=> monthOut(x.r, { items: x.items }));
  }
  const yearly = (months, from)=> months.map((x)=> ym(x.month)).filter((m)=> m >= from && m.slice(5) === from.slice(5)).sort();
  // 計畫再往後接 n 個月，照最後一個月
  function extend(months, n){
    const last = months.reduce((a, b)=> a.month > b.month ? a : b);
    return Array.from({ length: n }, (_, i)=> ({ month: addMonth(ym(last.month), i + 1) + "-01", salary: num(last.salary), living: num(last.living), invest: num(last.invest), items: [], planned: null, actual: null, inst: null }));
  }

  /* ---------- 打字記帳 ---------- */
  // 12000-350*2 這種算式也可以
  function evalAmount(s){
    const plain = parseAmount(s);
    if(plain != null) return plain;
    const t = String(s == null ? "" : s).normalize("NFKC").replace(/NT\$|US\$|[$,\s]/gi, "").replace(/[−–—]/g, "-").replace(/[×xX]/g, "*").replace(/÷/g, "/").replace(/[+\-*/]+$/, "");
    if(!/^-?(\d+\.?\d*|\.\d+)([+\-*/](\d+\.?\d*|\.\d+))*$/.test(t)) return null;
    let total = 0, part = null, op = "+";
    for(const [, o, n] of ("+" + t).replace(/^\+-/, "-").matchAll(/([+\-*/])(\d+\.?\d*|\.\d+)/g)){
      const v = Number(n); op = o;
      if(op === "*") part *= v; else if(op === "/") part /= v; else{ total += part || 0; part = op === "-" ? -v : v; }
    }
    total += part || 0;
    return Number.isFinite(total) ? cents(total) : null;
  }
  const CN = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }, UNIT = { 十: 10, 百: 100, 千: 1000 };
  // 一百二 → 120、三千五 → 3500、兩萬五 → 25000、十二 → 12
  function cnNum(s){
    let total = 0, sec = 0, d = 0, last = 1, zero = false;
    for(const c of s){
      if(c in CN){ d = CN[c]; if(!d) zero = true; }
      else if(UNIT[c]){ sec += (d || 1) * UNIT[c]; last = UNIT[c]; d = 0; zero = false; }
      else if(c === "萬"){ total += (sec + d || 1) * 1e4; sec = 0; d = 0; last = 1e4; zero = false; }
      else return null;
    }
    return total + sec + (d ? d * (last >= 100 && !zero ? last / 10 : 1) : 0);
  }
  // 帳戶會被怎麼叫：全名、去掉銀行／帳戶／卡之後的名字、前兩個字
  const callOf = (a)=>{ const short = a.name.replace(/(銀行|信用卡|帳戶|活存|戶頭|卡)+$/, ""); return [a.name, short, short.length > 2 ? short.slice(0, 2) : ""].filter((x)=> x.length >= 2); };
  // 「銀行 35200 現金 800」：整句只有帳戶和數字，就是在說現在各有多少。只講一個帳戶時，帳戶要在前面（「現金 800」），不然是花費（「120 現金」）
  function balanceWords(s, ctx){
    const names = ctx.accounts.flatMap((a)=> callOf(a).map((text)=> ({ a, text }))).concat(ctx.bank ? [{ a: ctx.accounts.find((a)=> a.id === ctx.bank), text: "銀行" }] : []), list = new Map();
    let left = s.replace(/更新|餘額|對帳/g, " "), told = /餘額|剩|還有|現在有/.test(s), pairs = 0;
    for(;;){
      let hit = null;
      names.forEach((n)=>{ const at = left.indexOf(n.text); if(at < 0 || (hit && (at > hit.at || (at === hit.at && n.text.length < hit.text.length)))) return; const card = /^\s*(信用)?卡/.test(left.slice(at + n.text.length)) || /卡$/.test(n.text); if(hit && at === hit.at && n.text.length === hit.text.length && (n.a.kind === "card") !== card) return; hit = Object.assign({ at }, n); });
      if(!hit) break;
      if(left.slice(0, hit.at).trim() && !/^[\s和跟及還有現在]+$/.test(left.slice(0, hit.at))) return null;
      const m = /^\s*(信用卡|卡|銀行|帳戶)?\s*(現在|還|只|剩下|剩|有|是|變成|=|:)*\s*(\d+(?:\.\d+)?)\s*(萬|千|[kK](?![A-Za-z]))?\s*(元|塊|圓)?(?!\d|\s*[號日月股張期\/])/.exec(left.slice(hit.at + hit.text.length));
      if(!m) return null;
      list.set(hit.a.id, cents(Number(m[3]) * (m[4] === "萬" ? 1e4 : m[4] ? 1e3 : 1))); pairs++;
      left = left.slice(hit.at + hit.text.length + m[0].length);
    }
    return pairs && !left.trim() && (told || pairs > 1 || /\D/.test(s.trim()[0])) ? [...list].map(([id, amount])=> ({ id, amount })) : null;
  }
  // 一句話 → 要記的東西。ctx：{ accounts, symbols, today, spendFrom, bank, payTo, flat }，flat 是使用者說了「不是更新餘額」
  function parseWords(text, ctx){
    let s = " " + String(text || "").normalize("NFKC").replace(/[，,](?=\d{3}(\D|$))/g, "").replace(/[，。、]/g, " ").replace(/\d+(?:\.\d+)?(?:\s*[+*×xX]\s*\d+(?:\.\d+)?)+/g, (x)=> evalAmount(x)) + " ";
    const raw = s, cut = (m)=>{ s = s.replace(m, " "); }, out = { kind: null, amount: null, day: ctx.today, name: "" };
    if(!s.trim()) return out;
    const said = ctx.flat ? null : balanceWords(s, ctx);
    if(said) return Object.assign(out, { kind: "balance", list: said });
    const cash = ctx.accounts.filter((a)=> a.kind === "cash"), cards = ctx.accounts.filter((a)=> a.kind === "card"), coin = cash.find((a)=> /現金|錢包$/.test(a.name) && a.currency === "TWD");
    // 每月固定
    let m = /每個?月/.exec(s);
    if(m){
      cut(m[0]); const d = /(?:^|\D)(\d{1,2})\s*[號日]/.exec(s); if(d) cut(d[0].replace(/^\D/, ""));
      const n = /(?<![\d.])(\d+(?:\.\d+)?)\s*(萬|千)?\s*(元|塊)?(?![\d.])/.exec(s); if(n) cut(n[0]);
      return Object.assign(out, { kind: "fixed", amount: n ? cents(Number(n[1]) * (n[2] === "萬" ? 1e4 : n[2] ? 1e3 : 1)) : null, dom: d && Number(d[1]) >= 1 && Number(d[1]) <= 31 ? Number(d[1]) : null, name: tidy(s) });
    }
    // 日期
    m = /(大前天|前天|昨天|昨晚|今天|今晚|今早|剛剛)/.exec(s);
    if(m){ out.day = addDays(ctx.today, { 大前天: -3, 前天: -2, 昨天: -1, 昨晚: -1 }[m[1]] || 0); cut(m[0]); }
    else if((m = /(?:^|\D)((\d{1,2})\/(\d{1,2})|(\d{1,2})月(\d{1,2})[日號]?|(\d{1,2})[號日])(?!\d)/.exec(s))){
      const mo = Number(m[2] || m[4] || ctx.today.slice(5, 7)), d = Number(m[3] || m[5] || m[6]);
      if(mo >= 1 && mo <= 12 && d >= 1 && d <= 31){
        let y = Number(ctx.today.slice(0, 4)), day = dayOf(y + "-" + pad2(mo), d);
        if(day > ctx.today) day = m[6] ? dayOf(addMonth(ctx.today.slice(0, 7), -1), d) : dayOf((y - 1) + "-" + pad2(mo), d);
        out.day = day; cut(m[1]);
      }
    }
    // 股票
    const sym = (ctx.symbols || []).slice().sort((a, b)=> b.length - a.length).find((x)=> new RegExp("(^|[^A-Za-z0-9])" + x.replace(/\./g, "\\.") + "(?![A-Za-z0-9])", "i").test(s))
      || (/股|買進|賣出|股息|配息|股利/.test(s) && ((m = /(?:^|[^A-Za-z0-9.])(\d{4,6}[A-Za-z]?|[A-Za-z]{1,5})(?=[^A-Za-z0-9.股張元塊])/.exec(s)) ? m[1].toUpperCase() : null)) || null;
    const nums = ()=> [...s.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)\s*(萬|千|[kK](?![A-Za-z]))?\s*(元|塊|圓)?/g)].map((x)=> ({ text: x[0].trim(), v: cents(Number(x[1]) * (x[2] === "萬" ? 1e4 : x[2] ? 1e3 : 1)), unit: !!(x[2] || x[3]) }));
    if(sym && /股息|配息|股利/.test(s)){ cut(new RegExp(sym.replace(/\./g, "\\."), "i")); const n = nums().pop(); return Object.assign(out, { kind: "dividend", symbol: sym, amount: n ? n.v : null }); }
    if(sym && /買|賣|加碼|股/.test(s)){
      cut(new RegExp(sym.replace(/\./g, "\\."), "i"));
      const q = /(\d+(?:\.\d+)?)\s*(股|張)/.exec(s); if(q) cut(q[0]);
      const all = /(?:共|總共|總金額)\s*(\d+(?:\.\d+)?)/.exec(s); if(all) cut(all[0]);
      const n = nums();
      return Object.assign(out, { kind: "trade", symbol: sym, side: /賣/.test(s) ? "sell" : "buy", shares: q ? Number(q[1]) * (q[2] === "張" ? 1000 : 1) : null, price: n.length ? n[n.length - 1].v : null, total: all ? Number(all[1]) : null });
    }
    // 分期
    const per = /分?\s*(\d{1,3})\s*期/.exec(s);
    if(per) cut(per[0]);
    // 金額：有寫元、塊、萬的優先，不然就用最後一個數字；都沒有再看中文數字
    const list = nums(), pick = list.filter((x)=> x.unit).pop() || list[list.length - 1];
    if(pick && pick.v > 0){ out.amount = pick.v; const i = s.lastIndexOf(pick.text); s = s.slice(0, i) + " " + s.slice(i + pick.text.length); }
    else if((m = /[零〇一二兩三四五六七八九十百千萬]{2,}(元|塊)?/.exec(s)) && /[十百千萬]/.test(m[0])){ const v = cnNum(m[0].replace(/[元塊]/, "")); if(v){ out.amount = v; cut(m[0]); } }
    if(per){ cut(/分期(付款)?/); return Object.assign(out, { kind: "inst", periods: Number(per[1]), name: tidy(s) }); }
    // 帳戶：後面接「卡」就優先找信用卡
    const hits = [];
    ctx.accounts.forEach((a)=>{
      const hit = callOf(a).map((x)=> ({ a, text: x, at: s.indexOf(x) })).filter((x)=> x.at >= 0).sort((x, y)=> y.text.length - x.text.length)[0];
      if(hit) hits.push(Object.assign(hit, { card: /^\s*(信用)?卡/.test(s.slice(hit.at + hit.text.length)) || /卡$/.test(hit.text) }));
    });
    const best = [];
    hits.sort((x, y)=> x.at - y.at || y.text.length - x.text.length || (x.card ? (x.a.kind === "card" ? -1 : 1) : x.a.kind === "cash" ? -1 : 1)).forEach((x)=>{ if(!best.some((b)=> x.at < b.at + b.text.length)) best.push(x); });
    best.forEach((x)=> cut(new RegExp(x.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*(信用卡|銀行|帳戶|卡費|卡)?")));
    const got = best.map((x)=> x.a), gc = got.filter((a)=> a.kind === "cash"), gk = got.filter((a)=> a.kind === "card"), id = (a)=> a ? a.id : null;
    const bank = ctx.bank || id(cash.find((a)=> a !== coin));
    // 動詞
    if(/繳.*卡|卡費|繳款/.test(raw)){ cut(/繳(了)?|卡費|繳款|信用卡/g); const c = gk[0] || cards[0]; return Object.assign(out, { kind: "move", from_id: id(gc[0]) || bank, to_id: id(c), name: "繳卡費", card: true }); }
    if(/欠我|借給|借出|跟我借| 借(?!了|錢|到)/.test(raw)){ cut(/欠我|借給|借出|跟我借| 借/g); return Object.assign(out, { kind: "item", as: "lent", name: tidy(s) }); }
    if(/(跟|向|和).+借|我?欠|借錢/.test(raw)){ cut(/我?欠|借錢|借了?/g); cut(/ (跟|向|和)/); return Object.assign(out, { kind: "item", as: "owe", name: tidy(s) }); }
    if(/儲值|加值/.test(raw) && got.length){ const to = gc[gc.length - 1]; cut(/儲值|加值|轉/g); if(to) return Object.assign(out, { kind: "move", from_id: id(gc.length > 1 ? gc[0] : gk[0]) || bank, to_id: to.id, name: "儲值" }); }
    if(/轉(?!運|角|乘)/.test(raw) && got.length){ cut(/轉(帳|到|去|給|進)?/g); const to = got[got.length - 1], into = got.length > 1 || new RegExp("[到去給進]\\s*" + best[0].text).test(raw); return Object.assign(out, { kind: "move", from_id: got.length > 1 ? got[0].id : !into ? to.id : bank === to.id ? null : bank, to_id: into ? to.id : null, name: tidy(s) }); }
    if(/領(?!到|獎)|提款|提領/.test(raw) && coin){ cut(/領(錢|了|出)*|提款|提領/g); return Object.assign(out, { kind: "move", from_id: id(gc.find((a)=> a !== coin)) || bank, to_id: coin.id, name: "領錢" }); }
    if(/ 存(錢|進|入|了|款|到)?/.test(raw) && coin){ cut(/存(錢|進|入|了|款|到)*/g); return Object.assign(out, { kind: "move", from_id: coin.id, to_id: id(gc.find((a)=> a !== coin)) || bank, name: "存錢" }); }
    if(/薪水|薪資|發薪|收入|收到|入帳|獎金|紅包|退款|退稅|利息|中獎|領到|打工|\+\s*\d/.test(raw) && !/包紅包|紅包給|付/.test(raw)){
      const pay = /薪水|薪資|發薪/.test(raw); cut(/收到|入帳|領到|\+/g);
      return Object.assign(out, { kind: "income", to_id: id(got[0]) || ctx.payTo || bank, name: pay ? PAY : tidy(s), plan: pay });
    }
    cut(/刷卡|信用卡/g);
    const by = gk[0] || (/刷/.test(raw) ? cards[0] : null) || gc[0];
    return Object.assign(out, { kind: "spend", from_id: id(by) || ctx.spendFrom || id(coin) || bank, name: tidy(s) });
  }
  // 拿掉剩下的虛字和符號（後面有空格才算虛字，「花生」不會變成「生」）
  const tidy = (s)=> (" " + s.replace(/[+=@:：]|-(?!\d)|(?<!\d)-/g, " ") + " ").replace(/\s(花了|付了|買了)/g, " ").replace(/(\s(用|從|到|在|付|花|刷|元|塊))+(?=\s)/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

  const api = { ym, addMonth, monthsBetween, rate, held, cardUsed, cashValue, instPay, instAt, instLeft, instEnd, instsAt, sharesOn, splitValue, splitTotal, reach, holdings, totals, flow, extras, forecast, stockPath, bought, tradeTotal, marketOf, parseAmount, ticks,
    daysIn, addDays, daysBetween, dayOf, lastCheck, since, gap, spentIn, share, budget, rest, carry, project, balances, calendar, fixedAt, fixedDue, lead, keeps, keptAt, buyer, HOLD, misses, spendPast, spendModel, foresee, cashSwing, stockSwing, tune, spread, outlook, between, deflate, asks, closing, blanks, fill, undated, setDays, PARTS, itemDue, splitNew, recipe, moved, regulars, buysDue, changes, setFrom, setEvent, yearly, extend, evalAmount, cnNum, parseWords };
  if(typeof module !== "undefined" && module.exports) module.exports = api; else root.MoneyCalc = api;
})(typeof window !== "undefined" ? window : globalThis);
