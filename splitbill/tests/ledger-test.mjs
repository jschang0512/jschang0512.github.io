// 帳務核心計算的自動測試：分攤、每筆支出的債務配對、誰欠誰（含還款沖銷、多還、
// 欠款起算日）、逐幣別的兩人結餘。只測不碰畫面的純計算，不需要瀏覽器或網路。
//   node splitbill/tests/ledger-test.mjs
// GitHub Actions（.github/workflows/splitbill-tests.yml）在每次 push 動到 splitbill/ 時也會跑。
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..");

// ---- 把 currencies.js 載進一個假的瀏覽器環境 ----
function loadCurrencies(){
  const store = new Map([["splitbill_live_rates_to_twd", JSON.stringify({ rates: {}, fetchedAt: Date.now() })]]);
  const noop = () => {};
  const el = () => ({ addEventListener: noop, classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, style: {}, setAttribute: noop, appendChild: noop, querySelector: () => null, querySelectorAll: () => [] });
  const ctx = {
    console, Date, Math, JSON, Intl, Number, String, Object, Array, Set, Map, Promise, setTimeout, clearTimeout,
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    navigator: { language: "zh-TW", onLine: true, userAgent: "node" },
    location: { href: "http://localhost/splitbill/", search: "", pathname: "/splitbill/" },
    document: { addEventListener: noop, removeEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, documentElement: el(), body: el(), readyState: "complete" },
    fetch: () => new Promise(noop),
    addEventListener: noop, removeEventListener: noop, matchMedia: () => ({ matches: false, addEventListener: noop }),
    t: k => k, getLang: () => "zh"
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(join(dir, "currencies.js"), "utf8"), ctx, { filename: "currencies.js" });
  return ctx;
}
const C = loadCurrencies();
// expense-form-shared.js 是瀏覽器用的 ES module（splitbill/package.json 沒標 type:module），用 data: URL 匯入免得 Node 先試 CommonJS 再印警告
const F = await import("data:text/javascript;base64," + readFileSync(join(dir, "expense-form-shared.js")).toString("base64"));

// ---- 小工具 ----
const plain = v => JSON.parse(JSON.stringify(v));   // 跨 vm 的物件比對前先轉成一般物件
const sum = arr => arr.reduce((s, x) => s + Number(x.amount), 0);
let seq = 0;
const exp = (date, payers, shares, extra = {}) => ({
  id: "e" + (++seq), expense_date: date, created_at: date + "T12:00:" + String(seq % 60).padStart(2, "0") + ".000Z",
  amount: Object.values(payers).reduce((a, b) => a + b, 0), currency: "TWD",
  payers: Object.entries(payers).map(([member_id, amount]) => ({ member_id, amount })),
  shares: Object.entries(shares).map(([member_id, amount]) => ({ member_id, amount })),
  ...extra
});
const rep = (date, from, to, amount, extra = {}) => ({ id: "r" + (++seq), from_member: from, to_member: to, amount, payment_date: date, created_at: date + "T18:00:" + String(seq % 60).padStart(2, "0") + ".000Z", currency: "TWD", ...extra });
const owed = (m, cred, debt) => (m[cred] && m[cred][debt]) || 0;

// ================= 均分 =================
test("均分：整除時每人一樣", () => {
  const s = F.computeEqualSplitShares({ subtotal: 900, taxAmount: 0, taxSplitMode: "ratio", participantIds: ["a", "b", "c"], payerIds: ["a"], addonAmounts: {} });
  assert.deepEqual(s.map(x => x.amount), [300, 300, 300]);
});

test("均分：餘數分給沒付錢的人，加總等於總額", () => {
  for(let i = 0; i < 50; i++){   // 餘數分配有亂數，多跑幾次
    const s = F.computeEqualSplitShares({ subtotal: 100, taxAmount: 0, taxSplitMode: "ratio", participantIds: ["a", "b", "c"], payerIds: ["a"], addonAmounts: {} });
    assert.equal(sum(s), 100);
    const byId = Object.fromEntries(s.map(x => [x.member_id, x.amount]));
    assert.equal(byId.a, 33, "付錢的人不拿餘數");
  }
});

test("均分：個人加點另外算，沒被勾進分攤的人也要記到他的加點", () => {
  const s = F.computeEqualSplitShares({ subtotal: 1000, taxAmount: 0, taxSplitMode: "ratio", participantIds: ["a", "b"], payerIds: ["a"], addonAmounts: { a: 200, c: 100 } });
  const byId = Object.fromEntries(s.map(x => [x.member_id, x.amount]));
  assert.deepEqual(byId, { a: 550, b: 350, c: 100 });
  assert.equal(sum(s), 1000);
});

test("均分＋稅：依比例或平分，稅加總都剛好", () => {
  for(const mode of ["ratio", "equal"]){
    const s = F.computeEqualSplitShares({ subtotal: 1000, taxAmount: 101, taxSplitMode: mode, participantIds: ["a", "b", "c"], payerIds: ["a"], addonAmounts: { b: 100 } });
    assert.equal(sum(s), 1101, mode);
  }
});

test("均分：只有一個人", () => {
  const s = F.computeEqualSplitShares({ subtotal: 777, taxAmount: 0, taxSplitMode: "ratio", participantIds: ["a"], payerIds: ["a"], addonAmounts: {} });
  assert.deepEqual(plain(s), [{ member_id: "a", amount: 777 }]);
});

// ================= 自訂分攤 =================
test("自訂：沒有稅原樣回傳", () => {
  const rows = [{ member_id: "a", amount: 120 }, { member_id: "b", amount: 80, calc: "50+30" }];
  assert.deepEqual(plain(F.computeCustomSplitShares({ subtotal: 200, taxAmount: 0, taxSplitMode: "ratio", rows })), rows);
});

test("自訂＋稅：依比例或平分，加總都等於含稅總額", () => {
  const rows = [{ member_id: "a", amount: 333 }, { member_id: "b", amount: 333 }, { member_id: "c", amount: 334 }];
  for(const mode of ["ratio", "equal"]){
    const s = F.computeCustomSplitShares({ subtotal: 1000, taxAmount: 100, taxSplitMode: mode, rows });
    assert.equal(sum(s), 1100, mode);
  }
});

// ================= 每筆支出的債務 =================
test("一人付錢：其他人各欠他自己的份", () => {
  const d = plain(C.computeExpenseDebts(exp("2026-01-01", { a: 900 }, { a: 300, b: 300, c: 300 })));
  assert.deepEqual(d, { a: { b: 300, c: 300 } });
});

test("多人付錢：債務人優先還給收最多的人，總額守恆", () => {
  const e = exp("2026-01-01", { a: 700, b: 300 }, { a: 250, b: 250, c: 250, d: 250 });
  const d = plain(C.computeExpenseDebts(e));
  const total = Object.values(d).flatMap(o => Object.values(o)).reduce((s, v) => s + v, 0);
  assert.equal(total, 500);  // a 淨收 450、b 淨收 50，c、d 各欠 250
  assert.equal(Object.values(d.a || {}).reduce((s, v) => s + v, 0), 450);
  assert.equal(Object.values(d.b || {}).reduce((s, v) => s + v, 0), 50);
});

test("自己付自己吃：沒有債務", () => {
  assert.deepEqual(plain(C.computeExpenseDebts(exp("2026-01-01", { a: 500 }, { a: 500 }))), {});
});

test("付款或分攤是 0 或負數的列會被忽略", () => {
  const e = exp("2026-01-01", { a: 300, b: 0 }, { a: 100, b: 200, c: -5 });
  assert.deepEqual(plain(C.computeExpenseDebts(e)), { a: { b: 200 } });
});

// ================= 誰欠誰（時間軸）=================
test("還款沖銷欠款，還清就消失", () => {
  const m = C.buildDebtMatrix([exp("2026-01-01", { a: 1000 }, { a: 500, b: 500 })], [rep("2026-01-05", "b", "a", 500)]);
  assert.equal(owed(m, "a", "b"), 0);
});

test("部分還款：剩下的還在，起算日不變", () => {
  const m = C.buildDebtMatrix([exp("2026-01-01", { a: 1000 }, { a: 500, b: 500 })], [rep("2026-01-05", "b", "a", 200)]);
  assert.equal(owed(m, "a", "b"), 300);
  assert.equal(m.__since.a.b, "2026-01-01");
});

test("多還的錢反過來變成對方欠", () => {
  const m = C.buildDebtMatrix([exp("2026-01-01", { a: 1000 }, { a: 500, b: 500 })], [rep("2026-01-05", "b", "a", 700)]);
  assert.equal(owed(m, "a", "b"), 0);
  assert.equal(owed(m, "b", "a"), 200);
  assert.equal(m.__since.b.a, "2026-01-05");
});

test("先還款、後來才發生的支出不會被拿去抵（照時間順序）", () => {
  const m = C.buildDebtMatrix(
    [exp("2026-03-01", { a: 1000 }, { a: 500, b: 500 })],
    [rep("2026-01-01", "b", "a", 300)]
  );
  assert.equal(owed(m, "b", "a"), 300, "提早多還的錢留著");
  assert.equal(owed(m, "a", "b"), 500, "之後的新欠款另外列");
});

test("還清後再欠：起算日從新的那筆開始", () => {
  const m = C.buildDebtMatrix(
    [exp("2026-01-01", { a: 200 }, { a: 100, b: 100 }), exp("2026-02-01", { a: 400 }, { a: 200, b: 200 })],
    [rep("2026-01-10", "b", "a", 100)]
  );
  assert.equal(owed(m, "a", "b"), 200);
  assert.equal(m.__since.a.b, "2026-02-01");
});

test("輸入順序不影響結果", () => {
  const es = [exp("2026-01-01", { a: 900 }, { a: 300, b: 300, c: 300 }), exp("2026-01-03", { b: 600 }, { a: 200, b: 200, c: 200 }), exp("2026-01-07", { c: 300 }, { b: 150, c: 150 })];
  const rs = [rep("2026-01-04", "c", "a", 100), rep("2026-01-08", "a", "b", 50)];
  const m1 = plain(C.buildDebtMatrix(es, rs));
  const m2 = plain(C.buildDebtMatrix(es.slice().reverse(), rs.slice().reverse()));
  assert.deepEqual(m2, m1);
});

test("每個人的淨額：別人欠他的減掉他欠別人的，全員加總為 0", () => {
  const names = ["a", "b", "c", "d"];
  let r = 12345;   // 固定種子的亂數，每次跑都一樣
  const rnd = n => (r = (r * 1103515245 + 12345) % 2147483648) % n;
  const es = [], rs = [];
  for(let i = 0; i < 80; i++){
    const day = `2026-${String(1 + rnd(12)).padStart(2, "0")}-${String(1 + rnd(28)).padStart(2, "0")}`;
    const payer = names[rnd(4)];
    const people = names.filter(() => rnd(2)).concat(payer).filter((v, k, a) => a.indexOf(v) === k);
    const each = 10 * (1 + rnd(50));
    es.push(exp(day, { [payer]: each * people.length }, Object.fromEntries(people.map(p => [p, each]))));
    if(rnd(3) === 0){ const f = names[rnd(4)], t = names[rnd(4)]; if(f !== t) rs.push(rep(day, f, t, 10 * (1 + rnd(30)))); }
  }
  const m = C.buildDebtMatrix(es, rs);
  // 用最原始的方法算每人淨額：付的 − 該負擔的 + 還出去的 − 收到的
  const expect = Object.fromEntries(names.map(n => [n, 0]));
  es.forEach(e => { e.payers.forEach(p => expect[p.member_id] += p.amount); e.shares.forEach(s => expect[s.member_id] -= s.amount); });
  rs.forEach(x => { expect[x.from_member] += x.amount; expect[x.to_member] -= x.amount; });
  names.forEach(n => {
    let net = 0;
    Object.keys(m).forEach(c => Object.keys(m[c]).forEach(d => { if(c === n) net += m[c][d]; if(d === n) net -= m[c][d]; }));
    assert.ok(Math.abs(net - expect[n]) < 0.01, `${n}: ${net} vs ${expect[n]}`);
  });
  const all = names.reduce((s, n) => s + expect[n], 0);
  assert.ok(Math.abs(all) < 0.01);
});

test("自己還自己、0 元還款、沒有對象的還款都被忽略", () => {
  const m = C.buildDebtMatrix([exp("2026-01-01", { a: 1000 }, { a: 500, b: 500 })],
    [rep("2026-01-02", "a", "a", 100), rep("2026-01-02", "b", "a", 0), rep("2026-01-02", "b", null, 100)]);
  assert.equal(owed(m, "a", "b"), 500);
});

test("小數金額（美金）不會留下 0.01 的尾巴", () => {
  const e = exp("2026-01-01", { a: 10.5 }, { a: 3.5, b: 3.5, c: 3.5 }, { currency: "USD" });
  const m = C.buildDebtMatrix([e], [rep("2026-01-02", "b", "a", 3.5, { currency: "USD" }), rep("2026-01-02", "c", "a", 3.5, { currency: "USD" })]);
  assert.deepEqual(plain(m), { a: {} });
});

// ================= 兩人之間逐幣別 =================
test("兩人結餘分幣別列出，不會跨幣別合併", () => {
  const es = [
    exp("2026-01-01", { a: 1000 }, { a: 500, b: 500 }),
    exp("2026-01-02", { b: 3000 }, { a: 1500, b: 1500 }, { currency: "JPY" })
  ];
  const r = plain(C.computePairNetBalanceByCurrency("a", "b", es, [rep("2026-01-03", "b", "a", 100)]));
  assert.deepEqual(r, { TWD: { owesYou: 400, youOwe: 0 }, JPY: { owesYou: 0, youOwe: 1500 } });
});

test("沒有幣別的舊資料當作 TWD", () => {
  const e = exp("2026-01-01", { a: 1000 }, { a: 500, b: 500 }); delete e.currency;
  assert.deepEqual(plain(C.computePairNetBalanceByCurrency("a", "b", [e], [])), { TWD: { owesYou: 500, youOwe: 0 } });
});

// ================= 幣別小數與顯示 =================
test("各幣別的小數位數", () => {
  assert.equal(C.getCurrencyDecimals("TWD"), 0);
  assert.equal(C.getCurrencyDecimals("JPY"), 0);
  assert.equal(C.getCurrencyDecimals("USD"), 2);
});

test("金額顯示：0、負的極小值、兩位小數", () => {
  assert.equal(C.formatAmt(0), "0");
  assert.equal(C.formatAmt(-0.0001), "0");
  assert.equal(C.formatAmt(null), "0");
  assert.equal(C.formatAmt(1234.5), "1,234.5");
  assert.equal(C.formatAmt(1234.567), "1,234.57");
});
