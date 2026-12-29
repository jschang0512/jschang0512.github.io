// 記一筆面板（add-form.js）：金額欄的算式解析。
// node --test splitbill/tests/add-form-test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../add-form.js", import.meta.url), "utf8");
const ctx = { window: {}, document: { addEventListener(){} }, console, Promise, setTimeout, clearTimeout };
ctx.window.matchMedia = () => ({ matches: false });
ctx.matchMedia = ctx.window.matchMedia;
vm.createContext(ctx);
vm.runInContext(src, ctx);
const parse = ctx.window.sbAddForm._parseAmt;

test("plain numbers", () => {
  assert.equal(parse("1200").v, 1200);
  assert.equal(parse("1,200").v, 1200);
  assert.equal(parse("12.5").v, 12.5);
  assert.equal(parse("").empty, true);
  assert.equal(parse("1200").expr, null);
});

test("sums and full-width characters", () => {
  assert.equal(parse("120+60").v, 180);
  assert.equal(parse("120+60").expr, "120+60");
  assert.equal(parse("（300－20）÷2").v, 140);
  assert.equal(parse("１２０＋６０").v, 180);
  assert.equal(parse("3x150").v, 450);
});

test("bad input is not a number", () => {
  assert.ok(Number.isNaN(parse("abc").v));
  assert.ok(Number.isNaN(parse("1+").v));
  assert.ok(Number.isNaN(parse("(1+2").v));
});

// 編輯舊支出（v1053）：從每人份額的算式拆回本金、個人自付、服務費
const calc = ctx.window.sbAddForm._parseShareCalc;
test("share notes split back into base, own items and fee", () => {
  let c = calc("平分267+自付200[120+80]+服務費47", 514);
  assert.equal(c.kind, "equal"); assert.equal(c.base, 267); assert.equal(c.add, 200); assert.equal(c.addCalc, "120+80"); assert.equal(c.tax, 47); assert.equal(c.taxLabel, "服務費");
  c = calc("自訂410[280+130]+稅金41", 451);
  assert.equal(c.kind, "custom"); assert.equal(c.base, 410); assert.equal(c.baseCalc, "280+130"); assert.equal(c.tax, 41); assert.equal(c.taxLabel, "稅金");
  c = calc("比例2份500+稅額50", 550);
  assert.equal(c.kind, "ratio"); assert.equal(c.weight, 2); assert.equal(c.base, 500); assert.equal(c.tax, 50);
  c = calc("自付180[120+60]", 180);
  assert.equal(c.kind, "addonOnly"); assert.equal(c.add, 180);
  c = calc("", 620);
  assert.equal(c.kind, "plain"); assert.equal(c.base, 620); assert.equal(c.tax, 0);
  c = calc("300+20", 320);
  assert.equal(c.kind, "plain"); assert.equal(c.base, 320); assert.equal(c.baseCalc, "300+20");
  c = calc("平分12.5+稅額1.25", 13.75);
  assert.equal(c.base, 12.5); assert.equal(c.tax, 1.25);
});

// 有小數的幣別：每個人的份加起來要剛好等於總額（10.50 三個人分以前會變成 11）
test("cents add up to the total", async () => {
  const { computeEqualSplitShares, computeRatioSplitShares } = await import(new URL("../expense-form-shared.js", import.meta.url));
  const sum = (r) => Math.round([].concat(r.shares || r).reduce((a, x) => a + x.amount, 0) * 100) / 100;
  for(const total of [10.5, 10, 0.05, 99.99]) for(const ids of [["a", "b"], ["a", "b", "c"]]){
    const r = computeEqualSplitShares({ subtotal: total, taxAmount: 0, taxSplitMode: "ratio", participantIds: ids, payerIds: ["a"], addonAmounts: {}, addonCalcs: {}, taxLabel: "稅額", decimals: 2 });
    assert.equal(sum(r), total, total + " / " + ids.length);
  }
  const w = computeRatioSplitShares({ subtotal: 10.5, taxAmount: 0, taxSplitMode: "ratio", rows: [{ member_id: "a", weight: 1 }, { member_id: "b", weight: 2 }], payerIds: ["a"], addonAmounts: {}, addonCalcs: {}, taxLabel: "稅額", decimals: 2 });
  assert.equal(sum(w), 10.5);
  // 整數幣別照舊：零頭給付錢的人
  const i = computeEqualSplitShares({ subtotal: 100, taxAmount: 0, taxSplitMode: "ratio", participantIds: ["a", "b", "c"], payerIds: ["a"], addonAmounts: {}, addonCalcs: {}, taxLabel: "稅額" });
  assert.equal(sum(i), 100); assert.ok([].concat(i.shares || i).every(x => Number.isInteger(x.amount)));
});

// 抵銷只通知一次：資料庫存的中文要跟 notif-text.js 一樣（v1073）
test("an offset has its own words in three languages", () => {
  const src = readFileSync(new URL("../notif-text.js", import.meta.url), "utf8"), c = { self: {}, window: {}, console };
  vm.createContext(c); vm.runInContext(src, c);
  const f = c.self.splitbillNotifText || c.window.splitbillNotifText || c.splitbillNotifText;
  const p = { role: "offset", actor: "阿明", other: "阿明", amount: 300, currency: "TWD" };
  const zh = f("repayments_insert", p, "zh-Hant");
  assert.equal(zh.title, "阿明抵銷了一筆帳"); assert.equal(zh.body, "你和阿明互欠的部分各少 NT$300，不用轉帳");
  for(const l of ["ja", "en"]){ const x = f("repayments_insert", p, l); assert.ok(!/[{}?]/.test(x.title + x.body) && x.title !== zh.title && x.body.includes("300"), l); }
  const sql = readFileSync(new URL("../scripts/2026-12-recurring-daily.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("抵銷了一筆帳") && sql.includes("互欠的部分各少") && sql.includes("，不用轉帳"));
});
