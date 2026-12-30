// Cloudflare Pages Function: public exam data + password-protected admin API.
// Storage: KV namespace bound as EXAMS_KV. Secret: ADMIN_PASSWORD (set in the dashboard).
// If KV is empty, the static data/exams.json is served, so the site never breaks.

const enc = new TextEncoder();
const SESSION_HOURS = 12;
const MAX_EXAMS = 400;

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", key, enc.encode(msg));
}
async function safeEqual(a, b) {
  const [x, y] = await Promise.all([hmac("cmp", a), hmac("cmp", b)]);
  const xa = new Uint8Array(x), ya = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < xa.length; i++) d |= xa[i] ^ ya[i];
  return d === 0;
}
async function makeSession(env) {
  const payload = b64url(enc.encode(JSON.stringify({ exp: Date.now() + SESSION_HOURS * 3600e3 })));
  return `${payload}.${b64url(await hmac(env.ADMIN_PASSWORD, payload))}`;
}
async function isAuthed(request, env) {
  const m = /(?:^|;\s*)session=([^;]+)/.exec(request.headers.get("cookie") || "");
  if (!m) return false;
  const [payload, sig] = m[1].split(".");
  if (!payload || !sig) return false;
  try {
    if (!(await safeEqual(sig, b64url(await hmac(env.ADMIN_PASSWORD, payload))))) return false;
    return JSON.parse(new TextDecoder().decode(fromB64url(payload))).exp > Date.now();
  } catch { return false; }
}
const cookie = (value, maxAge) => `session=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const text = (v, max) => (typeof v === "string" && v.trim().length > 0 && v.trim().length <= max ? v.trim() : null);

function validate(body) {
  if (!body || !Array.isArray(body.exams) || !Array.isArray(body.undated)) return { error: "ডেটার গঠন ঠিক নয়" };
  if (body.exams.length > MAX_EXAMS || body.undated.length > 100) return { error: "তালিকা অনেক বড়" };
  const exams = [];
  for (const [i, r] of body.exams.entries()) {
    const university = text(r?.university, 120), unit = text(r?.unit, 80);
    if (!university || !unit) return { error: `পরীক্ষা ${i + 1}: বিশ্ববিদ্যালয় ও ইউনিট লিখুন` };
    if (!isDate(r.start)) return { error: `পরীক্ষা ${i + 1} (${university}): শুরুর তারিখ ঠিক নয়` };
    const end = r.end ? r.end : r.start;
    if (!isDate(end) || end < r.start) return { error: `পরীক্ষা ${i + 1} (${university}): শেষের তারিখ শুরুর আগে` };
    exams.push({ university, unit, start: r.start, end });
  }
  const undated = [];
  for (const [i, r] of body.undated.entries()) {
    const university = text(r?.university, 120), unit = text(r?.unit, 80), note = text(r?.note, 80);
    if (!university || !unit || !note) return { error: `অনির্ধারিত ${i + 1}: সব ঘর পূরণ করুন` };
    undated.push({ university, unit, note });
  }
  return { exams, undated };
}

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());

async function loadData(env, request) {
  if (env.EXAMS_KV) {
    const stored = await env.EXAMS_KV.get("data", "json");
    if (stored) return { ...stored, origin: "kv" };
  }
  const res = await env.ASSETS.fetch(new URL("/data/exams.json", request.url));
  return { ...(await res.json()), origin: "file" };
}

async function login(request, env) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const rlKey = `rl:${ip}`;
  if (env.EXAMS_KV) {
    const tries = Number(await env.EXAMS_KV.get(rlKey)) || 0;
    if (tries >= 6) return json({ error: "অনেকবার ভুল হয়েছে। ১৫ মিনিট পরে চেষ্টা করুন।" }, 429);
  }
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  const ok = typeof body.password === "string" && body.password.length < 200 && (await safeEqual(body.password, env.ADMIN_PASSWORD));
  if (!ok) {
    if (env.EXAMS_KV) {
      const tries = (Number(await env.EXAMS_KV.get(rlKey)) || 0) + 1;
      await env.EXAMS_KV.put(rlKey, String(tries), { expirationTtl: 900 });
    }
    return json({ error: "পাসওয়ার্ড ঠিক নয়" }, 401);
  }
  if (env.EXAMS_KV) await env.EXAMS_KV.delete(rlKey);
  return json({ ok: true }, 200, { "set-cookie": cookie(await makeSession(env), SESSION_HOURS * 3600) });
}

export async function onRequest({ request, env }) {
  const route = new URL(request.url).pathname.replace(/^\/api\//, "").replace(/\/$/, "");
  const method = request.method;
  try {
    if (route === "exams" && method === "GET") {
      const { origin, ...data } = await loadData(env, request);
      return json(data, 200, { "cache-control": "public, max-age=60" });
    }
    if (!route.startsWith("admin/")) return json({ error: "not_found" }, 404);
    if (!env.ADMIN_PASSWORD) return json({ error: "not_configured" }, 503);

    if (method !== "GET" && request.headers.get("x-requested-with") !== "admin") return json({ error: "forbidden" }, 403);
    if (route === "admin/login" && method === "POST") return login(request, env);
    if (route === "admin/logout" && method === "POST") return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });

    if (!(await isAuthed(request, env))) return json({ error: "unauthorized" }, 401);
    if (route === "admin/session" && method === "GET") return json({ ok: true, kv: Boolean(env.EXAMS_KV) });
    if (route === "admin/exams" && method === "GET") return json(await loadData(env, request));
    if (route === "admin/exams" && method === "PUT") {
      if (!env.EXAMS_KV) return json({ error: "KV সংযুক্ত নেই। README-র ধাপ দেখুন।" }, 503);
      if (Number(request.headers.get("content-length") || 0) > 200_000) return json({ error: "too_large" }, 413);
      let body;
      try { body = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
      const v = validate(body);
      if (v.error) return json({ error: v.error }, 422);
      const prev = await env.EXAMS_KV.get("data");
      if (prev) await env.EXAMS_KV.put("data_prev", prev);
      const saved = { source: typeof body.source === "string" && body.source.trim() ? body.source.trim().slice(0, 80) : "অ্যাডমিন প্যানেল", session: "2026-27", updated: today(), exams: v.exams, undated: v.undated };
      await env.EXAMS_KV.put("data", JSON.stringify(saved));
      return json({ ok: true, updated: saved.updated });
    }
    return json({ error: "not_found" }, 404);
  } catch {
    return json({ error: "server_error" }, 500);
  }
}
