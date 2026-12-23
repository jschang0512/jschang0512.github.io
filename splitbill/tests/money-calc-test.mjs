// group/money-calc.js 的計算。數字都是編的。
// 執行：node --test splitbill/tests/money-calc-test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const C = createRequire(import.meta.url)("../../group/money-calc.js");
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.01, `${msg || ""} ${a} != ${b}`);
const buy = (traded_on, symbol, shares, price, total, side = "buy") => ({ traded_on, symbol, market: C.marketOf(symbol), side, shares, price, total, created_at: traded_on });
const month = (m, salary, living, invest, more = {}) => ({ month: m + "-01", salary, living, invest, items: [], planned: null, actual: null, ...more });

const prices = { 1234: { price: 12, price_date: "2030-01-02" }, ABC: { price: 50, price_date: "2030-01-02" }, USDTWD: { price: 30 }, JPYTWD: { price: 0.2 } };
const book = {
  accounts: [
    { id: "a", kind: "cash", currency: "TWD", amount: 1000 }, { id: "b", kind: "cash", currency: "JPY", amount: 5000 },
    { id: "c", kind: "card", currency: "TWD", amount: 7000, card_limit: 10000, installment_left: 2000 }
  ],
  items: [{ kind: "owe", amount: 100 }, { kind: "lent", amount: 300 }, { kind: "out", amount: 50 }, { kind: "in", amount: 20 }],
  trades: [buy("2030-01-01", "1234", 10, 10, 101)], prices, months: [], annual_return: 0.05
};

test("現在有多少：外幣換成台幣、卡費扣掉分期佔住的額度、欠款和還款各自加減", () => {
  const t = C.totals(book);
  near(t.cash, 2000, "cash"); near(t.card, 1000, "card"); near(t.stock, 120, "stock");
  near(t.net, 2000 - 1000 - 100 + 300 - 50 + 20, "net"); near(t.total, t.net + 120, "total");
});
test("正在填的餘額先拿來算，沒填的用原本的", () => {
  near(C.totals(book, { a: 1500, c: 7500 }).net, C.totals(book).net + 500 + 500);
});
test("沒有匯率的外幣帳戶先不算，不會變成 NaN", () => {
  near(C.totals({ ...book, prices: {} }).cash, 1000);
});

test("持股：均價、現值、賺賠", () => {
  const [h] = C.holdings([buy("2030-01-01", "1234", 10, 10, 101), buy("2030-02-01", "1234", 10, 14, 141)], prices);
  assert.equal(h.shares, 20); near(h.cost, 242); near(h.avg, 12.1); near(h.value, 240); near(h.gain, -2);
});
test("賣一部分：照均價扣成本，差額算已實現；日期順序跟輸入順序無關", () => {
  const list = [buy("2030-03-01", "1234", 5, 20, 99, "sell"), buy("2030-01-01", "1234", 10, 10, 100)];
  const [h] = C.holdings(list, prices);
  assert.equal(h.shares, 5); near(h.cost, 50); near(h.realized, 49); near(h.avg, 10);
});
test("全部賣掉：股數和成本都是 0", () => {
  const [h] = C.holdings([buy("2030-01-01", "ABC", 0.3, 10, 90), buy("2030-02-01", "ABC", 0.3, 12, 108, "sell")], prices);
  assert.equal(h.shares, 0); assert.equal(h.cost, 0); near(h.realized, 18); near(h.value, 0);
});
test("美股：均價是美元、成本和現值是台幣；還沒有現價就先用最後一次成交價", () => {
  const [h] = C.holdings([buy("2030-01-01", "ABC", 2, 40, 2500)], prices);
  near(h.avg, 40); near(h.value, 3000); near(h.gain, 500); assert.equal(h.priced, true);
  const [n] = C.holdings([buy("2030-01-01", "NEW", 1, 40, 1200)], prices);
  assert.equal(n.priced, false); near(n.value, 1200);
});

test("預測：從上一個月往下算；填了實際，之後的月份跟著動，原本的預估留著", () => {
  const f = C.forecast([
    month("2030-03", 100, 20, 10), month("2030-01", 100, 20, 10, { planned: 70, actual: 60 }), month("2030-02", 100, 20, 10, { items: [{ n: "x", a: -5 }, { n: "y", a: 15 }] })
  ]);
  assert.deepEqual(f.map((x) => x.month), ["2030-01", "2030-02", "2030-03"]);
  near(f[0].est, 70); near(f[0].value, 60); near(f[1].flow, 80); near(f[1].value, 140); near(f[2].value, 210);
});
test("預測：沒有實際的月份用存起來的預估接下去", () => {
  const f = C.forecast([month("2030-01", 0, 0, 0, { planned: 500 }), month("2030-02", 10, 0, 0)]);
  near(f[1].value, 510);
});
test("股票推估：0% 就是本金加投入；年報酬率剛好是 12 個月的複利", () => {
  const m = Array.from({ length: 12 }, () => ({ invest: 100 }));
  near(C.stockPath(1000, m, 0).at(-1), 2200);
  near(C.stockPath(1000, m.map(() => ({ invest: 0 })), 0.1).at(-1), 1100);
});
test("這個月買了多少：只算買進、只算這個月", () => {
  near(C.bought([buy("2030-01-31", "1234", 1, 1, 10), buy("2030-02-01", "1234", 1, 1, 20), buy("2030-02-28", "1234", 1, 1, 5, "sell")], "2030-02"), 20);
});

test("分期：每期一樣多，除不盡的放最後一期；這個月的那一期算在卡費裡", () => {
  const i = { name: "x", total: 1000, periods: 3, start_month: "2030-11-01", account_id: "c" };
  assert.equal(C.instPay(i), 333.33); assert.equal(C.instEnd(i), "2031-01");
  assert.equal(C.instAt(i, "2030-10"), null); assert.deepEqual(C.instAt(i, "2030-11"), { name: "x", no: 1, of: 3, pay: 333.33 }); assert.equal(C.instAt(i, "2031-01").pay, 333.34); assert.equal(C.instAt(i, "2031-02"), null);
  assert.deepEqual(["2030-10", "2030-11", "2030-12", "2031-01", "2031-05"].map((m) => C.instLeft(i, m)), [1000, 666.67, 333.34, 0, 0]);
  const b = { ...book, installments: [{ ...i, total: 900 }], now: "2030-11" };
  near(C.held(b, b.accounts[2]), 2000 + 600); near(C.totals(b).card, 1000 - 600); near(C.totals({ ...b, now: "2031-01" }).card, 1000);
});
test("預測：分期從還沒固定的月份扣；固定下來的月份用當時存的數字，之後加的分期不會改到它", () => {
  const list = [{ name: "x", total: 300, periods: 3, start_month: "2030-01-01" }];
  const f = C.forecast([month("2030-01", 100, 0, 0, { planned: 100, actual: 90 }), month("2030-02", 100, 0, 0), month("2030-03", 100, 0, 0), month("2030-04", 100, 0, 0)], list);
  near(f[0].est, 100); assert.deepEqual(f[0].insts, []); near(f[0].flow, 100);
  near(f[1].value, 90); near(f[2].value, 90); near(f[3].value, 190); assert.equal(f[1].insts[0].no, 2);
  const [g] = C.forecast([month("2030-01", 100, 0, 0, { planned: 60, inst: 40 })], list);
  near(g.flow, 60); assert.deepEqual(g.insts, [{ name: "分期", pay: 40 }]);
});
test("股息：算進賺賠，不算進現值；沒有買賣紀錄的代號不理它", () => {
  const trades = [buy("2030-01-01", "1234", 10, 10, 100), buy("2030-02-01", "1234", 4, 12, 48, "sell")];
  const [h] = C.holdings(trades, prices, [{ symbol: "1234", total: 30 }, { symbol: "1234", total: 5 }, { symbol: "ZZZ", total: 9 }]);
  near(h.value, 72); near(h.gain, 12); near(h.dividends, 35); near(h.gainAll, 47); near(h.pct, 47 / 60);
  assert.equal(C.sharesOn(trades, "1234", "2029-12-31"), 0); assert.equal(C.sharesOn(trades, "1234", "2030-01-01"), 10); assert.equal(C.sharesOn(trades, "1234", "2030-03-01"), 6);
});
test("分帳：外幣換成台幣，關掉的群組不算，沒有匯率的先不算", () => {
  const split = [{ group_id: "g", currency: "TWD", balance: 50 }, { group_id: "g", currency: "JPY", balance: -500 }, { group_id: "h", currency: "TWD", balance: 700 }, { group_id: "g", currency: "KRW", balance: 999 }];
  near(C.totals({ ...book, split }).split, 50 - 100 + 700); near(C.totals({ ...book, split, split_off: ["h"] }).net, C.totals(book).net - 50);
});
test("目標：第一個到的月份；到不了是 null", () => {
  const path = [{ month: "2030-01", value: 10 }, { month: "2030-02", value: 30 }, { month: "2030-03", value: 20 }];
  assert.equal(C.reach(path, 20), "2030-02"); assert.equal(C.reach(path, 31), null); assert.equal(C.monthsBetween("2030-11", "2031-02"), 3);
});

test("月份加減會跨年", () => {
  assert.equal(C.addMonth("2030-12", 1), "2031-01"); assert.equal(C.addMonth("2030-01", -1), "2029-12"); assert.equal(C.addMonth("2030-03", 22), "2032-01");
});
test("總金額預設：台股買進加 1、賣出減 1，美股換成台幣", () => {
  assert.equal(C.tradeTotal("TW", "buy", 10, 10.04), 101); assert.equal(C.tradeTotal("TW", "sell", 10, 10.04), 99);
  assert.equal(C.tradeTotal("US", "buy", 2, 40, 30.5), 2440); assert.equal(C.tradeTotal("TW", "buy", 0, 10), 0);
});
test("讀使用者打的數字", () => {
  assert.equal(C.parseAmount("12,345"), 12345); assert.equal(C.parseAmount(" NT$ 1,000.5 "), 1000.5); assert.equal(C.parseAmount("１２３"), 123);
  assert.equal(C.parseAmount("−50"), -50); assert.equal(C.parseAmount("0"), 0); assert.equal(C.parseAmount(".5"), 0.5);
  for (const s of ["", "abc", "1.2.3", "--1", null]) assert.equal(C.parseAmount(s), null, String(s));
});
test("座標軸刻度：整齊而且涵蓋全部", () => {
  for (const [lo, hi] of [[0, 160953], [8697, 160000], [-2000, 5000], [71.8, 116.1], [0, 3191754], [5, 5]]) {
    const t = C.ticks(lo, hi);
    assert.ok(t[0] <= lo && t.at(-1) >= hi, `${lo}-${hi}: ${t}`);
    assert.ok(t.length >= 2 && t.length <= 7, `${lo}-${hi}: ${t}`);
  }
});

/* ---------- 對餘額、花了多少 ---------- */
const at = (day, h = "02") => `${day}T${h}:00:00Z`;
const live = (more = {}) => ({ ...book, items: [], trades: [], now: "2030-03", installments: [], moves: [], checks: [{ at: at("2030-03-10"), day: "2030-03-10", from_day: "2030-03-10", net: 1000, gap: 0, as_kind: "skip" }], ...more });

test("對餘額：只剩下沒記到的那一塊算花費；轉帳不算，上次以前記的也不算", () => {
  const b = live({ moves: [
    { kind: "spend", twd: 120, created_at: at("2030-03-12") }, { kind: "income", twd: 500, created_at: at("2030-03-12") }, { kind: "move", twd: 300, created_at: at("2030-03-12") },
    { kind: "open", twd: 70, created_at: at("2030-03-13") }, { kind: "spend", twd: 999, created_at: at("2030-03-10", "01") }, { kind: "stock", twd: 50, created_at: at("2030-03-12") }
  ], trades: [{ ...buy("2030-03-12", "1234", 1, 49, 50), created_at: at("2030-03-12") }, { ...buy("2030-03-01", "1234", 1, 49, 50), created_at: at("2030-03-12") }], dividends: [{ symbol: "1234", paid_on: "2030-03-12", total: 8, created_at: at("2030-03-12") }] });
  near(C.since(b), -120 + 500 + 70 - 50 + 8); near(C.gap(b, 1300), 1300 - 1408);
  near(C.gap(b, 1300, [{ kind: "spend", twd: 100 }]), -8); assert.equal(C.gap({ ...b, checks: [] }, 1), null);
});
test("對餘額：分期到了下一期本來就會扣，不算沒記到的花費", () => {
  const i = { total: 300, periods: 3, start_month: "2030-03-01", account_id: "c", created_at: at("2030-03-01") };
  near(C.since(live({ installments: [i], now: "2030-04" })), -100); near(C.since(live({ installments: [{ ...i, created_at: at("2030-03-11") }] })), -100); near(C.since(live({ installments: [i] })), 0);
});
test("花了多少：差額平均攤在那幾天，跨月就分到兩個月；計畫裡的大筆不算", () => {
  const b = live({ now: "2030-04", checks: [{ at: at("2030-03-21"), day: "2030-03-21", from_day: "2030-03-21", net: 0, gap: 0, as_kind: "skip" }, { at: at("2030-04-10"), day: "2030-04-10", from_day: "2030-03-21", net: 0, gap: -200, as_kind: "spend" }, { at: at("2030-04-11"), day: "2030-04-11", from_day: "2030-04-10", net: 0, gap: -70, as_kind: "skip" }],
    moves: [{ kind: "spend", twd: 30, day: "2030-04-02" }, { kind: "spend", twd: 900, day: "2030-04-02", plan: true }], split_spent: [{ group_id: "g", day: "2030-04-12", currency: "JPY", amount: 100 }, { group_id: "g", day: "2030-04-11", currency: "TWD", amount: 5 }, { group_id: "h", day: "2030-04-12", currency: "TWD", amount: 5 }], split_off: ["h"] });
  near(C.spentIn(b, "2030-03-01", "2030-03-31").checks, 100); const a = C.spentIn(b, "2030-04-01", "2030-04-30");
  near(a.checks, 100); near(a.moves, 30); near(a.split, 20); near(a.total, 150);
});
test("還能花多少：月中才開始記，生活費照剩下的天數算", () => {
  const b = live({ months: [month("2030-03", 0, 3100, 0)], moves: [{ kind: "spend", twd: 200, day: "2030-03-12" }] }), x = C.budget(b, "2030-03-22");
  near(x.full, 2200); near(x.left, 2000); assert.equal(x.days, 10); near(x.perDay, 200); assert.equal(x.part, true);
  const y = C.budget({ ...b, now: "2030-04", months: [month("2030-04", 0, 3000, 0)] }, "2030-04-01"); near(y.full, 3000); assert.equal(y.part, false); near(y.perDay, 100);
});

/* ---------- 往後推 ---------- */
test("往後推：從現在的實際金額開始，這個月只算剩下的日子", () => {
  const b = live({ accounts: [{ id: "a", kind: "cash", currency: "TWD", amount: 1000 }], pay_day: 5, months: [month("2030-03", 500, 310, 40), month("2030-04", 500, 300, 40, { items: [{ n: "x", a: -60 }] })], annual_return: 0 });
  const p = C.project(b, "2030-03-21"); near(p[0].net, 1000 - 100 - 40); near(p[0].stock, 40); near(p[1].net, 860 + 500 - 300 - 40 - 60); near(p[1].total, p[1].net + 80);
  near(C.project(b, "2030-03-02")[0].net, 1000 + 500 - 290 - 40); near(C.project({ ...b, pay_day: 15 }, "2030-03-21")[0].net, 860 + 500, "發了但還沒對過餘額");
  near(C.project({ ...b, moves: [{ kind: "income", plan: true, name: "薪水", day: "2030-03-02", twd: 500 }] }, "2030-03-02")[0].net, 1000 - 290 - 40);
  near(C.project({ ...b, months: [month("2030-03", 500, 310, 40, { actual: 9 }), b.months[1]] }, "2030-03-21")[0].net, 900);
});
test("每天的餘額：照日期加減，生活費平均扣，沒有日期的大筆先算月初，卡費到繳款日才扣", () => {
  const b = live({ accounts: [{ id: "a", kind: "cash", currency: "TWD", amount: 1000 }, { id: "c", kind: "card", name: "卡", currency: "TWD", amount: 100, card_limit: 1000, installment_left: 0, due_day: 2 }], pay_day: 31, invest_day: 3,
    months: [month("2030-03", 500, 310, 40, { actual: 1 }), month("2030-04", 500, 300, 40, { items: [{ n: "保險", a: -300 }] })], worth: [{ day: "2030-03-10", cash: 1, stock: 0, bank: 700 }, { day: "2030-03-12", cash: 1, stock: 0, bank: 800 }, { day: "2030-03-20", cash: 1, stock: 0, bank: 999 }] });
  const at = C.balances(b, "2030-03-20", "2030-04"), is = (d, v) => near(at[d], v);
  assert.equal(at["2030-03-09"], undefined); is("2030-03-11", 700); is("2030-03-19", 800); is("2030-03-20", 1000); is("2030-03-21", 990); is("2030-03-30", 900); is("2030-03-31", 890 + 500);
  is("2030-04-01", 1380 - 300); is("2030-04-02", 1370 - 900 - 300); is("2030-04-03", 460 - 40 - 300); is("2030-04-29", 420 - 260 - 300); is("2030-04-30", 150 + 500 - 300);
  const old = C.balances(b, "2030-03-20", "2030-03"); near(old["2030-03-11"], 700); near(old["2030-03-19"], 800); near(old["2030-03-20"], 1000); assert.equal(old["2030-03-05"], undefined); assert.deepEqual(C.balances(b, "2030-03-20", "2030-02"), {});
});
test("每天的餘額：月底跟「未來」對得上；刷卡的分期和過了發薪日還沒記的薪水都算進去", () => {
  const b = live({ accounts: [{ id: "a", kind: "cash", currency: "TWD", amount: 1000 }, { id: "c", kind: "card", name: "卡", currency: "TWD", amount: 1000 - 70 - 600, card_limit: 1000, installment_left: 0, due_day: 25 }], installments: [{ id: "i", account_id: "c", name: "手機", total: 900, periods: 3, start_month: "2030-03-01" }],
    pay_day: 5, invest_day: null, annual_return: 0, checks: [{ id: "k", at: "2030-03-01T00:00:00Z", day: "2030-03-01", from_day: "2030-03-01", net: 0, gap: 0, as_kind: "skip" }], months: [month("2030-03", 500, 310, 40), month("2030-04", 500, 300, 40, { items: [{ n: "保險", a: -30 }] }), month("2030-05", 500, 310, 40)] });
  assert.deepEqual(C.calendar(b, "2030-03-08", "2030-03").days["2030-03-08"].map((x) => [x.name, x.amount]), [["薪水", 500]]);
  assert.deepEqual(C.calendar(b, "2030-03-08", "2030-04").days["2030-04-25"].map((x) => [x.name, x.amount, x.bill]), [["手機", -300, "c"]]);
  const at = C.balances(b, "2030-03-08", "2030-05"), p = C.project(b, "2030-03-08");
  ["2030-03-31", "2030-04-30", "2030-05-31"].forEach((d, i) => near(at[d], p[i].net));
});
test("月曆：以前是記過的，今天以後是計畫；轉帳不算進出，繳卡費算", () => {
  const b = live({ accounts: [{ id: "a", kind: "cash", currency: "TWD", amount: 1000 }, { id: "c", kind: "card", name: "卡", currency: "TWD", amount: 100, card_limit: 1000, installment_left: 0, due_day: 25 }], pay_day: 31, invest_day: 5,
    months: [month("2030-03", 500, 0, 40, { items: [{ n: "保險", a: -300 }] }), month("2030-04", 600, 0, 40)],
    moves: [{ id: "1", day: "2030-03-04", kind: "spend", name: "", twd: 70, from_id: "a" }, { id: "2", day: "2030-03-04", kind: "move", name: "", twd: 200, from_id: "a", to_id: "c" }, { id: "3", day: "2030-03-06", kind: "move", name: "領錢", twd: 9, from_id: "a", to_id: "b" }, { id: "4", day: "2030-03-07", kind: "stock", name: "0050", twd: 41, ref: "t" }],
    trades: [{ id: "t", traded_on: "2030-03-07", market: "TW", symbol: "0050", side: "buy", shares: 1, price: 40, total: 41 }], dividends: [{ id: "d", paid_on: "2030-02-09", symbol: "0050", amount: 5, total: 5 }] });
  const at = (m) => { const c = C.calendar(b, "2030-03-20", m); return { days: Object.fromEntries(Object.entries(c.days).map(([d, x]) => [d, x.map((e) => [e.name, e.amount, !!e.of])])), loose: c.loose.map((e) => [e.name, e.amount]) }; };
  assert.deepEqual(at("2030-03"), { days: { "2030-03-04": [["花費", -70, true], ["繳卡費", -200, true]], "2030-03-06": [["領錢", 0, true]], "2030-03-07": [["買進 0050", -41, true]], "2030-03-31": [["薪水", 500, false]], "2030-03-25": [["卡", -900, false]] }, loose: [["保險", -300]] });
  assert.deepEqual(at("2030-04"), { days: { "2030-04-30": [["薪水", 600, false]], "2030-04-05": [["投資", -40, false]] }, loose: [] });
  assert.deepEqual(at("2030-02"), { days: { "2030-02-09": [["0050 股息", 5, true]] }, loose: [] });
});
/* ---------- 固定支出、有日子的大筆、先留起來、買得起嗎、範圍 ---------- */
const fix = (name, amount, day, more = {}) => ({ id: name, name, amount, day, account_id: null, in_living: true, start_month: "2030-03-01", end_month: null, ...more });
const purse = (amount, more = {}) => live({ accounts: [{ id: "a", kind: "cash", currency: "TWD", amount }], annual_return: 0, floor: 0, fixed: [], ...more });
test("固定支出：包在生活費裡只是換到那一天；另外算的、比生活費還多的才多扣", () => {
  const b = purse(5000, { months: [month("2030-03", 0, 310, 0), month("2030-04", 0, 300, 0), month("2030-05", 0, 0, 0)], fixed: [fix("電話", 60, 15), fix("停車", 100, 10, { in_living: false, start_month: "2030-04-01", end_month: "2030-04-01" })] });
  const l = C.lead(b, b.months[1], "2030-04"); near(l.spread, 240); near(l.over, 100); near(C.lead(b, b.months[2], "2030-05").over, 60);
  const p = C.project(b, "2030-03-12"), d = C.balances(b, "2030-03-12", "2030-05"); near(p[0].net, 5000 - 250 * 19 / 31 - 60); near(p[1].net, p[0].net - 400); near(p[2].net, p[1].net - 60);
  ["2030-03-31", "2030-04-30", "2030-05-31"].forEach((x, i) => near(d[x], p[i].net, x)); near(d["2030-04-10"], d["2030-04-09"] - 8 - 100); near(d["2030-04-15"], d["2030-04-14"] - 8 - 60);
  assert.deepEqual(C.calendar(b, "2030-03-12", "2030-04").days["2030-04-10"].map((x) => [x.kind, x.name, x.amount]), [["fixed", "停車", -100]]);
  near(C.forecast(b.months, [], b.fixed)[1].est, C.forecast(b.months, [])[1].est - 100);
});
test("固定支出：記過同名的、或那天以後對過餘額，就算付了；過了還沒對就排在今天", () => {
  const b = purse(5000, { months: [month("2030-03", 0, 310, 0)], fixed: [fix("電話", 60, 12)] }), f = b.fixed[0], due = (o, d) => C.fixedDue({ ...b, ...o }, d, "2030-03", f);
  assert.equal(due({}, "2030-03-11"), "2030-03-12"); assert.equal(due({}, "2030-03-14"), "2030-03-14"); assert.equal(due({ moves: [{ kind: "spend", name: "電話", day: "2030-03-13" }] }, "2030-03-14"), false);
  assert.equal(due({ checks: [{ ...b.checks[0], day: "2030-03-12" }] }, "2030-03-14"), false); assert.equal(C.fixedDue(b, "2030-03-14", "2030-04", f), "2030-04-12");
  const x = C.budget(b, "2030-03-11"); near(x.due, 60); near(x.full, 250 * 22 / 31 + 60); near(x.left, x.full - 60);
  const paid = { ...b, moves: [{ kind: "spend", name: "電話", twd: 60, day: "2030-03-11" }] }; near(C.budget(paid, "2030-03-11").left, x.left, "付了以後還能花的不變");
});
test("大筆有日子：算在那一天，問的時候先勾；改計畫時日子和先留都留著", () => {
  const b = purse(5000, { months: [month("2030-03", 0, 0, 0), month("2030-04", 0, 0, 0, { items: [{ n: "保險", a: -300, d: 8, s: "2030-03-10" }] })] }), d = C.balances(b, "2030-03-20", "2030-04"); near(d["2030-04-07"], 5000); near(d["2030-04-08"], 4700);
  const l = C.changes(b.months, "2030-03").flatMap((x) => x.lines).find((x) => x.type === "event"); assert.deepEqual([l.day, l.save, l.amount], [8, "2030-03-10", -300]);
  assert.deepEqual(C.setEvent(b.months, l, { name: "保險", amount: -350, months: ["2030-03"], day: 31, save: null }).map((r) => r.items), [[], [{ n: "保險", a: -350, d: 31 }]].sort((x, y) => x.length - y.length));
  assert.deepEqual(C.asks(b, "2030-04-09").filter((x) => x.name === "保險").map((x) => [x.day, x.on]), [["2030-04-08", true]]); assert.equal(C.asks(b, "2030-04-05").length, 0);
});
test("先留起來：從那天到要付的那天平均留；每年的從上一次付完開始；付了就不留", () => {
  const it = (a = -365) => [{ n: "保險", a, d: 10, s: "2030-03-10" }], b = purse(5000, { months: [month("2030-03", 0, 0, 0), month("2031-03", 0, 0, 0, { items: it() }), month("2032-03", 0, 0, 0, { items: it(-366) })] });
  const k = C.keeps(b, "2030-03-20"); assert.equal(k.length, 2); near(k[0].saved, 10); near(k[1].saved, 0); assert.equal(k[1].from, "2031-03-10"); near(C.keptAt(k, "2030-03-30"), 20); near(C.keptAt(k, "2031-03-10"), 0); near(k[0].month, 30.44);
  assert.equal(C.keeps({ ...b, months: [month("2030-03", 0, 0, 0, { items: it() })] }, "2030-03-20").length, 0);
});
// 一個月賺 100、生活費 31（大月剛好一天 1），5 號發薪
const shopAt = (amount, more = {}, living = 31) => { const b = purse(amount, { pay_day: 5, now: "2030-03", months: Array.from({ length: 48 }, (_, i) => month(C.addMonth("2030-03", i), 100, living, 0)), ...more }); return C.buyer(b, "2030-03-20", C.outlook(b, "2030-03-20")); };
test("買得起嗎：付完以後付得出下個月，還能再撐兩個月，不靠薪水", () => {
  const S = shopAt(500), n = S.check(S.ways(100, 0)[0], 0).need; assert.equal(C.HOLD, 2); near(n.live, 11 + 19 * 31 / 30); near(n.hold, 62); near(n.big + n.bill, 0); near(S.room(0), 500 - n.all);
  const [one] = S.ways(S.room(0), 0); assert.equal(one.ok, 0); const w = S.ways(450, 0)[0]; assert.equal(S.days[w.ok].day, "2030-04-05"); const c = S.check(w, w.ok); assert.ok(c.next && c.hold && c.soon && c.later && c.over >= 0); const was = S.check(w, w.ok - 1); assert.ok(was.next && !was.hold && was.over < 0, "前一天付得出下個月，但撐不了兩個月");
  near(c.left, c.have - 450); near(c.over, c.left - c.need.all); assert.equal(S.ways(1e7, 0)[0].ok, -1); assert.equal(S.best(S.ways(1e7, 0)), null);
  const f = shopAt(500, { floor: 420 }); assert.ok(f.room(0) < 80 && f.room(0) > 0, "要留的錢比較多的時候，看要留的"); assert.equal(shopAt(0).room(0), 0);
});
test("買得起嗎：下個月的大筆、固定支出、卡費都先留；投資可以停；先留起來的不能動", () => {
  const b0 = shopAt(500).room(0), put = (i, items) => ({ months: Array.from({ length: 48 }, (_, k) => month(C.addMonth("2030-03", k), 100, 31, 0, k === i ? { items } : {})) });
  near(b0 - shopAt(500, put(1, [{ n: "學費", a: -80, d: 10 }])).room(0), 80); near(shopAt(500, put(5, [{ n: "學費", a: -80, d: 10 }])).room(0), b0); near(b0 - shopAt(500, { fixed: [fix("停車", 10, 1, { in_living: false })] }).room(0), 30, "生活費以外的固定支出，三個月都要留"); assert.ok(Math.abs(b0 - shopAt(500, { fixed: [fix("電話", 10, 1)] }).room(0)) < .5, "含在生活費裡的不重複算");
  near(shopAt(500, { months: Array.from({ length: 48 }, (_, k) => month(C.addMonth("2030-03", k), 100, 31, 20)), invest_day: 6 }).room(0), b0); assert.ok(shopAt(500, put(12, [{ n: "旅行", a: -365, d: 20, s: "2030-02-01" }])).room(0) < b0 - 40);
});
test("買得起嗎：分期的每期、利息、刷哪張卡、繳完以前都要夠", () => {
  const card = (id, limit, due, amount = limit) => ({ id, kind: "card", name: id, currency: "TWD", amount, card_limit: limit, installment_left: 0, due_day: due }), cash = { id: "a", kind: "cash", currency: "TWD", amount: 300 };
  const S = shopAt(300, { accounts: [cash, card("大", 5000, null), card("小", 800, 12)] }), w = (p, r = 0) => S.ways(p, r); assert.deepEqual(w(600).map((x) => x.n), [1, 3, 6, 12, 24]); assert.deepEqual(w(600).map((x) => x.card && x.card.name), [null, "小", "小", "小", "小"]); assert.equal(w(900)[1].card.name, "大"); assert.equal(w(6000)[1].full, true); assert.equal(w(6000)[1].ok, -1);
  near(w(600)[2].pay, 100); near(w(600)[2].extra, 0); const r = w(1200, .12)[3]; near(r.total, 1279); near(r.extra, 79);
  const q = S.dues(w(100)[1], 0); assert.deepEqual(q.map((x) => x.day), ["2030-04-12", "2030-05-12", "2030-06-12"]); near(q.reduce((s, x) => s + x.pay, 0), 100); assert.deepEqual(shopAt(300).dues(shopAt(300).ways(100, 0)[1], 11).map((x) => x.day), ["2030-04-30", "2030-05-31", "2030-06-30"]);
  const tightMonths = shopAt(300, { months: Array.from({ length: 48 }, (_, i) => month(C.addMonth("2030-03", i), i > 5 && i < 12 ? 0 : 60, 31, 0)) }), long = tightMonths.ways(900, 0); long.filter((x) => x.ok >= 0 && x.n > 1).forEach((x) => { const z = tightMonths.dues(x, x.ok).pop().day; tightMonths.walk(x, x.ok, (d, v) => { if (tightMonths.days[d].day <= z) assert.ok(v >= -.01, x.n + " " + tightMonths.days[d].day); }); });
});
test("買得起嗎：推薦最早又最省的；之後才會不夠的只提醒", () => {
  const S = shopAt(200), all = S.ways(150, 0), b = S.best(all); assert.ok(b.safe && b.way.extra === 0); all.filter((x) => x.ok >= 0).forEach((x) => assert.ok(b.at <= x.ok + 31)); assert.equal(S.best(S.ways(5, 0)).way.n, 1); assert.equal(S.best(S.ways(5, 0)).at, 0);
  const fee = S.ways(400, .2), g = S.best(fee), one = fee[0]; assert.ok(one.ok > 0); const e = Math.min(...fee.filter((x) => x.ok >= 0).map((x) => x.ok)); if (one.ok <= e + 92) assert.equal(g.way.n, 1, "等三個月內就能不付利息，就等"); else assert.ok(g.way.n > 1);
  const dip = shopAt(500, { months: Array.from({ length: 48 }, (_, i) => month(C.addMonth("2030-03", i), i > 9 && i < 24 ? 0 : i < 24 ? 40 : 100, 31, 0)) }), x = dip.ways(300, 0)[0]; assert.equal(x.ok, 0); assert.ok(x.sure > 300); const c = dip.check(x, 0); assert.equal(c.later, false); assert.ok(c.tight.left < 0 && c.was > 0); assert.ok(dip.calm(0) < dip.room(0)); near(dip.calm(0), c.was); assert.equal(dip.ways(dip.calm(0), 0)[0].sure, 0);
  const early = shopAt(500, { months: Array.from({ length: 48 }, (_, i) => month(C.addMonth("2030-03", i), i > 0 && i < 14 ? 0 : 100, 31, 0)) });
  let better = 0; for (const T of [dip, early]) for (let v = 20; v < 600; v += 40) { const ws = T.ways(v, 0), q = T.best(ws), e = Math.min(...ws.filter((w) => w.ok >= 0).map((w) => w.ok)); if (!q) continue; if (!q.safe) assert.ok(!ws.some((w) => w.ok >= 0 && w.ok <= e + 31 && w.sure === w.ok), "一樣省又都夠的要先推薦：" + v); else if (q.way.n > 1 && ws[0].ok === q.at) better++; }
  assert.ok(better > 0, "一次付清之後會不夠、分期不會的時候，推薦分期");
});
test("買得起嗎：試算的分期跟真的加進計畫以後，每天的餘額一樣", () => {
  const b = purse(500, { accounts: [{ id: "a", kind: "cash", currency: "TWD", amount: 500 }, { id: "c", kind: "card", name: "卡", currency: "TWD", amount: 5000, card_limit: 5000, installment_left: 0, due_day: 12 }], pay_day: 5, now: "2030-03", months: Array.from({ length: 24 }, (_, i) => month(C.addMonth("2030-03", i), 100, 31, 0)) }), day = "2030-03-20", S = C.buyer(b, day, C.outlook(b, day)), w = S.ways(100, 0)[2], i = S.at("2030-05-03"), after = new Map();
  S.walk(w, i, (d, v) => after.set(S.days[d].day, v)); const real = C.balances({ ...b, installments: [{ id: "n", account_id: null, day: 12, name: "耳機", total: w.total, periods: w.n, start_month: "2030-06-01" }] }, day, "2032-02"); after.forEach((v, d) => near(v, real[d], d)); assert.ok(after.size > 600);
});
test("實際生活費：照以前的結存算；多出來比生活費還多的那段不算；資料太少是 null", () => {
  const m = (k, actual, planned) => month(k, 0, 100, 0, { actual, planned }), b = purse(0, { checks: [], months: [m("2029-10", 1000, null), m("2029-11", 920, 900), m("2029-12", null, null), m("2030-01", 800, 720), m("2030-02", 1200, 700)] });
  assert.deepEqual(C.misses(b, "2030-03-10").map(({ n, plan, err }) => ({ n, plan, err })), [{ n: 1, plan: 100, err: 20 }, { n: 2, plan: 200, err: 80 }, { n: 1, plan: 100, err: 500 }]);
});
test("範圍：固定的亂數、中間那條在裡面、越遠越寬；沒有起伏就收成一條；只看前面幾個月也一樣", () => {
  const ms = Array.from({ length: 30 }, (_, i) => month(C.addMonth("2030-03", i), 100, 50, 20)), b = purse(5000, { months: ms, annual_return: .06, trades: [buy("2030-01-01", "0050", 10, 100, 1000)], prices: { ...prices, "0050": { price: 100, price_date: "2030-03-19" } } }), p = C.project(b, "2030-03-20"), s = C.spread(b, "2030-03-20", p);
  assert.deepEqual(s, C.spread(b, "2030-03-20", p)); assert.deepEqual(s.slice(0, 5), C.spread(b, "2030-03-20", p.slice(0, 5))); assert.ok(s.every((x, i) => x.lo < p[i].total && p[i].total < x.hi && x.netLo < p[i].net && p[i].net < x.netHi)); assert.ok(s[29].hi - s[29].lo > 2 * (s[2].hi - s[2].lo));
  near(C.stockSwing(b), .2, "紀錄太少就用一般的"); const still = purse(5000, { months: ms.map((r) => ({ ...r, living: 0, invest: 0 })), annual_return: 0 }), q = C.project(still, "2030-03-20"); C.spread(still, "2030-03-20", q).forEach((x, i) => { near(x.lo, q[i].total); near(x.hi, q[i].total); });
  near(C.deflate(102, 12), 100);
});
test("每一天有多少：帳戶跟月曆一樣，總資產的月底跟計畫對得上；中間多的少的加起來剛好", () => {
  const b = purse(5000, { accounts: [{ id: "a", kind: "cash", currency: "TWD", amount: 5000 }, { id: "c", kind: "card", name: "卡", currency: "TWD", amount: 300, card_limit: 1000, installment_left: 0, due_day: 2 }], items: [{ kind: "lent", amount: 40 }], pay_day: 5, invest_day: 6, annual_return: .1, trades: [buy("2030-01-01", "0050", 10, 100, 1000)], prices: { ...prices, "0050": { price: 100, price_date: "2030-03-19" } },
    fixed: [fix("電話", 60, 15)], installments: [{ id: "i", account_id: "c", name: "手機", total: 900, periods: 3, start_month: "2030-03-01" }], months: Array.from({ length: 15 }, (_, i) => month(C.addMonth("2030-03", i), 900, 310, 200, { items: i === 4 ? [{ n: "保險", a: -700, d: 9 }] : [] })) });
  b.now = "2030-03"; const day = "2030-03-20", o = C.outlook(b, day), p = C.project(b, day), all = C.balances(b, day, "2031-05"), find = (d) => o.days.find((x) => x.day === d); near(o.days[0].total, C.totals(b).total); near(o.days[0].cashLo, 5000);
  p.forEach((x) => { const e = find(C.dayOf(x.month, 31)); near(e.total, x.total, x.month); near(e.cash, all[e.day]); }); C.spread(b, day, p).forEach((x, i) => { const e = find(C.dayOf(x.month, 31)); near(e.totalHi - e.total, x.hi - p[i].total); near(e.cashLo - e.cash, x.netLo - p[i].net); });
  for (const d of ["2030-03-21", "2030-04-02", "2030-07-09", "2031-05-31"]) for (const k of ["cash", "total"]) near(C.between(o, d, k).reduce((s, x) => s + x.amount, 0), find(d)[k] - o.days[0][k], d + k);
  const w = C.between(o, "2030-07-09", "cash").map((x) => [x.name, x.n]); assert.ok(w.some((x) => x[0] === "現在的卡費" && x[1] === 1)); assert.ok(w.some((x) => x[0] === "薪水" && x[1] === 4)); assert.ok(w.some((x) => x[0] === "保險")); assert.ok(!C.between(o, "2030-07-09", "total").some((x) => /卡費|投資/.test(x.name)));
  const fall = (a, z, k) => find(a)[k] - find(z)[k], bill = C.cardUsed(b, b.accounts[1]); assert.ok(bill > 0); near(fall("2030-04-01", "2030-04-02", "cash") - fall("2030-05-01", "2030-05-02", "cash"), bill + (310 - 60) / 30 - (310 - 60) / 31); assert.ok(Math.abs(fall("2030-04-01", "2030-04-02", "total") - fall("2030-05-01", "2030-05-02", "total")) < 2, "繳卡費不會讓總資產變少，兩個月都只少那一期分期"); assert.deepEqual(C.between(o, day, "cash"), []);
});
// 十二個月的紀錄：living 是計畫，real 是實際花的，lumps 是哪幾個月有大筆；之後 24 個月照計畫
const lived = (real, lumps = {}, more = {}) => { let have = 50000; const past = real.map((r, i) => { const plan = have + 30000 - 10000 + (lumps[i] || 0); have = plan + 10000 - r; return month(C.addMonth("2029-03", i), 30000, 10000, 0, { items: lumps[i] ? [{ n: "大筆" + i, a: lumps[i] }] : [], planned: plan, actual: have }); });
  return purse(have, { months: [...past, ...Array.from({ length: 25 }, (_, i) => month(C.addMonth("2029-03", real.length + i), 30000, 10000, 0, { items: i === 6 ? [{ n: "保險", a: -24000 }] : [] }))], now: "2030-03", ...more }); };
test("花費的預測：平常的往實際靠、越近的越重要；紀錄少就先相信計畫", () => {
  const day = "2030-03-01", g = (real, lumps) => C.spendModel(lived(real, lumps), day), flat = g(Array(12).fill(7000)); assert.ok(flat.level > 6950 && flat.level < 7400, flat.level); assert.ok(flat.sd < 700); assert.equal(flat.big, null); assert.ok(flat.proof.model < flat.proof.plan);
  const up = g([...Array(8).fill(6000), ...Array(4).fill(12000)]).level; assert.ok(up > 9500, "最近變多，比單純平均 8000 高：" + up); const wild = g([3000, 12000, 5000, 11000, 4000, 13000, 2500, 12500, 3500, 11500, 5000, 12000]); assert.ok(wild.noise > flat.noise * 2 && wild.level > 6500 && wild.level < 10500);
  const few = C.spendModel(lived([7000, 7000, 7000, 7000]), "2029-07-01"); assert.ok(few.level > flat.level && few.level < 8500); assert.equal(C.spendModel(lived([7000, 7000]), "2029-05-01"), null); assert.equal(C.spendModel({ ...lived([7000]), months: [] }, day), null);
  const b = lived([7000, 7000, 7000, -5000, 7000, 7000]); const m = C.spendModel(b, "2029-09-01"); assert.equal(m.segs.filter((s) => s.off).length, 1); assert.ok(m.level > 6900 && m.level < 8300, "多出一筆錢的月份不算");
});
test("花費的預測：大筆看多久一次、一次多少，扣掉已經排的；每個月一樣的不算", () => {
  const day = "2030-03-01", b = lived(Array(12).fill(10000), { 2: -20000, 6: -40000, 9: -12000 }), g = C.spendModel(b, day); assert.equal(g.big.hits, 3); near(g.big.planned, 2000); near(g.big.rate, 6000); near(g.big.often, 3 / 12);
  b.months.slice(0, 12).forEach((r) => r.items.push({ n: "學貸", a: -3000 }, { n: "分期 1", a: -900 })); assert.equal(C.spendModel(b, day).big.list.length, 3);
  const f = C.foresee(b, day), at = (m) => f.months.find((r) => r.month.startsWith(m)); near(at("2030-06").big, g.big.rate - 2000); near(at("2030-06").living, g.level + at("2030-06").big); assert.equal(at("2029-06").living, 10000); assert.equal(b.months.find((r) => r.month.startsWith("2030-06")).living, 10000, "原本的計畫不能被改到");
  const z = lived(Array(12).fill(7000), { 2: -20000 }); z.months.find((r) => r.month.startsWith("2030-08")).living = 0; z.months.find((r) => r.month.startsWith("2030-10")).living = 20000; const q = C.foresee(z, day), w = (m) => q.months.find((r) => r.month.startsWith(m)); assert.equal(w("2030-08").living, 0); near(w("2030-10").living - w("2030-10").big, 2 * (w("2030-06").living - w("2030-06").big));
  const e = C.spendModel(z, day), L = e.level; near(e.expect(10000), L); near(e.expect(8500), L, "改得比較接近實際：不變"); near(e.expect(3000), 3000, "改得比實際還少：照計畫"); near(e.expect(15000), L * 1.5); assert.equal(e.expect(0), 0);
  const more = C.spendModel(lived(Array(12).fill(13000)), day), M_ = more.level; assert.ok(M_ > 12500); near(more.expect(10000), M_); near(more.expect(12000), 12000); near(more.expect(20000), 20000); near(more.expect(5000), M_ / 2);
});
test("花費的預測：每一天、每個月底、範圍都對得上；把計畫改成預測的，數字幾乎不變", () => {
  const day = "2030-03-10", b = lived(Array(12).fill(7000), { 2: -20000, 6: -40000 }), f = C.foresee(b, day), o = C.outlook(f, day), p = C.project(f, day), find = (d) => o.days.find((x) => x.day === d); p.forEach((x) => near(find(C.dayOf(x.month, 31)).total, x.total, x.month));
  const why = C.between(o, "2031-01-31", "cash"); near(why.reduce((s, x) => s + x.amount, 0), find("2031-01-31").cash - o.days[0].cash); assert.ok(why.some((x) => x.kind === "big" && x.amount < 0) && why.some((x) => x.kind === "living" && x.amount < 0)); assert.ok(!C.between(C.outlook(b, day), "2031-01-31", "cash").some((x) => x.kind === "big"));
  const s = C.spread(f, day, p); s.forEach((x, i) => assert.ok(x.netLo < p[i].net && x.netHi > p[i].net, x.month)); assert.deepEqual(C.spread(f, day, p), s); const wide = (i) => s[i].netHi - s[i].netLo; assert.ok(wide(20) > wide(6) && wide(6) > wide(1));
  const level = C.spendModel(b, day).level, c = { ...b, months: b.months.map((r) => r.month > "2030-03-01" ? { ...r, living: level } : r) }, q = C.project(C.foresee(c, day), day); assert.ok(Math.abs(q[q.length - 1].net - p[p.length - 1].net) < 50);
});
test("花費的預測：開始對餘額以後看每次對出來的，大筆會分開，不算花費的那次不拿來算", () => {
  const b = lived([7000, 7000, 7000, 7000]), day = "2029-10-05", C1 = (d, from, gap, as_kind = "spend") => ({ day: d, from_day: from, gap, as_kind }); b.now = "2029-10";
  b.checks = [C1("2029-06-30", "2029-06-30", 0, "skip"), C1("2029-07-10", "2029-06-30", -2000), C1("2029-07-31", "2029-07-10", -5000), C1("2029-08-31", "2029-07-31", -9000, "skip"), C1("2029-09-30", "2029-08-31", -1000)]; b.moves = [{ day: "2029-09-12", kind: "spend", name: "相機", twd: 15000 }, { day: "2029-09-15", kind: "spend", name: "吃飯", twd: 2500 }, { day: "2029-09-20", kind: "spend", name: "機票", twd: 9000, plan: true }];
  const s = C.spendPast(b, day), late = s.segs.filter((x) => x.from >= "2029-07"); assert.equal(late.length, 2); near(late[0].spent, 7000); near(late[1].spent, 3500); near(late[1].plan, 10000); assert.deepEqual(s.big.map((x) => x.name), ["相機"]);
});
test("一句話：每月固定", () => {
  const f = say("電話費 599 每月 15 號"); assert.deepEqual([f.kind, f.name, f.amount, f.dom], ["fixed", "電話費", 599, 15]); const g = say("每個月房租1.2萬"); assert.deepEqual([g.kind, g.name, g.amount, g.dom], ["fixed", "房租", 12000, null]);
});
test("對餘額要問的：發薪日過了就先勾；計畫裡的大筆先不勾；記過的不再問", () => {
  const b = live({ now: "2030-04", pay_day: 5, months: [month("2030-03", 500, 0, 0, { items: [{ n: "學費", a: -90 }] }), month("2030-04", 600, 0, 0)] });
  assert.deepEqual(C.asks(b, "2030-04-08").map((x) => [x.name, x.day, x.amount, x.kind, x.on]), [["學費", "2030-03-31", 90, "spend", false], ["薪水", "2030-04-05", 600, "income", true]]);
  assert.equal(C.asks({ ...b, moves: [{ plan: true, name: "學費", kind: "spend", day: "2030-03-20" }] }, "2030-04-02").length, 0);
});
test("記成哪個月的結存：月底是這個月，月初是還沒記的上個月，月中不記", () => {
  const b = live({ months: [month("2030-03", 0, 0, 0), month("2030-04", 0, 0, 0)] });
  assert.equal(C.closing(b, "2030-03-25"), "2030-03"); assert.equal(C.closing(b, "2030-04-03"), "2030-03"); assert.equal(C.closing(b, "2030-04-12"), null);
  assert.equal(C.closing({ ...b, months: [month("2030-03", 0, 0, 0, { actual: 1 })] }, "2030-04-03"), null);
});

/* ---------- 計畫 ---------- */
const span = (from, n, f) => Array.from({ length: n }, (_, i) => f(C.addMonth(from, i), i));
test("計畫只留下變化：同一個數字只出現一次；每年同一個月的合成一條", () => {
  const rows = span("2030-01", 30, (m, i) => month(m, i < 4 ? 100 : 200, 50, 0, { items: m.endsWith("-07") ? [{ n: "學費", a: -30 }] : m === "2030-02" ? [{ n: "紅包", a: 5 }] : [] }));
  const c = C.changes(rows, "2030-01");
  assert.deepEqual(c.map((x) => x.month), ["2030-01", "2030-02", "2030-05", "2030-07"]);
  assert.deepEqual(c[0].lines.map((l) => [l.key, l.from, l.to, l.until]), [["salary", null, 100, "2030-04"], ["living", null, 50, null], ["invest", null, 0, null]]);
  assert.deepEqual(c[2].lines, [{ type: "set", key: "salary", month: "2030-05", from: 100, to: 200, until: null }]); assert.deepEqual(c[3].lines[0].months, ["2030-07", "2031-07"]);
});
test("改計畫：到下一次變化為止，或之後全部；固定下來的預估只加減改掉的部分", () => {
  const rows = span("2030-01", 6, (m, i) => month(m, i < 4 ? 100 : 200, 0, 0)); rows[0].planned = 500;
  assert.deepEqual(C.setFrom(rows, "salary", "2030-02", 120).map((x) => [x.month, x.salary]), [["2030-02-01", 120], ["2030-03-01", 120], ["2030-04-01", 120]]);
  assert.equal(C.setFrom(rows, "salary", "2030-02", 120, true).length, 5); near(C.setFrom(rows, "salary", "2030-01", 130)[0].planned, 530); assert.equal(C.setFrom(rows, "salary", "2030-02", 100).length, 0);
});
test("大筆：改名字、改月份、刪掉，別的項目不動", () => {
  const rows = span("2030-01", 14, (m) => month(m, 0, 0, 0, { items: [{ n: "別的", a: 1 }] })); const add = C.setEvent(rows, null, { name: "保險", amount: -9, months: C.yearly(rows, "2030-02") });
  assert.deepEqual(add.map((x) => x.month), ["2030-02-01", "2031-02-01"]); add.forEach((x) => Object.assign(rows.find((r) => r.month === x.month), x));
  const move = C.setEvent(rows, { name: "保險", amount: -9, months: ["2030-02", "2031-02"] }, { name: "車險", amount: -8, months: ["2030-03"] });
  assert.deepEqual(move.map((x) => [x.month, x.items.map((i) => i.n).join()]), [["2030-02-01", "別的"], ["2031-02-01", "別的"], ["2030-03-01", "別的,車險"]]);
  assert.deepEqual(C.extend(rows, 2).map((x) => x.month), ["2031-03-01", "2031-04-01"]); assert.deepEqual(C.extend(rows, 1)[0].items, []);
});

/* ---------- 打字 ---------- */
test("金額可以打算式", () => {
  for (const [s, v] of [["1,000-200", 800], ["100+20×3", 160], ["90÷4", 22.5], ["−5+10", 5], ["12+", 12], ["35,859", 35859], ["2*3*4", 24], ["10-2-3", 5]]) assert.equal(C.evalAmount(s), v, s);
  for (const s of ["", "a+1", "1++2", "5/0", "+"]) assert.equal(C.evalAmount(s), null, s);
});
test("中文數字", () => { for (const [s, v] of [["一百二", 120], ["三千五", 3500], ["兩萬五", 25000], ["十二", 12], ["一百零二", 102], ["兩千三百", 2300], ["五十", 50], ["一萬二千", 12000]]) assert.equal(C.cnNum(s), v, s); });
const A = (id, kind, name, currency = "TWD") => ({ id, kind, name, currency, amount: 100, card_limit: 1000 });
const ctx = { today: "2030-03-10", symbols: ["0050", "ABC"], accounts: [A("b1", "cash", "東方銀行"), A("b2", "cash", "西方"), A("c", "cash", "現金"), A("e", "cash", "悠遊錢包"), A("k1", "card", "東方卡"), A("k2", "card", "北方信用卡")], bank: "b1", payTo: "b2", spendFrom: null };
const say = (s, more) => { const r = C.parseWords(s, { ...ctx, ...more }); return Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)); };
test("一句話：花費", () => {
  assert.deepEqual(say("午餐 120"), { kind: "spend", amount: 120, day: "2030-03-10", name: "午餐", from_id: "c" });
  assert.deepEqual(say("昨天晚餐350東方卡"), { kind: "spend", amount: 350, day: "2030-03-09", name: "晚餐", from_id: "k1" });
  assert.deepEqual(say("用西方付 電費 1,280元 3/2"), { kind: "spend", amount: 1280, day: "2030-03-02", name: "電費", from_id: "b2" });
  assert.deepEqual(say("刷卡 加油 900"), { kind: "spend", amount: 900, day: "2030-03-10", name: "加油", from_id: "k1" });
  assert.equal(say("午餐一百二").amount, 120); assert.equal(say("午餐一百二").name, "午餐"); assert.equal(say("房租 1.2萬").amount, 12000); assert.equal(say("2杯咖啡 130").amount, 130);
  assert.equal(say("12/25 禮物 500").day, "2029-12-25"); assert.equal(say("午餐 120", { spendFrom: "k2" }).from_id, "k2"); assert.equal(say("午餐").amount, null); assert.equal(say("").kind, null);
  assert.equal(say("三明治 60").name, "三明治"); assert.equal(say("花生 50").name, "花生"); assert.equal(say("7-11 65").name, "7-11"); assert.equal(say("午餐 85+20").amount, 105); assert.equal(say("午餐 85+20").kind, "spend");
});
test("一句話：收入、轉帳、繳卡費、借錢", () => {
  assert.deepEqual(say("薪水 35000"), { kind: "income", amount: 35000, day: "2030-03-10", name: "薪水", to_id: "b2", plan: true });
  assert.deepEqual(say("收到 獎金 2萬 東方"), { kind: "income", amount: 20000, day: "2030-03-10", name: "獎金", to_id: "b1", plan: false });
  assert.deepEqual(say("東方轉西方 5000"), { kind: "move", amount: 5000, day: "2030-03-10", name: "", from_id: "b1", to_id: "b2" });
  assert.deepEqual(say("領3000"), { kind: "move", amount: 3000, day: "2030-03-10", name: "領錢", from_id: "b1", to_id: "c" });
  assert.deepEqual(say("悠遊錢包儲值 500"), { kind: "move", amount: 500, day: "2030-03-10", name: "儲值", from_id: "b1", to_id: "e" });
  assert.deepEqual(say("繳北方信用卡 1600"), { kind: "move", amount: 1600, day: "2030-03-10", name: "繳卡費", from_id: "b1", to_id: "k2", card: true });
  assert.deepEqual([say("轉帳 5000 到西方"), say("轉 5000 西方")].map((x) => [x.from_id, x.to_id]), [["b1", "b2"], ["b2", null]]); assert.equal(say("退款 300 東方卡").to_id, "k1"); assert.equal(say("借阿明 500").as, "lent");
  const a = say("小張欠我 500"), b = say("跟阿明借 200"); assert.deepEqual([a.kind, a.as, a.name, a.amount], ["item", "lent", "小張", 500]); assert.deepEqual([b.kind, b.as, b.name, b.amount], ["item", "owe", "阿明", 200]);
});
test("一句話：股票、股息、分期", () => {
  const t = say("買 0050 10股 95.4"); assert.deepEqual([t.kind, t.side, t.symbol, t.shares, t.price], ["trade", "buy", "0050", 10, 95.4]);
  const u = say("昨天賣abc 2張 共 9000"); assert.deepEqual([u.side, u.symbol, u.shares, u.total, u.day], ["sell", "ABC", 2000, 9000, "2030-03-09"]);
  const n = say("買進 2330 1股 1000"); assert.deepEqual([n.symbol, n.shares, n.price], ["2330", 1, 1000]);
  const d = say("0050 股息 812"); assert.deepEqual([d.kind, d.symbol, d.amount], ["dividend", "0050", 812]);
  const i = say("手機分期 35900 12期"); assert.deepEqual([i.kind, i.name, i.amount, i.periods], ["inst", "手機", 35900, 12]);
});

/* ---------- 沒對餘額的那幾天、準不準、補紀錄 ---------- */
// 上次對：2029-12-20，帳戶 50,000。之後每月薪水 30,000（5 號）、生活費 9,300、投資 0
const stale = (more = {}) => ({
  accounts: [{ id: "a", kind: "cash", currency: "TWD", amount: 50000 }, { id: "c", kind: "card", currency: "TWD", amount: 8000, card_limit: 10000, installment_left: 0, due_day: 28 }],
  items: [], trades: [], prices: {}, dividends: [], installments: [], fixed: [], moves: [], split: [], split_spent: [], annual_return: 0, floor: 0, pay_day: 5, pay_to: "a",
  months: [month("2029-12", 30000, 9300, 0), month("2030-01", 30000, 9300, 0), month("2030-02", 30000, 8400, 0), month("2030-03", 30000, 9300, 0), month("2030-04", 30000, 9000, 0)],
  checks: [{ id: "k", at: "2029-12-20T04:00:00Z", day: "2029-12-20", from_day: "2029-12-20", net: 48000, gap: 0, as_kind: "skip" }], worth: [{ day: "2029-12-20", cash: 48000, stock: 0, bank: 50000 }], ...more
});
const cashOn = (b, today, day) => C.outlook(b, today, day).days.find((x) => x.day === day).cash;

test("估到今天：今天剛對過、從來沒對過，都不動", () => {
  const b = stale(); assert.equal(C.carry(b, "2029-12-20", null), b);
  const n = stale({ checks: [] }); assert.equal(C.carry(n, "2030-01-10", null), n);
});
test("估到今天：扣平常花的和到期的卡費，發薪日過了就加薪水", () => {
  const b = C.carry(stale(), "2030-01-10", null), est = b.est;
  assert.equal(est.from, "2029-12-20"); assert.equal(est.days, 21);
  assert.deepEqual(est.lines.map((x) => [x.kind, x.day, Math.round(x.amount)]).sort((x, y) => x[1] < y[1] ? -1 : 1), [["card", "2029-12-28", -2000], ["pay", "2030-01-05", 30000]]);
  near(est.spend, 21 * 300); const t = C.totals(b); near(t.cash, 50000 - 2000 + 30000 - 21 * 300, "cash"); near(t.card, 0, "card");
});
test("估到今天：幾天沒對，之後同一天的預測還是一樣", () => {
  const want = cashOn(stale(), "2029-12-20", "2030-03-31");
  for (const d of ["2029-12-23", "2029-12-31", "2030-01-04", "2030-01-06", "2030-01-31", "2030-02-10"]) near(cashOn(C.carry(stale(), d, null), d, "2030-03-31"), want, d);
});
test("估到今天：記過的不會再估一次", () => {
  const pay = { id: "m", day: "2030-01-05", kind: "income", name: "薪水", amount: 30000, twd: 30000, to_amount: null, from_id: null, to_id: "a", plan: true, ref: null, created_at: "2030-01-05T04:00:00Z" };
  const b = stale({ moves: [pay] }); b.accounts[0].amount = 80000;
  const c = C.carry(b, "2030-01-10", null); assert.equal(c.est.lines.some((x) => x.kind === "pay"), false); near(C.totals(c).cash, C.totals(C.carry(stale(), "2030-01-10", null)).cash);
});
test("估到今天：月曆把估的標出來，還能花多少也扣掉", () => {
  const b = C.carry(stale(), "2030-01-10", null), day = C.calendar(b, "2030-01-10", "2030-01").days["2030-01-05"];
  const x = day.find((e) => e.kind === "pay"); assert.equal(x.guess, true); assert.equal(x.of, undefined);
  const g = C.budget(b, "2030-01-10"); near(g.spent.guess, 9 * 300); near(g.left, 9300 - 2700); near(g.now, 6600 / 22);
});
test("準不準：一直很準就收窄，常常超出就放寬，沒有紀錄是 1", () => {
  const S = (day, said, wide, real) => ({ day, made: day, ahead: 30, said, wide, real }), many = (off) => Array.from({ length: 12 }, (_, i) => S("2030-" + String(i + 1).padStart(2, "0") + "-20", 10000, 1000, 10000 + off));
  assert.equal(C.tune({}), 1); assert.equal(C.tune({ scores: [] }), 1);
  assert.ok(C.tune({ scores: many(100) }) < .8); assert.ok(C.tune({ scores: many(3000) }) > 2); assert.ok(C.tune({ scores: many(1e6) }) <= 2.5); assert.ok(C.tune({ scores: many(0) }) >= .6);
});
test("補月底餘額：列出沒有的月份；月底發薪的看發薪前一天；補了就是那個月的結存", () => {
  const b = stale({ months: [month("2029-08", 30000, 9000, 0), month("2029-09", 30000, 9000, 0, { actual: 40000, planned: 39000 }), month("2029-10", 30000, 9000, 0), month("2029-11", 30000, 9000, 0), month("2029-12", 30000, 9300, 0)] });
  assert.deepEqual(C.blanks(b, "2030-01-10"), [{ month: "2029-08", day: "2029-08-31", pay: false }, { month: "2029-10", day: "2029-10-31", pay: false }, { month: "2029-11", day: "2029-11-30", pay: false }]);
  assert.deepEqual(C.blanks({ ...b, pay_day: 31 }, "2030-01-10").map((x) => [x.day, x.pay]), [["2029-08-30", true], ["2029-10-30", true], ["2029-11-29", true]]);
  const r = C.fill(b, { "2029-10": 60000 }); assert.equal(r.length, 1); assert.deepEqual([r[0].month, r[0].actual], ["2029-10-01", 60000]); near(r[0].planned, 40000 + 30000 - 9000);
});
test("補日子：每年的一起改，別的項目不動", () => {
  const it = (n, a) => ({ n, a }), ms = Array.from({ length: 25 }, (_, k) => month(C.addMonth("2030-03", k), 1, 1, 0, { items: [...(k % 12 ? [] : [it("保險", -500)]), ...(k ? [] : [it("旅行", -900)])] }));
  const list = C.undated(ms, "2030-01"); assert.deepEqual(list.map((x) => [x.name, x.months.length]), [["保險", 3], ["旅行", 1]]);
  const out = C.setDays(ms, [{ line: list[0], day: 12 }, { line: list[1], day: 20 }]); assert.deepEqual(out.map((r) => r.month).sort(), ["2030-03-01", "2031-03-01", "2032-03-01"]);
  const mar = out.find((r) => r.month === "2030-03-01").items; assert.equal(mar.find((i) => i.n === "保險").d, 12); assert.equal(mar.find((i) => i.n === "旅行").d, 20); assert.equal(C.undated(out, "2030-01").length, 0);
});
test("一句話：對餘額", () => {
  const ctx = { today: "2030-03-10", bank: "b1", accounts: [{ id: "b1", kind: "cash", name: "東方銀行", currency: "TWD" }, { id: "b2", kind: "cash", name: "西方銀行", currency: "TWD" }, { id: "w", kind: "cash", name: "現金", currency: "TWD" }, { id: "k", kind: "card", name: "東方信用卡", currency: "TWD" }] }, say_ = (t, more) => C.parseWords(t, { ...ctx, ...more });
  const L = (t) => { const r = say_(t); return r.kind === "balance" ? r.list.map((x) => [x.id, x.amount]) : r.kind; };
  assert.deepEqual(L("東方 35200 現金 800"), [["b1", 35200], ["w", 800]]); assert.deepEqual(L("銀行 1.2萬"), [["b1", 12000]]); assert.deepEqual(L("現金剩 800"), [["w", 800]]); assert.deepEqual(L("東方信用卡 5,000"), [["k", 5000]]);
  for (const t of ["120 現金", "午餐 120 現金", "現金 120 午餐", "昨天 現金 300"]) assert.equal(L(t), "spend", t);
  assert.equal(L("領 3000"), "move"); assert.equal(say_("現金 800", { flat: true }).kind, "spend");
});

/* ---------- 月初、月中、月底 ---------- */
const plain = (items, more = {}) => stale({ months: ["2029-12", "2030-01", "2030-02", "2030-03", "2030-04"].map((m) => month(m, 0, 0, 0, { items: items[m] || [] })), accounts: [{ id: "a", kind: "cash", currency: "TWD", amount: 50000 }], ...more });
const firstDrop = (b, today, end = "2030-04-30") => { const d = C.outlook(b, today, end).days, i = d.findIndex((x, k) => k && x.cash < d[k - 1].cash - .5); return i < 0 ? null : d[i].day; };
test("大概的日子：月初、月中、月底各算在第一天，沒選的先當月初", () => {
  const on = (i) => firstDrop(plain({ "2030-03": [{ n: "保險", a: -500, ...i }] }), "2029-12-20");
  assert.deepEqual([on({ d: 1, w: 1 }), on({ d: 11, w: 2 }), on({ d: 21, w: 3 }), on({}), on({ d: 17 })], ["2030-03-01", "2030-03-11", "2030-03-21", "2030-03-01", "2030-03-17"]);
  assert.equal(firstDrop(plain({ "2029-12": [{ n: "保險", a: -500 }] }), "2029-12-20"), "2029-12-21", "這個月沒選的，明天就先扣");
  const inc = C.outlook(plain({ "2030-03": [{ n: "獎金", a: 500 }] }), "2029-12-20", "2030-04-30").days; assert.equal(inc.find((x) => x.cash > 50000).day, "2030-03-31", "會進來的還是算月底");
});
test("大概的日子：那段時間裡算今天，過完才當作付了；問的時候過完才先勾", () => {
  const b = plain({ "2030-01": [{ n: "保險", a: -500, d: 11, w: 2 }] }), on = (day) => ({ due: C.itemDue(b, day, "2030-01", { n: "保險", a: -500, d: 11, w: 2 }), est: (C.carry(b, day, null).est || { lines: [] }).lines.filter((x) => x.kind === "item").map((x) => x.day), ask: C.asks(b, day).filter((x) => x.name === "保險").map((x) => [x.day, x.on]) });
  assert.deepEqual(on("2030-01-05"), { due: "2030-01-11", est: [], ask: [] });
  assert.deepEqual(on("2030-01-15"), { due: "2030-01-15", est: [], ask: [["2030-01-15", false]] });
  assert.deepEqual(on("2030-01-25"), { due: "2030-01-25", est: ["2030-01-20"], ask: [["2030-01-20", true]] });
  assert.equal(C.itemDue({ ...b, checks: [{ ...b.checks[0], at: "2030-01-22T04:00:00Z", day: "2030-01-22" }] }, "2030-01-25", "2030-01", { n: "保險", a: -500, d: 11, w: 2 }), false, "過完以後對過餘額，就算付了");
});
test("大概的日子：改計畫、補日子都留著 w；換成確定的一天就拿掉", () => {
  const ms = Array.from({ length: 14 }, (_, k) => month(C.addMonth("2030-03", k), 1, 1, 0, { items: k % 12 ? [] : [{ n: "保險", a: -500 }] })), item = (l, m) => l.find((r) => r.month === m + "-01").items[0];
  const out = C.setDays(ms, [{ line: C.undated(ms, "2030-01")[0], part: 2 }]); assert.deepEqual([item(out, "2030-03"), item(out, "2031-03")], [{ n: "保險", a: -500, d: 11, w: 2 }, { n: "保險", a: -500, d: 11, w: 2 }]);
  const next = ms.map((r) => out.find((x) => x.month === r.month) || r), line = C.changes(next, "2030-01").flatMap((x) => x.lines).find((x) => x.name === "保險"); assert.equal(line.part, 2); assert.equal(line.months.length, 2);
  const exact = C.setEvent(next, line, { ...line, day: 17, part: null }); assert.deepEqual(item(exact, "2030-03"), { n: "保險", a: -500, d: 17 }); assert.equal(C.undated(next, "2030-01").length, 0);
});

/* ---------- 分帳：我先付的、還款 ---------- */
const split = (more) => ({ group_id: "g", day: "2029-12-22", currency: "TWD", name: "晚餐", at: "2029-12-22T12:00:00Z", back: false, amount: 250, paid: 1000, ...more });
test("分帳：我先付的從帳戶扣掉，別人欠我的不算少；自己的份抵平常的花費", () => {
  const none = C.carry(stale(), "2029-12-25", null), b = C.carry(stale({ split_spent: [split()] }), "2029-12-25", null);
  near(C.totals(b).cash, C.totals(none).cash - 1000 + 250, "付了 1000，其中 250 本來就算在平常的花費裡");
  near(b.est.at["2029-12-25"].net, none.est.at["2029-12-25"].net + 750 - 1000 + 250); near(C.spentIn(stale({ split_spent: [split()] }), "2029-12-21", "2029-12-25").split, 250);
  const mine = C.carry(stale({ split_spent: [split({ paid: 0 })] }), "2029-12-25", null); near(C.totals(mine).cash, C.totals(none).cash + 250, "別人先付的，帳戶還沒少");
});
test("分帳：對餘額當天、那之後記的才算；以前的、關掉的群組不算；當天就會更新", () => {
  const now = "2029-12-20", late = split({ day: now, at: "2029-12-20T10:00:00Z" }), early = split({ day: now, at: "2029-12-20T01:00:00Z" });
  near(C.totals(C.carry(stale({ split_spent: [late] }), now, null)).cash, 50000 - 1000); const b = stale({ split_spent: [early] }); assert.equal(C.carry(b, now, null), b);
  const off = stale({ split_spent: [split()], split_off: ["g"] }); near(C.totals(C.carry(off, "2029-12-25", null)).cash, C.totals(C.carry(stale(), "2029-12-25", null)).cash);
  assert.equal(C.carry(stale({ split_spent: [late] }), now, null).est.days, 0);
});
test("分帳：自己也記過同一筆就不會扣兩次；還款照進出加減", () => {
  const mv = (twd, more) => ({ id: "m", kind: "spend", name: "晚餐", twd, amount: twd, day: "2029-12-22", from_id: "a", created_at: "2029-12-22T13:00:00Z", plan: false, ...more }), cash = (x) => C.totals(C.carry(stale(x), "2029-12-25", null)).cash;
  // 記帳時帳戶已經扣掉 1000，所以估的那邊不用再扣
  near(cash({ split_spent: [split()], moves: [mv(1000)] }), cash({}) + 250); near(C.spentIn(stale({ split_spent: [split()], moves: [mv(1000)] }), "2029-12-21", "2029-12-25").total, 250);
  near(cash({ split_spent: [split()], moves: [mv(250)] }), cash({}) - 750 + 250, "只記了自己的份"); near(cash({ split_spent: [split()], moves: [mv(400)] }), cash({}) - 1000 + 250 + 400, "金額不一樣，是另一筆");
  const both = stale({ split_spent: [split()], moves: [mv(1000)] }); near(C.since(both), -250, "對餘額的時候，兩邊都記的只差自己的份"); near(C.since(stale({ split_spent: [split()] })), 0);
  near(C.since(stale({ split_spent: [split({ back: true, amount: 0, paid: -600, name: "還款" })], moves: [{ ...mv(600), kind: "income", from_id: null, to_id: "a" }] })), 0, "收到的還款也記過");
  near(cash({ split_spent: [split({ back: true, amount: 0, paid: 600, name: "還款" })] }), cash({}) - 600); near(cash({ split_spent: [split({ back: true, amount: 0, paid: -600, name: "還款" })] }), cash({}) + 600);
});

/* ---------- 定期定額 ---------- */
// 每個月 6 號和 16 號，遇到週末順延；每次都買到不超過 budget 的整數股
const monday = (d) => { const k = new Date(d + "T12:00:00Z").getUTCDay(); return k === 6 ? C.addDays(d, 2) : k === 0 ? C.addDays(d, 1) : d; };
const sip = (from, n, doms = [6, 16], budget = 5000, price = (i) => 90 + i * 1.7) => { const out = []; let i = 0; for (let k = 0; k < n; k++) for (const x of doms) { const p = Math.round(price(i++) * 100) / 100, s = Math.floor(budget / p), d = monday(C.dayOf(C.addMonth(from, k), x)); out.push(buy(d, "0050", s, p, C.tradeTotal("TW", "buy", s, p))); } return out; };
test("定期定額：找得出每個月固定的日子和一次買多少；亂買的、賣掉的不算", () => {
  const t = [...sip("2030-01", 6), buy("2030-02-09", "0050", 30, 95, 2851), buy("2030-05-22", "0050", 11, 101, 1112), buy("2030-05-07", "2330", 1, 600, 601)];
  const r = C.regulars({ trades: t }, "2030-07-03"); assert.deepEqual(r.map((x) => [x.symbol, x.dom, x.budget]), [["0050", 6, 5000], ["0050", 16, 5000]]);
  assert.equal(C.regulars({ trades: t.filter((x) => x.symbol === "2330") }, "2030-07-03").length, 0); assert.equal(C.regulars({ trades: [] }, "2030-07-03").length, 0);
  assert.deepEqual(C.regulars({ trades: sip("2030-01", 3) }, "2030-07-03"), [], "停了兩個月以上就不再猜");
  const miss = sip("2030-01", 6).filter((_, i) => i !== 6); assert.equal(C.regulars({ trades: miss }, "2030-07-03").length, 2, "漏一次還是認得出來");
});
test("定期定額：到了那天才列出來，股數照那天的收盤價；記了、跳過了就不再問", () => {
  const b = { trades: sip("2030-01", 6), prices: { "0050": { price: 120, price_date: "2030-07-18" } }, closes: [{ symbol: "0050", day: "2030-07-08", price: 100 }], skips: [] };
  assert.equal(new Date("2030-07-06T12:00:00Z").getUTCDay(), 6); assert.deepEqual(C.buysDue(b, "2030-07-07"), []);
  const [x] = C.buysDue(b, "2030-07-08"); assert.deepEqual([x.key, x.day, x.shares, x.price, x.rough], ["0050 2030-07-06", "2030-07-08", 50, 100, false]); near(x.total, C.tradeTotal("TW", "buy", 50, 100));
  assert.deepEqual(C.buysDue({ ...b, closes: [] }, "2030-07-08"), [], "當天還沒有收盤價就先不列"); assert.deepEqual(C.buysDue({ ...b, closes: [] }, "2030-07-09").map((y) => [y.shares, y.rough]), [[41, true]]);
  assert.deepEqual(C.buysDue(b, "2030-07-18").map((y) => y.day), ["2030-07-08", "2030-07-16"]); assert.deepEqual(C.buysDue({ ...b, skips: ["0050 2030-07-06"] }, "2030-07-18").map((y) => y.day), ["2030-07-16"]);
  assert.deepEqual(C.buysDue({ ...b, trades: [...b.trades, buy("2030-07-09", "0050", 49, 101, 4950)] }, "2030-07-18").map((y) => y.day), ["2030-07-16"]); assert.deepEqual(C.buysDue(b, "2030-08-06"), [], "太久以前的不問");
});
test("定期定額：還沒記的先從帳戶估掉，算進股票；記下來以後數字接得上", () => {
  const b = stale({ trades: sip("2029-07", 6), prices: { "0050": { price: 100, price_date: "2030-01-08" } }, closes: [{ symbol: "0050", day: "2030-01-07", price: 100 }], months: stale().months.map((r) => ({ ...r, invest: 10000 })) });
  const c = C.carry(b, "2030-01-10", null), x = c.est.lines.filter((l) => l.kind === "invest" && l.day > "2030-01"); assert.deepEqual(x.map((l) => [l.day, Math.round(l.amount)]), [["2030-01-07", -Math.round(C.tradeTotal("TW", "buy", 50, 100))]]);
  const real = { ...b, trades: [...b.trades, { ...buy("2030-01-07", "0050", 50, 100, C.tradeTotal("TW", "buy", 50, 100)), created_at: "2030-01-10T04:00:00Z" }], accounts: b.accounts.map((a) => a.id === "a" ? { ...a, amount: a.amount - C.tradeTotal("TW", "buy", 50, 100) } : a) };
  near(C.totals(C.carry(real, "2030-01-10", null)).cash, C.totals(c).cash); near(cashOn(C.carry(real, "2030-01-10", null), "2030-01-10", "2030-03-31"), cashOn(c, "2030-01-10", "2030-03-31"));
});

/* ---------- 為什麼變了 ---------- */
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 2, `${msg || ""} ${a} != ${b}`);   // 存起來的數字四捨五入過
const ahead = (book, day) => ({ book, ...C.outlook(book, day) });
const at0 = "2029-12-20", snap = (b, day = at0) => ({ day, at: day + "T05:00:00Z", parts: JSON.parse(JSON.stringify(C.recipe(ahead(C.carry(b, day, null), day)))) });
const why = (b, was, today, day) => { const w = C.moved(ahead(C.carry({ ...b, was }, today, null), today), day, today); if (w) close(w.lines.reduce((s, x) => s + x.amount, 0), w.now - w.was, day); return w; };
const planned = () => stale({ months: stale().months.map((r) => ({ ...r, invest: 1000, items: r.month === "2030-02-01" ? [{ n: "保險", a: -6000, d: 9 }] : r.month === "2030-03-01" ? [{ n: "旅行", a: -9000 }] : [] })), fixed: [{ id: "f", name: "電話", amount: 500, day: 12, start_month: "2029-01-01", end_month: null, account_id: null, in_living: true }] });
test("為什麼變了：什麼都沒改、也沒記的時候，沒有差別", () => {
  const b = planned(), was = snap(b);
  for (const t of ["2029-12-21", "2029-12-27", "2030-01-02", "2030-01-04"]) for (const d of ["2030-01-31", "2030-02-20", "2030-04-30"]) assert.deepEqual(why(b, was, t, d).lines, [], t + " " + d);
  assert.equal(why(b, null, "2029-12-27", "2030-01-31"), null); assert.equal(why(b, was, "2029-12-27", "2029-12-27"), null); assert.equal(why(b, was, "2029-12-27", "2031-12-31"), null);
});
test("為什麼變了：改到別的月、拿掉、新加的、改金額，都說得出名字", () => {
  const b = planned(), was = snap(b), edit = (fn) => ({ ...b, months: b.months.map((r) => ({ ...r, items: fn(r.month.slice(0, 7), r.items) })) }), said = (x, d = "2030-03-01") => why(x, was, "2029-12-27", d).lines.map((l) => [l.kind, l.name, Math.round(l.amount), l.day]);
  const later = edit((m, i) => m === "2030-02" ? [] : m === "2030-04" ? [{ n: "保險", a: -6000, d: 9 }] : i); assert.deepEqual(said(later), [["moved", "保險", 6000, "2030-04-09"]]); assert.deepEqual(said(later, "2030-04-30"), []);
  assert.deepEqual(said(edit((m, i) => m === "2030-02" ? [] : i)), [["gone", "保險", 6000, undefined]]); assert.deepEqual(said(edit((m, i) => m === "2030-01" ? [{ n: "冷氣", a: -20000, d: 8 }] : i)), [["new", "冷氣", -20000, "2030-01-08"]]);
  assert.deepEqual(said(edit((m, i) => m === "2030-02" ? [{ n: "保險", a: -7000, d: 9 }] : i)), [["change", "保險", -1000, undefined]]); assert.deepEqual(said(edit((m, i) => m === "2030-03" ? [{ n: "旅行", a: -9000, d: 21, w: 3 }] : i)), [["moved", "旅行", 9000, "2030-03-21"]]);
  assert.deepEqual(said(edit((m, i) => m === "2030-01" ? [{ n: "旅行", a: -9000, d: 3 }] : m === "2030-03" ? [] : i), "2030-02-20"), [["early", "旅行", -9000, "2030-01-03"]]);
});
test("為什麼變了：多花的、薪水變多、之後的花費、對完餘額", () => {
  const b = planned(), was = snap(b), T = "2029-12-27", d = "2030-02-28", at1 = "2029-12-26T04:00:00Z";
  const spent = (n) => why({ ...b, accounts: b.accounts.map((a) => a.id === "a" ? { ...a, amount: a.amount - n } : a), moves: [{ id: "x", kind: "spend", name: "聚餐", twd: n, amount: n, day: "2029-12-25", from_id: "a", created_at: at1, plan: false }] }, was, T, d).lines;
  assert.deepEqual(spent(2800).map((x) => x.kind), ["spent"]); close(spent(2800)[0].amount, -2800 + 7 * (9300 - 500) / 31, "估的七天花費裡已經有一部分"); close(spent(4000)[0].amount, -4000, "很大一筆的不算在平常裡"); assert.deepEqual(spent(1500), [], "花得沒有比估的多");
  const gift = { ...b, accounts: b.accounts.map((a) => a.id === "a" ? { ...a, amount: a.amount + 800 } : a), moves: [{ id: "y", kind: "income", name: "紅包", twd: 800, amount: 800, day: "2029-12-25", to_id: "a", created_at: at1, plan: false }] }; assert.deepEqual(why(gift, was, T, d).lines, [{ kind: "income", amount: 800 }]);
  const raise = { ...b, months: b.months.map((r) => r.month >= "2030-01" ? { ...r, salary: 31000 } : r) }; assert.deepEqual(why(raise, was, T, d).lines.map((x) => [x.kind, x.name, x.amount, x.more]), [["change", "薪水", 2000, true]]);
  const thrift = { ...b, months: b.months.map((r) => r.month === "2030-01-01" ? { ...r, living: 6200 } : r) }, th = why(thrift, was, T, d).lines; assert.deepEqual(th.map((x) => x.kind), ["rate"]); close(th[0].amount, 3100);
  // 對完餘額：少了 5000，沒有別的名字，就是花得比估的多
  const check = { ...b, accounts: b.accounts.map((a) => a.id === "a" ? { ...a, amount: 43000 } : a), checks: [...b.checks, { id: "k2", at: "2029-12-26T04:00:00Z", day: "2029-12-26", from_day: at0, net: 41000, gap: -7000, as_kind: "spend" }] }, c = why(check, was, T, d).lines; assert.deepEqual(c.map((x) => x.kind), ["spent"]); close(c[0].amount, -7000 + 6 * (9300 - 500) / 31);
});
test("為什麼變了：發薪日和付保險那天過了、對過餘額，不會說它們不見了", () => {
  const b = planned(), was = snap(b, "2030-01-04"), T = "2030-02-12", d = "2030-04-30";
  const c = { ...b, accounts: b.accounts.map((a) => a.id === "a" ? { ...a, amount: 90000 } : { ...a, amount: 10000 }), checks: [...b.checks, { id: "k2", at: "2030-02-11T04:00:00Z", day: "2030-02-11", from_day: at0, net: 1, gap: 0, as_kind: "skip" }], months: b.months.map((r) => r.month === "2030-01-01" ? { ...r, actual: 80000, planned: 79000 } : r) };
  const w = why(c, was, T, d); assert.ok(!w.lines.some((x) => ["薪水", "保險"].includes(x.name)), JSON.stringify(w.lines));
});
