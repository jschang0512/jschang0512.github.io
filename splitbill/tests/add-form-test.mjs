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
