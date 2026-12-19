/* money-calc.js — /group/money.html 的計算，全部是純函式，不碰畫面也不上網（splitbill/tests/money-calc-test.mjs 會檢查）。
   book 是資料庫 money_all() 的整份回答：{ accounts, items, months, trades, dividends, installments, worth, moves, checks, split, split_spent, split_off, prices, annual_return, goal, pay_day, invest_day, pay_to }，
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
  function forecast(months, installments){
    let prev = null;
    return months.slice().sort((a, b)=> a.month < b.month ? -1 : 1).map((m)=>{
      const at = instsAt(installments, ym(m.month)), now = sum(at, (x)=> x.pay), inst = m.planned != null ? num(m.inst) : now;
      const insts = !inst ? [] : Math.abs(inst - now) < .01 ? at : [{ name: "分期", pay: inst }];
      const f = flow(m) - inst, est = m.planned != null ? num(m.planned) : (prev == null ? 0 : prev) + f;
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
      - sum(book.installments || [], (i)=> (after(i) ? num(i.total) : instLeft(i, from)) - instLeft(i, book.now));
  }
  // 現在的淨額，跟「上次的淨額加上後來記的東西」差多少：負的是有花費沒記到，正的是有錢進來沒記到
  function gap(book, net, extra){ const last = lastCheck(book); return last ? cents(net - num(last.net) - since(book, extra)) : null; }
  // from～to（都包含）花了多少：自己記的、對餘額算出來的（平均攤在那幾天）、上次對餘額以後分帳裡自己的份
  function spentIn(book, from, to){
    const moves = sum((book.moves || []).filter((m)=> m.kind === "spend" && !m.plan && m.day >= from && m.day <= to), (m)=> num(m.twd));
    const checks = sum((book.checks || []).filter((c)=> c.as_kind === "spend"), (c)=> -num(c.gap) * share(c, from, to));
    const last = lastCheck(book);
    const split = last ? sum((book.split_spent || []).filter((s)=> s.day > last.day && s.day >= from && s.day <= to && !(book.split_off || []).includes(s.group_id)), (s)=> num(s.amount) * (rate(book.prices, s.currency) || 0)) : 0;
    return { moves, checks, split, total: moves + checks + split };
  }
  // 這次對餘額涵蓋的日子（上次的隔天～這次），有幾成落在 from～to
  function share(c, from, to){
    const a = c.from_day < c.day ? addDays(c.from_day, 1) : c.day, lo = a > from ? a : from, hi = c.day < to ? c.day : to;
    return lo > hi ? 0 : (daysBetween(lo, hi) + 1) / (daysBetween(a, c.day) + 1);
  }
  // 這個月還能花多少。月中才開始記的話，生活費照剩下的天數算
  function budget(book, today){
    const m = ym(today), row = (book.months || []).find((x)=> ym(x.month) === m), first = (book.checks || [])[0];
    const living = row ? num(row.living) : 0, start = first && first.day > m + "-01" ? first.day : m + "-01", dim = daysIn(m);
    const full = living * (dim - Number(start.slice(8)) + 1) / dim, spent = spentIn(book, start, today), days = dim - Number(today.slice(8)) + 1;
    return { living, start, part: start !== m + "-01", full, spent, left: full - spent.total, days, perDay: (full - spent.total) / days };
  }

  /* ---------- 計畫 ---------- */
  const PAY = "薪水";
  const monthRow = (book, m)=> (book.months || []).find((x)=> ym(x.month) === m) || null;
  // 計畫裡的這一筆，這個月已經記過了嗎
  const done = (book, m, name, kind)=> (book.moves || []).some((x)=> x.plan && x.name === name && (!kind || x.kind === kind) && ym(x.day) === m);
  function payPending(book, today, row){
    const m = ym(today), last = lastCheck(book);
    if(!row || !num(row.salary) || done(book, m, PAY, "income")) return false;
    if(!book.pay_day) return row.actual == null && Number(today.slice(8)) <= 10;
    const d = dayOf(m, book.pay_day);
    return today < d || (!!last && last.day < d);   // 發了但還沒對過餘額，帳上也還沒有
  }
  // 這個月剩下的日子還會進出多少
  function rest(book, today){
    const m = ym(today), row = monthRow(book, m), out = [], dim = daysIn(m), left = dim - Number(today.slice(8));
    if(!row) return { parts: out, invest: 0 };
    if(payPending(book, today, row)) out.push({ n: PAY, a: num(row.salary) });
    if(num(row.living) && left) out.push({ n: "剩下 " + left + " 天的生活費", a: -cents(num(row.living) * left / dim) });
    if(row.actual == null) (row.items || []).filter((i)=> !done(book, m, i.n)).forEach((i)=> out.push({ n: i.n, a: num(i.a) }));
    (book.installments || []).filter((i)=> !i.account_id && !done(book, m, i.name)).forEach((i)=>{ const x = instAt(i, m); if(x && row.actual == null) out.push({ n: i.name, a: -x.pay }); });
    const invest = row.actual == null ? Math.max(0, num(row.invest) - bought(book.trades || [], m)) : 0;
    if(invest) out.push({ n: "投資", a: -invest });
    return { parts: out, invest };
  }
  // 從現在的實際金額往後推：每個月底的存款（淨額）、股票、總資產。
  // if_ 是試算：{ save 每月少花, invest 每月多投資, spend 下個月一次花掉, rate 股票每年 }
  function project(book, today, if_){
    const o = if_ || {}, m = ym(today), t = totals(book), now = rest(book, today), yearly = o.rate == null ? num(book.annual_return) : o.rate, r = Math.pow(1 + yearly, 1 / 12);
    let net = t.net + sum(now.parts, (x)=> x.a), stock = t.stock + now.invest;
    const out = [{ month: m, row: monthRow(book, m), parts: now.parts, start: t.net, net, stock, total: net + stock }];
    (book.months || []).filter((x)=> ym(x.month) > m).sort((a, b)=> a.month < b.month ? -1 : 1).forEach((row, i)=>{
      const mm = ym(row.month), insts = instsAt(book.installments, mm), start = net, save = Math.min(num(o.save), num(row.living)), more = Math.max(num(o.invest), -num(row.invest));
      net = net + flow(row) - sum(insts, (x)=> x.pay) + save - more - (i ? 0 : num(o.spend));
      stock = stock * r + num(row.invest) + more;
      out.push({ month: mm, row, insts, start, net, stock, total: net + stock });
    });
    return out;
  }
  // m 這個月計畫裡要進出、還沒記過的。沒有指定日子的 day 是 null。過了發薪日還沒記的薪水排在今天
  // 刷卡的分期：這個月的已經在卡費裡，之後的月份才另外列（bill）
  function planned(book, today, m){
    const row = monthRow(book, m), k = m > ym(today), open = k || !row || row.actual == null, out = [], add = (x)=>{ if(Math.abs(x.amount) >= .5) out.push(Object.assign({ month: m, day: null }, x)); };
    if(row){
      const d = book.pay_day ? dayOf(m, book.pay_day) : null;
      if(k ? num(row.salary) && !done(book, m, PAY, "income") : payPending(book, today, row)) add({ kind: "pay", name: PAY, day: d && d < today ? today : d, amount: num(row.salary) });
      if(open && num(row.invest)) add({ kind: "invest", name: "投資", day: book.invest_day ? dayOf(m, book.invest_day) : null, amount: -Math.max(0, num(row.invest) - bought(book.trades || [], m)) });
      if(open) (row.items || []).filter((i)=> !done(book, m, i.n)).forEach((i)=> add({ kind: "item", name: i.n, amount: num(i.a) }));
    }
    (book.installments || []).forEach((i)=>{
      const x = instAt(i, m), card = i.account_id && book.accounts.find((a)=> a.id === i.account_id);
      if(x && (i.account_id ? k : open && !done(book, m, i.name))) add({ kind: "inst", name: i.name, amount: -x.pay, bill: i.account_id || null, day: card && card.due_day ? dayOf(m, card.due_day) : null });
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
      if(w && d < today) out[d] = num(w.bank);
    }
    if(m < now) return out;
    let have = out[today] = totals(book).cash;
    for(let x = now; x <= m; x = addMonth(x, 1)){
      const row = monthRow(book, x), dim = daysIn(x), live = row ? num(row.living) / dim : 0, on = {};
      planned(book, today, x).concat(dues.filter((e)=> e.month === x)).forEach((e)=>{ const d = e.day || dayOf(x, 31); on[d] = (on[d] || 0) + e.amount; });
      for(let i = x === now ? Number(today.slice(8)) : 1; i <= dim; i++){
        const d = x + "-" + pad2(i);
        have += on[d] || 0;
        if(d !== today) out[d] = cents(have -= live);
      }
    }
    return out;
  }
  // 月曆的一個月：days[日期] 是那天進出的錢（of 是記過的那一筆，沒有 of 的是計畫），loose 是計畫裡沒有指定日子的。
  // 自己帳戶之間轉帳不算進出（amount 是 0）；繳卡費算出去
  function calendar(book, today, m){
    const days = {}, loose = [], put = (x)=> (x.day ? days[x.day] || (days[x.day] = []) : loose).push(x), isCard = (id)=> book.accounts.some((a)=> a.id === id && a.kind === "card"), here = (d)=> ym(d) === m;
    (book.moves || []).filter((x)=> here(x.day) && ["spend", "income", "move"].includes(x.kind)).forEach((x)=>{
      const fee = x.kind === "move" && isCard(x.to_id);
      put({ kind: x.kind, name: x.name || (x.kind === "income" ? "收入" : x.kind === "spend" ? "花費" : fee ? "繳卡費" : "轉帳"), day: x.day, amount: x.kind === "income" ? num(x.twd) : x.kind === "spend" || fee ? -num(x.twd) : 0, of: x });
    });
    (book.trades || []).filter((x)=> here(x.traded_on)).forEach((x)=> put({ kind: "trade", name: (x.side === "sell" ? "賣出 " : "買進 ") + x.symbol, day: x.traded_on, amount: num(x.total) * (x.side === "sell" ? 1 : -1), of: x }));
    (book.dividends || []).filter((x)=> here(x.paid_on)).forEach((x)=> put({ kind: "dividend", name: x.symbol + " 股息", day: x.paid_on, amount: num(x.total), of: x }));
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
      if(row.actual == null) (row.items || []).filter((i)=> !done(book, m, i.n)).forEach((i)=> out.push({ kind: num(i.a) < 0 ? "spend" : "income", name: i.n, month: m, day: m === now ? today : dayOf(m, 31), amount: Math.abs(num(i.a)), on: false }));
    }
    return out;
  }
  // 這次對餘額要不要順便記成哪個月的結存：月底記這個月，月初而且上個月還沒記就記上個月
  function closing(book, today){
    const m = ym(today), d = Number(today.slice(8)), prev = addMonth(m, -1), p = monthRow(book, prev);
    if(d >= 25) return monthRow(book, m) ? m : null;
    return d <= 7 && p && p.actual == null ? prev : null;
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
        const n = (rows[k].items || []).findIndex((x, q)=> !used.has(k + ":" + q) && x.n === e.n && num(x.a) === num(e.a));
        if(n < 0 || ym(rows[k].month) !== addMonth(ym(r.month), k - i)) break;
        used.add(k + ":" + n); hit.push(ym(rows[k].month));
      }
      out[i].lines.push({ type: "event", name: e.n, amount: num(e.a), month: ym(r.month), months: hit });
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
  // 一次或每年的大筆：old、next 都是 { name, amount, months }，可以是 null（新增、刪除）
  function setEvent(months, old, next){
    const out = new Map(), row = (m)=>{ if(!out.has(m)){ const r = months.find((x)=> ym(x.month) === m); if(!r) return null; out.set(m, { r, items: (r.items || []).slice() }); } return out.get(m); };
    if(old) old.months.forEach((m)=>{ const x = row(m); if(!x) return; const i = x.items.findIndex((e)=> e.n === old.name && num(e.a) === num(old.amount)); if(i >= 0) x.items.splice(i, 1); });
    if(next) next.months.forEach((m)=>{ const x = row(m); if(x) x.items.push({ n: next.name, a: next.amount }); });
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
  // 一句話 → 要記的東西。ctx：{ accounts, symbols, today, spendFrom, bank, payTo }
  function parseWords(text, ctx){
    let s = " " + String(text || "").normalize("NFKC").replace(/[，,](?=\d{3}(\D|$))/g, "").replace(/[，。、]/g, " ").replace(/\d+(?:\.\d+)?(?:\s*[+*×xX]\s*\d+(?:\.\d+)?)+/g, (x)=> evalAmount(x)) + " ";
    const raw = s, cut = (m)=>{ s = s.replace(m, " "); }, out = { kind: null, amount: null, day: ctx.today, name: "" };
    if(!s.trim()) return out;
    const cash = ctx.accounts.filter((a)=> a.kind === "cash"), cards = ctx.accounts.filter((a)=> a.kind === "card"), coin = cash.find((a)=> /現金|錢包$/.test(a.name) && a.currency === "TWD");
    // 日期
    let m = /(大前天|前天|昨天|昨晚|今天|今晚|今早|剛剛)/.exec(s);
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
    // 帳戶：全名、去掉銀行／帳戶／卡之後的名字、前兩個字都認得；後面接「卡」就優先找信用卡
    const hits = [];
    ctx.accounts.forEach((a)=>{
      const short = a.name.replace(/(銀行|信用卡|帳戶|活存|戶頭|卡)+$/, "");
      const names = [a.name, short, short.length > 2 ? short.slice(0, 2) : ""].filter((x)=> x.length >= 2);
      const hit = names.map((x)=> ({ a, text: x, at: s.indexOf(x) })).filter((x)=> x.at >= 0).sort((x, y)=> y.text.length - x.text.length)[0];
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

  /* ---------- 圖 ---------- */
  // 樹狀圖：每一塊的面積照金額。list 由大到小，回傳 { x, y, w, h }（百分比以外的單位照傳進來的寬高）
  function treemap(list, W, H){
    const total = sum(list, (x)=> x.value), out = [];
    if(!(total > 0)) return out;
    let x = 0, y = 0, w = W, h = H, rest_ = list.map((i)=> ({ i, a: i.value / total * W * H }));
    const worst = (row, side)=>{ const s = sum(row, (r)=> r.a), mx = Math.max(...row.map((r)=> r.a)), mn = Math.min(...row.map((r)=> r.a)); return Math.max(side * side * mx / (s * s), s * s / (side * side * mn)); };
    while(rest_.length){
      const side = Math.min(w, h), row = [rest_[0]];
      let k = 1;
      while(k < rest_.length && worst(row.concat(rest_[k]), side) <= worst(row, side)) row.push(rest_[k++]);
      const thick = sum(row, (r)=> r.a) / side; let at = 0;
      row.forEach((r)=>{ const len = r.a / thick; out.push(Object.assign({}, r.i, w >= h ? { x, y: y + at, w: thick, h: len } : { x: x + at, y, w: len, h: thick })); at += len; });
      if(w >= h){ x += thick; w -= thick; } else{ y += thick; h -= thick; }
      rest_ = rest_.slice(k);
    }
    return out;
  }

  const api = { ym, addMonth, monthsBetween, rate, held, cardUsed, cashValue, instPay, instAt, instLeft, instEnd, instsAt, sharesOn, splitValue, splitTotal, reach, holdings, totals, flow, extras, forecast, stockPath, bought, tradeTotal, marketOf, parseAmount, ticks,
    daysIn, addDays, daysBetween, dayOf, lastCheck, since, gap, spentIn, share, budget, rest, project, balances, calendar, asks, closing, changes, setFrom, setEvent, yearly, extend, evalAmount, cnNum, parseWords, treemap };
  if(typeof module !== "undefined" && module.exports) module.exports = api; else root.MoneyCalc = api;
})(typeof window !== "undefined" ? window : globalThis);
