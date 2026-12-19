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
test("試算：少花不會超過生活費，多投資從存款移到股票，一次花掉只扣一次", () => {
  const b = live({ accounts: [{ id: "a", kind: "cash", currency: "TWD", amount: 1000 }], months: [month("2030-03", 0, 0, 0), month("2030-04", 0, 100, 0), month("2030-05", 0, 20, 0)], annual_return: 0 });
  const p = C.project(b, "2030-03-31"), q = C.project(b, "2030-03-31", { save: 50, invest: 10, spend: 200 });
  near(q[2].net - p[2].net, 50 + 20 - 20 - 200); near(q[2].stock, 20);
});
test("每天的餘額：照日期加減，生活費平均扣，沒有日期的算月底，卡費到繳款日才扣", () => {
  const b = live({ accounts: [{ id: "a", kind: "cash", currency: "TWD", amount: 1000 }, { id: "c", kind: "card", name: "卡", currency: "TWD", amount: 100, card_limit: 1000, installment_left: 0, due_day: 2 }], pay_day: 31, invest_day: 3,
    months: [month("2030-03", 500, 310, 40, { actual: 1 }), month("2030-04", 500, 300, 40, { items: [{ n: "保險", a: -300 }] })], worth: [{ day: "2030-03-10", cash: 1, stock: 0, bank: 700 }, { day: "2030-03-12", cash: 1, stock: 0, bank: 800 }, { day: "2030-03-20", cash: 1, stock: 0, bank: 999 }] });
  const at = C.balances(b, "2030-03-20", "2030-04"), is = (d, v) => near(at[d], v);
  assert.equal(at["2030-03-09"], undefined); is("2030-03-11", 700); is("2030-03-19", 800); is("2030-03-20", 1000); is("2030-03-21", 990); is("2030-03-30", 900); is("2030-03-31", 890 + 500);
  is("2030-04-01", 1380); is("2030-04-02", 1370 - 900); is("2030-04-03", 460 - 40); is("2030-04-29", 420 - 260); is("2030-04-30", 150 + 500 - 300);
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

test("樹狀圖：面積照金額、不重疊、剛好填滿", () => {
  const r = C.treemap([60, 25, 10, 4, 1].map((value) => ({ value })), 300, 200);
  r.forEach((x) => near(x.w * x.h, x.value / 100 * 60000)); near(r.reduce((a, x) => a + x.w * x.h, 0), 60000);
  r.forEach((a, i) => { assert.ok(a.x >= -1e-6 && a.y >= -1e-6 && a.x + a.w <= 300.001 && a.y + a.h <= 200.001); r.slice(i + 1).forEach((b) => assert.ok(a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6, "重疊")); });
  assert.deepEqual(C.treemap([], 1, 1), []);
});
