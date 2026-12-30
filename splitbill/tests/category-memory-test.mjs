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
vm.runInContext(["category-words.js", "category-more.js", "currencies.js"].map(f => fs.readFileSync(dir + f, "utf8")).join("\n") + "\nthis.pick = pickCategory; this.memory = buildCatMemory; this.base = guessCategoryKey; this.fold = catFold;", ctx);
const { pick, memory, base, fold } = ctx;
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
test("the second list: dishes, chains and sights in several languages, and a thing beats the place it was bought at", () => {
  const want = { food: ["打拋豬飯", "부대찌개", "串カツ田中", "酸菜魚", "藏壽司"], drink: ["珍煮丹", "ミスド", "楊枝甘露"], ticket: ["晴空塔", "teamLab", "夾娃娃"], shopping: ["唐吉訶德", "衛生紙", "宜得利"],
    car: ["ENEOS", "大阪城 停車費", "タクシー代"], hotel: ["東横イン", "Dormy Inn"], transit: ["自由席", "悠遊卡加值"], flight: ["行李加購", "tigerair"], network: ["airalo"], medical: ["薬局"], bills: ["ChatGPT"], general: ["行李寄放", "剪髮"] };
  for(const [cat, names] of Object.entries(want)) for(const n of names) assert.equal(pick(n, null), cat, n);
});
test("simplified and Japanese characters are read like the usual ones", () => {
  assert.equal(fold("鶏鸡雞舗铺"), "雞雞雞鋪鋪"); assert.equal(fold(fold("郷台遊")), fold("郷台遊"));
  for(const n of ["鸡排", "焼鶏", "牛肉面", "水饺", "烧腊"]) assert.equal(pick(n, null), "food", n);
  assert.equal(pick("藍鯨老舗", memory([], past([["藍鯨老鋪", "ticket"]]))), "ticket", "the same shop written another way");
});
test("one wrong character in a long shop name is still that shop", () => {
  const m = memory([], past([["綠野仙蹤號", "drink"], ["極光號", "ticket"]]));
  assert.equal(pick("綠野仙綜號", m), "drink"); assert.equal(pick("綠野仙人掌", m), "general"); assert.equal(pick("極星號", m), "general", "short names have to match");
});
test("a fee for something counts as that thing, a fee alone is general", () => {
  assert.equal(pick("演唱會手續費", null), "ticket"); assert.equal(pick("機票 代墊", null), "flight"); assert.equal(pick("手續費", null), "general");
});
test("a shop nobody recorded before follows the habit of the group, when there is one", () => {
  const odd = ["藍鯨七號", "極光屋頂", "呼嚕呼嚕", "北極星", "銀河九號"], m = memory([], past(odd.map(n => [n, "food"])));
  assert.equal(m.habit, "food"); assert.equal(pick("紫水晶號", m), "food");
  for(const n of ["紫水晶號"]) assert.equal(pick(n, m, null, true), "general", "not while typing");
  for(const n of ["", "120", "ㄘㄞˋㄉ", "東京", "第一天", "號", "🎈"]) assert.equal(pick(n, m), "general", "not a shop name: " + n);
  assert.equal(pick("紫水晶號", m, [{ name: "停車費", price: 50 }]), "car", "the items come first"); assert.equal(pick("紅包", m), "general", "known to be general");
  assert.equal(memory([], past(odd.slice(0, 4).map(n => [n, "food"]))).habit, "", "four names are not a habit");
  assert.equal(memory([], past(odd.map((n, i) => [n, i % 2 ? "food" : "ticket"]))).habit, "", "mixed");
  assert.equal(memory([], past(["牛肉麵", "拉麵", "壽司", "水餃", "炒飯", "薯條"].map(n => [n, "food"]))).habit, "", "names the list knows say nothing about unknown ones");
  const fixed = memory(taught({ "甜甜圈星球人": "ticket", "藍鯨八號店": "ticket", "黑洞洞": "general" }), past(odd.map(n => [n, "food"])));
  assert.equal(fixed.habit, "", "corrections count three times");
});
test("pages that show old records use the first list only, so they agree with each other", () => {
  assert.equal(base("打拋"), "general"); assert.equal(pick("打拋", null), "food");
});
test("the second list has no repeats, no empty entries and no unknown categories", () => {
  const seen = new Map(), more = w.SB_CATEGORY_MORE;
  for(const part of ["things", "shops"]) for(const [cat, lines] of Object.entries(more[part])) { assert.ok(w.CATEGORY_MAP[cat], cat); for(const x of lines.join("|").split("|")) { assert.ok(x.trim(), "empty in " + cat); assert.ok(!seen.has(x), x + " twice: " + seen.get(x) + ", " + cat); seen.set(x, cat); } }
  const a = [...more.same]; assert.equal(a.length % 2, 0); const from = new Set(a.filter((_, i) => !(i % 2))); assert.equal(from.size, a.length / 2); a.forEach((c, i) => { if(i % 2) assert.ok(!from.has(c), "chain at " + c); });
});
