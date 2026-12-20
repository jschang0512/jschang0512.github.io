// 節日的日子：前兩天換上裝飾、當天、後一天收起來；新年和春節照自己的日子。
// node --test splitbill/tests/holiday-test.mjs
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import vm from "node:vm";
const src = fs.readFileSync(new URL("../holiday.js", import.meta.url), "utf8");

// 假裝今天是 iso 那天打開網頁
function open(iso, query = ""){
  const attrs = {}, store = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }; };
  class Day extends Date { constructor(...a){ super(...(a.length ? a : [iso + "T10:00:00"])); } static now(){ return new Date(iso + "T10:00:00").getTime(); } }
  const root = { setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; } }, window = {};
  vm.runInNewContext(src, { window, Date: Day, URLSearchParams, location: { search: query }, localStorage: store(), sessionStorage: store(), document: { documentElement: root, readyState: "loading", addEventListener(){} } });
  return { dressed: attrs["data-holiday"] || null, today: window.splitbillHolidayToday(), state: window.splitbillHolidayState(new Date(iso + "T10:00:00")), on: window.splitbillHolidayState };
}
const plus = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

test("一天的節日：前兩天倒數也換上裝飾，後一天還在，再後一天收起來", () => {
  for(const [id, day] of [["valentine", "2028-02-14"], ["lantern", "2027-02-20"], ["dragonboat", "2027-06-09"], ["qixi", "2027-08-08"], ["midautumn", "2027-09-15"], ["halloween", "2027-10-31"]]){
    const at = (n) => open(plus(day, n)); assert.deepEqual([-2, -1, 0, 1].map((n) => at(n).dressed), [id, id, id, id], id);
    assert.deepEqual([-2, -1, 0, 1].map((n) => at(n).state.days), [2, 1, 0, 0], id); assert.deepEqual([-2, -1, 0, 1].map((n) => at(n).today), [null, null, id, null], id + " 派派只在當天說");
    assert.equal(at(-3).dressed, null, id); assert.deepEqual([at(-3).state.id, at(-3).state.days, at(-3).state.on], [id, 3, false]); assert.equal(at(2).dressed, null, id);
  }
});
test("聖誕節：12/22 到 12/26", () => {
  assert.deepEqual([20, 21, 22, 23, 24, 25, 26, 27].map((d) => open("2026-12-" + d).dressed), [null, null, "christmas", "christmas", "christmas", "christmas", "christmas", null]);
  assert.deepEqual([20, 22, 23, 24, 25, 26].map((d) => open("2026-12-" + d).state.days), [4, 2, 1, 0, 0, 0]); assert.equal(open("2026-12-27").state.id, "newyear");
});
test("新年和春節的日子不變", () => {
  assert.deepEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"].map((d) => open(d).dressed), [null, "newyear", "newyear", null]);
  assert.deepEqual(["2027-02-04", "2027-02-05", "2027-02-06", "2027-02-11", "2027-02-12"].map((d) => open(d).dressed), [null, "lunar", "lunar", "lunar", "valentine"]);
});
test("每一年：節日當天都是它自己，不會被別的節日的前兩天或後一天蓋掉", () => {
  const { on } = open("2026-06-01");
  for(let y = 2026; y <= 2035; y++) for(let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 864e5){
    const iso = new Date(t).toISOString().slice(0, 10), s = on(new Date(iso + "T10:00:00"));
    const fixed = { "02-14": "valentine", "10-31": "halloween", "12-24": "christmas", "12-25": "christmas", "12-31": "newyear", "01-01": "newyear" }[iso.slice(5)];
    if(!fixed) continue; assert.ok(s.on && s.days === 0 && !s.past, iso); if(s.id !== fixed) assert.ok(fixed === "valentine" && ["lunar", "lantern"].includes(s.id), iso + " " + s.id);
  }
});
test("預覽：當天和倒數的樣子跟以前一樣", () => {
  assert.deepEqual([open("2026-06-01", "?holiday=qixi").dressed, open("2026-06-01", "?holiday=qixi").today], ["qixi", "qixi"]);
  assert.equal(open("2026-06-01", "?holiday=qixi-soon").dressed, null); assert.equal(open("2026-06-01", "?holiday=newyear-eve").dressed, "newyear"); assert.equal(open("2026-06-01").dressed, null);
});
