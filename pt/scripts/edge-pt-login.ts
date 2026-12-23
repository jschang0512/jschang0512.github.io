// ============================================================
// /pt/ 的登入 (Supabase Edge Function：pt-login)
// ============================================================
//
// 以前登入頁直接呼叫資料庫的 salary_unlock()，機器人也能直接呼叫，畫面上放什麼檢查都會被繞過。
// 改成這支：先拿登入頁送來的票去問 Cloudflare（Turnstile），是真人才把密碼交給資料庫的 pt_unlock() 核對。
// pt_unlock() 只有這支叫得動；猜錯 10 次等 10 分鐘的規則還在資料庫那邊。
//
// { password, token } -> { ok: true, id, key } | { ok: false } | { ok: false, wait: true } | { ok: false, human: false }
//
// 部署：verify_jwt = false（來的人還沒登入）。
// 要先在 Supabase 後台的 Edge Functions → Secrets 放 TURNSTILE_SECRET_KEY（Cloudflare 那組小工具的 Secret Key）。
// 沒放、放錯、或 Cloudflare 沒回應，一律不給進。密碼和票都不要寫進紀錄。
// ============================================================

type Env = { url: string; service: string; secret: string };

const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const HOSTS = ["jschang0512.github.io", "localhost"]; // 票要是從這些網址來的；localhost 要在 Cloudflare 也加了才有用
const SITE = "0x4AAAAAAEQE4y-bR0R3tBgk"; // 公開的那一把，只用來認出「把 Site Key 當成 Secret Key 貼上」
const ACTION = "pt-login"; // 別頁（例如 Splitbill 登入）拿到的票不能用在這裡
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...CORS } });
const post = (url: string, headers: Record<string, string>, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });

export async function handle(req: Request, env: Env): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);

  let password: unknown, token: unknown;
  try { ({ password, token } = await req.json()); } catch { return json({ error: "BAD_REQUEST" }, 400); }
  if (typeof password !== "string" || !password || password.length > 100) return json({ error: "BAD_REQUEST" }, 400);
  if (typeof token !== "string" || !token || token.length > 2048) return json({ ok: false, human: false });
  const secret = env.secret.trim(); // 貼上時常多了空白或換行
  if (!secret) return json({ error: "NO_SECRET" }, 503);
  if (secret === SITE) return json({ error: "SITE_KEY_NOT_SECRET" }, 503);

  let seen: { success?: boolean; hostname?: string; action?: string; "error-codes"?: string[] };
  try { seen = await (await post(VERIFY, {}, { secret, response: token })).json(); } catch { return json({ error: "CLOUDFLARE" }, 502); }
  const codes = seen["error-codes"] || [];
  if (codes.some((c) => c.endsWith("-input-secret"))) return json({ error: "WRONG_SECRET" }, 503);
  if (codes.includes("internal-error")) return json({ error: "CLOUDFLARE" }, 502);
  if (seen.success !== true || !HOSTS.includes(seen.hostname || "") || seen.action !== ACTION) return json({ ok: false, human: false });

  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  try {
    const r = await post(env.url + "/rest/v1/rpc/pt_unlock", { apikey: env.service, Authorization: "Bearer " + env.service }, { p_password: password, p_ip: ip });
    if (!r.ok) return json({ error: "DATABASE" }, 502);
    return json(await r.json());
  } catch { return json({ error: "DATABASE" }, 502); }
}

// deno-lint-ignore no-explicit-any
const deno = (globalThis as any).Deno; // 測試是用 Node 跑的，沒有 Deno
if (deno) deno.serve((req: Request) => handle(req, { url: deno.env.get("SUPABASE_URL") || "", service: deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "", secret: deno.env.get("TURNSTILE_SECRET_KEY") || "" }));
