// 上次讀到的內容（saved-data.js）：什麼會存、連不上時給什麼、通行證過期又沒網路不算登出。
// node --test splitbill/tests/saved-data-test.mjs
import nodeTest from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// 假瀏覽器的計時器不會讓程式保持執行（不然背景重試會停不下來），所以每個測試自己撐著；少了它，Node 22 會在等重試時就提早結束
const test = (name, fn) => nodeTest(name, async () => { const alive = setInterval(() => {}, 1000); try { await fn(); } finally { clearInterval(alive); } });

const src = readFileSync(new URL("../saved-data.js", import.meta.url), "utf8");
const BASE = "https://x.supabase.co", KEY = "sb-ofevarwtqzvzrvhbanmf-auth-token";
const session = (uid, left) => JSON.stringify({ access_token: "a", refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) + left, user: { id: uid } });

// 假的瀏覽器：localStorage、Cache Storage、網路（net 決定每次要回什麼）
function page({ net, left = 3600, real = async () => ({ data: { session: null } }) }){
  const store = { [KEY]: session("u1", left) }, boxes = new Map(), asked = [];
  const localStorage = new Proxy({ getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }, { ownKeys: () => Object.keys(store), getOwnPropertyDescriptor: (o, k) => k in store ? { value: store[k], enumerable: true, configurable: true } : undefined });
  const caches = {
    open: async n => { if(!boxes.has(n)) boxes.set(n, new Map()); const m = boxes.get(n); return { put: async (k, r) => { m.set(k.url || k, r); }, match: async k => { const r = m.get(k.url || k); return r && r.clone(); }, keys: async () => [...m.keys()].map(url => ({ url })), delete: async k => m.delete(k.url || k) }; },
    delete: async n => boxes.delete(n)
  };
  const quiet = { addEventListener(){}, visibilityState: "hidden", documentElement: { classList: { contains: () => true } }, body: {} };
  const win = { addEventListener(){}, caches };
  let opts;
  win.supabase = { createClient: (u, k, o) => { opts = o; return { auth: { getSession: real, signOut: async () => ({ error: null }) } }; } };
  const ctx = { window: win, document: quiet, localStorage, sessionStorage: { getItem: () => null, setItem(){} }, caches, navigator: { onLine: true }, location: { pathname: "/" }, console, URL, Response, Headers, Promise, Date, JSON, Math, Number, String, Object, Array, Error, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 20)).unref?.(), clearTimeout, encodeURIComponent, decodeURIComponent,
    fetch: async (u, i) => { asked.push([(i && i.method) || "GET", u]); return net(u, i, asked.length); } };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const sb = win.supabase.createClient(BASE, "k", { auth: { x: 1 } });
  return { sb, fetch: opts.global.fetch, opts, net: win.sbNet, asked, store, boxes };
}
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { "content-type": "application/json" } });
const down = () => { throw new TypeError("Failed to fetch"); };
const tick = () => new Promise(r => setTimeout(r, 30));

test("only the listed reads are kept; writes, searches and payment accounts never are", () => {
  const { net } = page({ net: () => json([]) }), k = (m, p, b) => net._key(m, BASE + p, b);
  assert.ok(k("GET", "/rest/v1/expenses?select=*&group_id=eq.1"));
  assert.ok(k("POST", "/rest/v1/rpc/member_balances", "{}"));
  for(const [m, p] of [["POST", "/rest/v1/expenses"], ["PATCH", "/rest/v1/expenses?id=eq.1"], ["DELETE", "/rest/v1/members?id=eq.1"], ["GET", "/rest/v1/payment_accounts?select=*"], ["POST", "/rest/v1/rpc/search_group"], ["POST", "/rest/v1/rpc/list_invite_links"], ["GET", "/rest/v1/expenses?expense_date=gte.2026-12-01"], ["POST", "/auth/v1/token"]]) assert.equal(k(m, p), null, m + " " + p);
});

test("a read that cannot get through gives the last answer; the options the page passed are kept", async () => {
  let up = true;
  const p = page({ net: () => up ? json([{ id: 1 }]) : down() });
  assert.deepEqual(p.opts.auth, { x: 1 });
  const url = BASE + "/rest/v1/expenses?group_id=eq.g";
  await (await p.fetch(url, {})).json(); await tick();
  up = false;
  const r = await p.fetch(url, {});
  assert.deepEqual(await r.json(), [{ id: 1 }]);
  assert.ok(r.headers.get("x-sb-saved"));
  assert.equal(p.net.isSaved(), true);
});

test("a server error is tried once more, then the last answer is used", async () => {
  let n = 0;
  const p = page({ net: () => { n++; return n === 1 || n === 3 ? json({ ok: n }) : json({ message: "busy" }, 503); } });
  const url = BASE + "/rest/v1/members?group_id=eq.g";
  await p.fetch(url, {}); await tick();
  assert.deepEqual(await (await p.fetch(url, {})).json(), { ok: 3 });        // 第二次就好了：給新的
  await tick();
  assert.equal((await (await p.fetch(url, {})).json()).ok, 3);               // 一直不行：給上次的
});

test("nothing kept: a plain failure the pages can recognise, not an empty list", async () => {
  const p = page({ net: down });
  const r = await p.fetch(BASE + "/rest/v1/members?group_id=eq.g", {});
  assert.equal(r.ok, false);
  assert.ok(p.net.unreachable(await r.json()));
  assert.equal(p.net.unreachable({ message: "row-level security", code: "42501" }), false);
});

test("a write is sent once and fails as before", async () => {
  const p = page({ net: down });
  await assert.rejects(p.fetch(BASE + "/rest/v1/expenses", { method: "POST", body: "{}" }), /Failed to fetch/);
  assert.equal(p.asked.length, 1);
});

test("an expired pass without a network is still signed in; a refused one is signed out", async () => {
  const p = page({ net: down, left: -100, real: () => new Promise(() => {}) });
  const ask = p.sb.auth.getSession();
  await p.fetch(BASE + "/auth/v1/token?grant_type=refresh_token", { method: "POST" }).catch(() => {});
  assert.equal((await ask).data.session.user.id, "u1");
  const q = page({ net: down, left: -100 });
  assert.equal((await q.sb.auth.getSession()).data.session, null);
});

test("signing out deletes everything kept, including a half-filled form", async () => {
  const p = page({ net: () => json([1]) });
  await p.fetch(BASE + "/rest/v1/expenses?group_id=eq.g", {}); await tick();
  p.store["sb-form-draft:g:m"] = "{}"; p.store["splitbill-lang"] = "ja";
  assert.equal(p.boxes.size, 1);
  await p.sb.auth.signOut();
  assert.equal(p.boxes.size, 0);
  assert.equal(p.store["sb-form-draft:g:m"], undefined);
  assert.equal(p.store["splitbill-lang"], "ja");
});

test("another account on the same device never sees what was kept", async () => {
  let up = true;
  const p = page({ net: () => up ? json([{ id: 1 }]) : down() }), url = BASE + "/rest/v1/expenses?group_id=eq.g";
  await p.fetch(url, {}); await tick();
  p.store[KEY] = session("u2", 3600); up = false;
  assert.equal((await p.fetch(url, {})).ok, false);
});

test("balances of the old group are dropped when the group changes, here or on another device", async () => {
  let gid = "g1", up = true;
  const p = page({ net: u => !up ? down() : /my_group_id/.test(u) ? json(gid) : /switch_active/.test(u) ? json(null) : json([{ balance: 5 }]) });
  const rpc = n => p.fetch(BASE + "/rest/v1/rpc/" + n, { method: "POST", body: "{}" });
  const kept = async n => { const r = await p.net.peek({ method: "POST", url: BASE + "/rest/v1/rpc/" + n, body: "{}" }); return r && r.data; };
  await rpc("my_group_id"); await rpc("member_balances"); await tick();
  assert.deepEqual(await kept("member_balances"), [{ balance: 5 }]);
  gid = "g2"; await rpc("my_group_id"); await tick();                     // 在別的裝置換了
  assert.equal(await kept("my_group_id"), "g2");
  assert.equal(await kept("member_balances"), null);
  await rpc("member_balances"); await tick();
  await rpc("switch_active_group"); await tick();                        // 在這台換了
  assert.equal(await kept("my_group_id"), null);
  assert.equal(await kept("member_balances"), null);
});
