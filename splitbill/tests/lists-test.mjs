// Every record is read (not the first 1000), dates are written one way, and notices from one person in a row are one entry.
// Run: node --test splitbill/tests/lists-test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = f => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const shared = read("shared-ui.js");
const cut = (a, b) => { const s = shared.slice(shared.indexOf(a), shared.indexOf(b)); assert.ok(s.length > 50, a); return s; };
const { sbAll } = new Function("window", cut("const SB_ROWS = 1000;", "window.sbAll = sbAll;") + "\nreturn { sbAll };")({});
const dayIn = (lang, now) => new Function("sbDpLang", "Date", cut("function sbDpParse(s){", "function sbDpIso(d)") + cut("function sbDay(v, how){", "window.sbDay = sbDay;") + "\nreturn sbDay;")(
  () => lang, class extends Date { constructor(...a){ super(...(a.length ? a : [now])); } });

// a made-up table that answers like the database: at most 1000 rows at a time
function table(n, opt = {}){
  const all = Array.from({ length: n }, (_, i) => ({ id: "r" + String(i).padStart(5, "0") })), log = [];
  return { log, make: () => {
    const q = { from: 0, to: 999, order(c){ q.by = c; return q; }, range(a, b){ q.from = a; q.to = b; return q; },
      then(ok, no){ log.push([q.from, q.by]); const r = opt.failAt === log.length ? { data: null, error: { message: "x" } } : { data: opt.ignoreRange ? all.slice(0, 1000) : all.slice(q.from, Math.min(q.to + 1, q.from + 1000)), error: null }; return Promise.resolve(r).then(ok, no); } };
    return q;
  } };
}
test("up to 999 rows: one question", async () => {
  const t = table(999), r = await sbAll(t.make);
  assert.equal(r.data.length, 999); assert.deepEqual(t.log, [[0, "id"]]);
});
test("2300 rows: all of them, in order, none twice", async () => {
  const t = table(2300), r = await sbAll(t.make);
  assert.equal(r.error, null); assert.equal(r.data.length, 2300); assert.equal(new Set(r.data.map(x => x.id)).size, 2300);
  assert.equal(r.data[2299].id, "r02299"); assert.deepEqual(t.log.map(x => x[0]), [0, 1000, 2000]);
});
test("exactly 1000 rows: asks once more and stops", async () => { const t = table(1000); assert.equal((await sbAll(t.make)).data.length, 1000); assert.equal(t.log.length, 2); });
test("one part fails: no half answer", async () => { const r = await sbAll(table(2300, { failAt: 2 }).make); assert.ok(r.error); assert.equal(r.data, null); });
test("an answer that ignores the page does not go on for ever", async () => { const t = table(1500, { ignoreRange: true }); assert.equal((await sbAll(t.make)).data.length, 1000); assert.equal(t.log.length, 2); });
test("the saved copy is read page by page too, and a missing page means no saved copy", async () => {
  const t = table(1200), peek = q => Promise.resolve({ data: Array.from({ length: q.from ? 200 : 1000 }, (_, i) => ({ id: "s" + (q.from + i) })), at: q.from ? 5 : 9 });
  const r = await sbAll(t.make).saved(peek);
  assert.equal(r.data.length, 1200); assert.equal(r.at, 5); assert.equal(t.log.length, 0);
  assert.equal(await sbAll(t.make).saved(q => Promise.resolve(q.from ? null : { data: Array.from({ length: 1000 }, (_, i) => ({ id: i })), at: 1 })), null);
});
test("every list that is used for sums is read to the end", () => {
  for(const f of ["app.js", "summary.js", "add-form.js", "shared-ui.js", "recap.js"]){
    const s = read(f);
    for(const m of s.matchAll(/from\("(expenses|repayments)"\)\s*\.select\(/g)){
      const before = s.slice(Math.max(0, m.index - 90), m.index), after = s.slice(m.index, m.index + 330);
      assert.ok(/sbAll\(/.test(before) || /\.(limit|maybeSingle|single|in)\(/.test(after), f + ": " + after.slice(0, 120));
    }
  }
});

test("a date: day and weekday; the year only when it is not this year", () => {
  const now = "2027-01-01T10:00:00", zh = dayIn("zh-TW", now);
  assert.equal(zh("2027-01-01"), "1/1（週五）"); assert.equal(zh("2026-12-30"), "2026/12/30（週三）");
  assert.equal(zh("2026-12-30", "noYear"), "12/30（週三）"); assert.equal(zh("2027-02-03", "short"), "2/3"); assert.equal(zh("2026-12-30", "short"), "2026/12/30");
  assert.equal(zh(""), ""); assert.equal(zh(null), ""); assert.equal(zh("soon"), "soon");
  assert.equal(dayIn("ja", now)("2027-01-01"), "1/1(金)"); assert.equal(dayIn("en", now)("2027-01-01"), "Fri, 1/1");
});

const box = { self: {} };
new Function("self", read("notif-text.js"))(box.self);
const { splitbillNotifGroups: groups, splitbillNotifMerged: merged, splitbillNotifText: textOf } = box.self;
let seq = 0;
const note = (type, params, at = "2026-12-30T12:00:00") => ({ id: "n" + (++seq), type, params, created_at: at });
const add = (actor, desc, share, o = {}, at) => note("expenses_insert", { actor, desc, share, amount: share * 2, currency: "TWD", ...o }, at);
test("three records by one person in a row are one entry", () => {
  const g = groups([add("阿明", "晚餐", 600), add("阿明", "計程車", 260), add("阿明", "電影", 1000), add("佩佩", "早餐", 80)]);
  assert.deepEqual(g.map(x => x.length), [3, 1]);
  const zh = merged(g[0], "zh-Hant");
  assert.equal(zh.title, "阿明記了 3 筆支出"); assert.equal(zh.body, "你共分攤 NT$1,860"); assert.equal(zh.names, "晚餐、計程車、電影");
  assert.equal(merged(g[0], "en").title, "阿明 added 3 expenses"); assert.match(merged(g[0], "ja").title, /3 件/);
});
test("somebody else in between, another day, an edit or a repayment: not merged", () => {
  assert.equal(groups([add("阿明", "a", 1), add("佩佩", "b", 1), add("阿明", "c", 1)]).length, 3);
  assert.equal(groups([add("阿明", "a", 1), add("阿明", "b", 1, {}, "2026-12-29T12:00:00")]).length, 2);
  assert.equal(groups([add("阿明", "a", 1), note("expenses_update", { actor: "阿明", desc: "b" }), add("阿明", "c", 1)]).length, 3);
  const rep = () => note("repayments_insert", { actor: "阿明", from: "阿明", to: "小張", role: "to", amount: 5, currency: "TWD" });
  assert.equal(groups([rep(), rep()]).length, 2);
  assert.equal(groups([{ id: 1, type: "expenses_insert", params: null, created_at: "2026-12-30T12:00:00" }, { id: 2, type: "expenses_insert", params: null, created_at: "2026-12-30T12:00:00" }]).length, 2);
});
test("two currencies are added up separately; no share, no sum", () => {
  assert.equal(merged([add("阿明", "a", 100), add("阿明", "b", 500, { currency: "JPY" }), add("阿明", "c", 20)], "zh-Hant").body, "你共分攤 NT$120、¥500");
  assert.equal(merged([add("阿明", "a", 0), add("阿明", "b", 0)], "zh-Hant").body, "");
});
test("fixed costs recorded in one night are one entry", () => {
  const g = groups([note("recurring_generated", { desc: "房租", share: 5000, currency: "TWD" }), note("recurring_generated", { desc: "網路費", share: 300, currency: "TWD" })]);
  assert.equal(g.length, 1); assert.equal(merged(g[0], "zh-Hant").title, "2 筆固定支出已自動記錄"); assert.equal(merged(g[0], "zh-Hant").body, "你共分攤 NT$5,300");
});
test("dates inside a notice are written the same way", () => {
  const y = new Date().getFullYear();
  assert.match(textOf("repayment_disputed", { to: "佩佩", date: y + "-03-05", amount: 5, currency: "TWD" }, "zh-Hant").body, /^3\/5 /);
  assert.match(textOf("repayment_disputed", { to: "佩佩", date: (y - 1) + "-03-05", amount: 5, currency: "TWD" }, "zh-Hant").body, new RegExp("^" + (y - 1) + "/3/5 "));
});

test("the error log leaves out page animations that were skipped, and keeps real errors", () => {
  const re = new Function("return " + /const NOISE = (\/.*\/i);/.exec(read("error-log.js"))[1])();
  for(const s of ["Skipping view transition because document visibility state has become hidden.", "InvalidStateError: Skipping view transition because skipTransition() was called.", "Transition was skipped", "AbortError: Skipping view transition", "Failed to fetch"]) assert.ok(re.test(s), s);
  for(const s of ["TypeError: Cannot read properties of null (reading 'id')", "ReferenceError: sbDay is not defined"]) assert.ok(!re.test(s), s);
});
