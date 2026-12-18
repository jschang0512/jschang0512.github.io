// 開頁先照上次的群組抓資料（shared-ui.js 的 sbEarly）：群組不一樣、那次沒問成功，都不能用先抓的那份。
// 執行：node --test splitbill/tests/early-data-test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../shared-ui.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const code = src.slice(src.indexOf("const SB_LAST_GROUP_KEY"), src.indexOf("window.sbEarly = sbEarly;"));
function load(){
  const box = {};
  const localStorage = { getItem: k => (k in box ? box[k] : null), setItem: (k, v) => { box[k] = String(v); } };
  return new Function("localStorage", "window", code + "\nreturn { sbLastGroup, sbRememberGroup, sbEarly };")(localStorage, {});
}
const asker = (answer = g => ({ data: g, error: null })) => { const log = []; return { log, make: g => ({ exp: { then: (ok, no) => { log.push(g); return Promise.resolve(answer(g, log.length)).then(ok, no); } } }) }; };

test("第一次開：沒有記住的群組，等確認後才問", async () => {
  const { sbEarly } = load(), a = asker();
  const e = sbEarly("u1", a.make);
  assert.deepEqual(a.log, []);
  assert.equal((await e.take("exp", "g1", () => a.make("g1").exp)).data, "g1");
  assert.deepEqual(a.log, ["g1"]);
});
test("同一個群組：先問好，只問一次", async () => {
  const { sbEarly, sbRememberGroup } = load(), a = asker();
  sbRememberGroup("u1", "g1");
  const e = sbEarly("u1", a.make);
  await Promise.resolve(); assert.deepEqual(a.log, ["g1"]);
  assert.equal((await e.take("exp", "g1", () => a.make("g1").exp)).data, "g1");
  assert.deepEqual(a.log, ["g1"]);
});
test("在別台換了群組：丟掉先問的，照新的群組重問", async () => {
  const { sbEarly, sbRememberGroup } = load(), a = asker();
  sbRememberGroup("u1", "g1");
  const e = sbEarly("u1", a.make);
  assert.equal((await e.take("exp", "g2", () => a.make("g2").exp)).data, "g2");
});
test("換了帳號：不用別人記住的群組", () => {
  const { sbLastGroup, sbRememberGroup } = load();
  sbRememberGroup("u1", "g1");
  assert.equal(sbLastGroup("u1"), "g1"); assert.equal(sbLastGroup("u2"), null); assert.equal(sbLastGroup(null), null);
});
test("先問的那次失敗：再問一次", async () => {
  const { sbEarly, sbRememberGroup } = load(), a = asker((g, n) => (n === 1 ? { data: null, error: { message: "x" } } : { data: g, error: null }));
  sbRememberGroup("u1", "g1");
  const e = sbEarly("u1", a.make);
  assert.equal((await e.take("exp", "g1", () => a.make("g1").exp)).data, "g1");
  assert.equal(a.log.length, 2);
});
