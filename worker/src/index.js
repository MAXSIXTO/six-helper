// six-cart-recovery — one small Worker, three jobs:
//   1. take the email SIX captures in the shop, keep one record per address
//   2. send two gentle reminders (1 hour, 24 hours) and no more
//   3. stop everything the moment the buyer buys or asks us to stop
//
// Fourthwall's own CART_ABANDONED_1H webhook still works (see README).
import { buildEmail } from "./email.js";
import { buildCartEmail } from "./cart-email.js";
import { sendMail } from "./send.js";
import { verifySignature } from "./verify.js";
import { linkSecret, tokenOk } from "./token.js";
import {
  MAX_SENDS,
  normalizeEmail,
  mergeCapture,
  readRecord,
  stopRecord,
  writeRecord
} from "./store.js";
import { markSent, nextDue } from "./schedule.js";

const ALLOWED_ORIGINS = [
  "https://lareina.homes",
  "https://www.lareina.homes",
  "https://maximo-shop.fourthwall.com"
];
const MAX_BODY = 8 * 1024;
const DAILY_CAP_DEFAULT = 90; // Resend free tier stops at 100 a day

function cors(request) {
  const origin = request.headers.get("Origin") || "";
  const ok = ALLOWED_ORIGINS.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin) || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin);
  return {
    "Access-Control-Allow-Origin": ok ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };
}

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers }
  });

const html = (body, status = 200) =>
  new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
  });

async function readJson(request) {
  const text = await request.text();
  if (!text || text.length > MAX_BODY) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function page(title, line) {
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="margin:0;background:#f6f2e9;font-family:Helvetica,Arial,sans-serif;color:#1a1712;display:grid;place-items:center;min-height:100vh;"><main style="max-width:460px;padding:28px;background:#fffdf7;border:1px solid #e3d9c2;border-radius:14px;"><h1 style="font-size:20px;margin:0 0 10px;">${title}</h1><p style="margin:0 0 14px;line-height:1.55;">${line}</p><p style="margin:0;"><a href="https://lareina.homes" style="color:#7a5a12;">lareina.homes</a></p></main></body>`;
}

/* ---------- capture ---------- */

async function capture(request, env) {
  if (!env.SIX_KV) return json({ error: "cart store is not set" }, 503);
  const body = await readJson(request);
  if (!body) return json({ error: "bad json" }, 400);

  const email = normalizeEmail(body.email);
  if (!email) return json({ error: "bad email" }, 400);

  const now = Date.now();
  const existing = await readRecord(env.SIX_KV, email);
  const record = mergeCapture(existing, {
    email,
    lang: body.lang,
    items: body.items,
    product: body.product,
    url: body.url
  }, now);

  await writeRecord(env.SIX_KV, record);
  return json({
    ok: true,
    first: !existing,
    due: nextDue(record, now) ? ["1h", "24h"] : []
  });
}

/* ---------- stop ---------- */

async function bought(request, env) {
  if (!env.SIX_KV) return json({ error: "cart store is not set" }, 503);
  const body = await readJson(request);
  if (!body) return json({ error: "bad json" }, 400);
  const email = normalizeEmail(body.email);
  if (!email) return json({ error: "bad email" }, 400);

  const record = await readRecord(env.SIX_KV, email);
  if (!record) return json({ ok: true, record: false });

  await writeRecord(env.SIX_KV, stopRecord(record, "bought", Date.now()));
  return json({ ok: true, stopped: true });
}

async function stop(request, env, url) {
  const email = normalizeEmail(url.searchParams.get("e"));
  const token = url.searchParams.get("t") || "";
  const secret = linkSecret(env);

  if (!email) {
    return html(page("That link is not complete", "Open the last email and use the link under it, or reply to any email and a person will stop it."), 400);
  }
  if (!secret || !env.SIX_KV) {
    return html(page("We could not stop the emails automatically", "Please reply to the email and a person will stop them for you."), 503);
  }
  if (!(await tokenOk(email, token, secret))) {
    return html(page("That link is not valid", "The link does not match. Reply to the email and a person will stop it for you."), 400);
  }

  if (env.SIX_KV) {
    const record = await readRecord(env.SIX_KV, email);
    if (record) await writeRecord(env.SIX_KV, stopRecord(record, "unsubscribe", Date.now()));
  }

  return html(
    page(
      "Done. No more emails.",
      "You will not get another cart email from us. <br><br>Listo. No recibirás más correos del carrito."
    )
  );
}

/* ---------- the two reminders ---------- */

const dayKey = (now) => `day:${new Date(now).toISOString().slice(0, 10)}`;

async function dailyCount(env, now) {
  if (!env.SIX_KV) return 0;
  return Number((await env.SIX_KV.get(dayKey(now))) || 0) || 0;
}

export async function runReminders(env = {}, now = Date.now(), limit = 200) {
  if (!env.SIX_KV) return { ok: false, error: "cart store is not set", sent: 0 };
  if (String(env.MAIL_PROVIDER || "resend").toLowerCase() === "capture" && env.ALLOW_CAPTURE_CRON !== "1") {
    return { ok: true, sent: 0, skipped: "capture provider" };
  }

  const cap = Number(env.DAILY_CAP || DAILY_CAP_DEFAULT) || DAILY_CAP_DEFAULT;
  let used = await dailyCount(env, now);
  const out = { ok: true, checked: 0, sent: 0, failed: 0, skipped: 0, cap };
  let cursor;
  let pages = 0;

  do {
    const list = await env.SIX_KV.list({ prefix: "cart:", cursor });
    for (const entry of list.keys || []) {
      if (out.checked >= limit) break;
      out.checked += 1;
      const raw = await env.SIX_KV.get(entry.name);
      if (!raw) continue;
      let record;
      try {
        record = JSON.parse(raw);
      } catch {
        continue;
      }
      const due = nextDue(record, now);
      if (!due) {
        out.skipped += 1;
        continue;
      }
      if (used >= cap) {
        out.capped = true;
        await env.SIX_KV.put(dayKey(now), String(used), { expirationTtl: 172800 });
        return out;
      }
      let message;
      try {
        message = await buildCartEmail(record, due.step, env);
      } catch (error) {
        out.failed += 1;
        continue;
      }
      try {
        await sendMail(message, env);
      } catch (error) {
        out.failed += 1;
        await env.SIX_KV.put(`fail:${Date.now()}:${entry.name}`, String(error.message || error).slice(0, 300), { expirationTtl: 86400 });
        continue;
      }
      await writeRecord(env.SIX_KV, markSent(record, due.step, now));
      used += 1;
      out.sent += 1;
      await env.SIX_KV.put(dayKey(now), String(used), { expirationTtl: 172800 });
    }
    cursor = list.list_complete ? null : list.cursor;
    pages += 1;
  } while (cursor && pages < 10 && out.checked < limit);

  await env.SIX_KV.put(dayKey(now), String(used), { expirationTtl: 172800 });
  return out;
}

/* ---------- Fourthwall's own abandoned-cart webhook (kept as it was) ---------- */

async function fourthwall(request, env) {
  if (!env.FOURTHWALL_WEBHOOK_SECRET) {
    return json({ error: "FOURTHWALL_WEBHOOK_SECRET is not set" }, 500);
  }

  const raw = await request.text();
  const signature = request.headers.get("X-Fourthwall-Hmac-SHA256");

  if (!(await verifySignature(raw, signature, env.FOURTHWALL_WEBHOOK_SECRET))) {
    return json({ error: "bad signature" }, 401);
  }

  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "bad json" }, 400);
  }

  if (event.type === "ORDER_PLACED" || event.type === "ORDER_COMPLETED") {
    const email = normalizeEmail((event.data || {}).email);
    if (email && env.SIX_KV) {
      const record = await readRecord(env.SIX_KV, email);
      if (record) await writeRecord(env.SIX_KV, stopRecord(record, "bought", Date.now()));
    }
    return json({ ok: true, stopped: email ? true : false });
  }

  if (event.type !== "CART_ABANDONED_1H") {
    return json({ ok: true, skipped: "event type", type: event.type || null });
  }

  if (event.testMode === true && String(env.ALLOW_TEST_EVENTS || "") !== "1") {
    return json({ ok: true, skipped: "test event" });
  }

  const data = event.data || {};
  if (!data.email) return json({ ok: true, skipped: "no email" });
  if (data.marketingConsent === false && String(env.ALLOW_WITHOUT_CONSENT || "") !== "1") {
    return json({ ok: true, skipped: "no marketing consent" });
  }

  if (env.SIX_KV) {
    const key = `evt:${event.id || data.cartId || data.email}`;
    const seen = await env.SIX_KV.get(key);
    if (seen) return json({ ok: true, skipped: "duplicate" });
    await env.SIX_KV.put(key, "1", { expirationTtl: 86400 });
  }

  let email;
  try {
    email = buildEmail({ event, env });
  } catch (error) {
    return json({ error: "build failed", detail: String(error.message || error) }, 500);
  }

  try {
    const result = await sendMail(email, env);
    return json({
      ok: true,
      sent: true,
      provider: result.provider,
      id: result.id,
      locale: email.meta.locale,
      words: email.meta.words
    });
  } catch (error) {
    // A 5xx makes Fourthwall retry (up to 5 attempts).
    return json({ error: "send failed", detail: String(error.message || error) }, 502);
  }
}

/* ---------- router ---------- */

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const headers = cors(request);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    if (request.method === "GET") {
      if (url.pathname === "/") {
        return json({
          ok: true,
          service: "six-cart-recovery",
          provider: String(env.MAIL_PROVIDER || "resend"),
          kv: !!env.SIX_KV,
          maxEmails: MAX_SENDS
        }, 200, headers);
      }
      if (url.pathname === "/api/stop") return stop(request, env, url);
      return json({ error: "not found" }, 404, headers);
    }

    if (request.method !== "POST") return json({ error: "method not allowed" }, 405, headers);

    let response;
    if (url.pathname === "/api/stop") response = await stop(request, env, url);
    else if (url.pathname === "/api/cart" || url.pathname === "/api/capture") response = await capture(request, env);
    else if (url.pathname === "/api/bought") response = await bought(request, env);
    else if (url.pathname === "/webhook/fourthwall" || url.pathname === "/") response = await fourthwall(request, env);
    else response = json({ error: "not found" }, 404);

    for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
    return response;
  },

  async scheduled(event, env, ctx) {
    const work = runReminders(env, Date.now());
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(work);
    return work;
  }
};

export { linkSecret };

