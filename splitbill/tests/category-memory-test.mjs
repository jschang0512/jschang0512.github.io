// The category follows how the group sorted things before (all shop names here are made up).
// Run: node --test splitbill/tests/category-memory-test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("..", import.meta.url));
const w = { addEventListener(){}, sbIcon: k => k };
const ctx = { window: w, console, t: k => k, sbIcon: k => k, navigator: {}, setTimeout(){}, fetch: () => Promise.reject(new Error("no network")),
  localStorage: { getItem: () => null, setItem(){} }, document: { addEventListener(){}, documentElement: {}, querySelectorAll: () => [], getElementById: () => null } };
vm.createContext(ctx);
vm.runInContext(["category-words.js", "currencies.js"].map(f => fs.readFileSync(dir + f, "utf8")).join("\n") + "\nthis.pick = pickCategory; this.memory = buildCatMemory;", ctx);
const { pick, memory } = ctx;
const taught = o => Object.entries(o).map(([keyword, category]) => ({ keyword, category }));
const past = list => list.map(([description, category]) => ({ description, category }));

test("without a memory it is the word list", () => {
  assert.equal(pick("牛肉麵", null), "food"); assert.equal(pick("藍鯨七號", null), "general"); assert.equal(pick("", null), "general"); assert.equal(pick(null, null), "general");
});
test("a name somebody corrected is always sorted that way, also when it was corrected to general", () => {
  const m = memory(taught({ "藍鯨七號": "ticket", "牛肉麵": "general" }), []);
  assert.equal(pick("藍鯨七號", m), "ticket"); assert.equal(pick(" 藍鯨七號 ", m), "ticket"); assert.equal(pick("牛肉麵", m), "general");
});
test("a known shop with something behind it: the thing wins, otherwise the shop", () => {
  const m = memory(taught({ "藍鯨七號": "food", "北極光": "general" }), []);
  assert.equal(pick("藍鯨七號 停車費", m), "car"); assert.equal(pick("藍鯨七號 第二次", m), "food"); assert.equal(pick("藍鯨七號公園店", m), "food");
  assert.equal(pick("北極光 牛肉麵", m), "food", "corrected to general counts for the same name only");
});
test("a short English name inside another word does not count", () => {
  const m = memory(taught({ "zorb": "ticket" }), []);
  assert.equal(pick("zorb 兩張", m), "ticket"); assert.equal(pick("zorbex", m), "general");
});
test("recorded before is enough, nobody has to correct anything", () => {
  const m = memory([], past([["藍鯨七號", "food"], ["藍鯨七號", "general"], ["綠野仙蹤號 (Green)", "drink"]]));
  assert.equal(pick("藍鯨七號", m), "food", "general does not count"); assert.equal(pick("藍鯨七號（信義）", m), "food"); assert.equal(pick("藍鯨七號信義店", m), "food"); assert.equal(pick("綠野仙蹤號 - 站前店", m), "drink");
});
test("the word list is stronger than old records, which were sorted by an older list", () => {
  assert.equal(pick("水費", memory([], past([["水費", "drink"], ["水費", "drink"]]))), "bills");
});
test("no clear majority: general", () => {
  assert.equal(pick("藍鯨七號", memory([], past([["藍鯨七號", "food"], ["藍鯨七號", "ticket"]]))), "general");
});
test("a place or a day at the start is not a shop", () => {
  const m = memory([], past([["日本 租車", "car"], ["第一天 啊哈", "food"], ["福岡 嘩啦", "ticket"]]));
  assert.equal(pick("日本 借款", m), "general"); assert.equal(pick("第一天 呼嚕", m), "general"); assert.equal(pick("福岡 呼嚕", m), "general");
});
test("marks hidden in a description do not matter", () => {
  assert.equal(pick("藍鯨七號", memory([], past([["藍鯨七號 [recurring:1234-5678]", "food"]]))), "food");
});
test("a receipt from an unknown shop: the kind most of the money went to", () => {
  const items = [{ name: "拿鐵", price: 120, qty: 1 }, { name: "牛肉麵", price: 180, qty: 2 }, { name: "xyzzy", price: 9000, qty: 1 }];
  assert.equal(pick("藍鯨七號", null, items), "food"); assert.equal(pick("藍鯨七號", memory(taught({ "藍鯨七號": "ticket" }), []), items), "ticket"); assert.equal(pick("", null, items), "food");
  assert.equal(pick("藍鯨七號", null, [{ name: "xyzzy", price: 10 }]), "general"); assert.equal(pick("藍鯨七號", null, [null, {}]), "general");
});
test("only categories that exist; quick with thousands of records", () => {
  const m = memory(taught({ "藍鯨七號": "nonsense" }), past([["藍鯨八號", "nonsense"]]));
  assert.equal(pick("藍鯨七號", m), "general"); assert.equal(pick("藍鯨八號", m), "general");
  const t0 = performance.now(), big = memory([], past(Array.from({ length: 5000 }, (_, i) => ["店家" + i + "號館", i % 2 ? "food" : "drink"])));
  for(let i = 0; i < 30; i++) pick("藍鯨" + i + "號", big);
  assert.ok(performance.now() - t0 < 1500, "took " + Math.round(performance.now() - t0) + " ms");
});
