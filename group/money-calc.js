/* money-calc.js — /group/money.html 的計算，全部是純函式，不碰畫面也不上網（splitbill/tests/money-calc-test.mjs 會檢查）。
   book 是資料庫 money_all() 的整份回答：{ accounts, items, months, trades, dividends, installments, worth, split, split_off, prices, annual_return, goal }，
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

  const api = { ym, addMonth, monthsBetween, rate, held, cardUsed, cashValue, instPay, instAt, instLeft, instEnd, instsAt, sharesOn, splitValue, splitTotal, reach, holdings, totals, flow, extras, forecast, stockPath, bought, tradeTotal, marketOf, parseAmount, ticks };
  if(typeof module !== "undefined" && module.exports) module.exports = api; else root.MoneyCalc = api;
})(typeof window !== "undefined" ? window : globalThis);
