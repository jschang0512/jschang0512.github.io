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
