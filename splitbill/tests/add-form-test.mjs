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
