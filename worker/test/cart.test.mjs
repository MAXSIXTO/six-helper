import test from "node:test";
import assert from "node:assert/strict";
import worker, { runReminders } from "../src/index.js";
import { MAX_SENDS, normalizeEmail, recordKey } from "../src/store.js";
import { HOUR, nextDue, markSent } from "../src/schedule.js";
import { buildCartEmail, countWords } from "../src/cart-email.js";
import { sent } from "../src/providers/capture.js";

const ORIGIN = "https://lareina.homes";
const BASE = "https://six-cart-recovery.example.workers.dev";
const T0 = Date.UTC(2026, 11, 14, 12, 0, 0);

function kv() {
  const store = new Map();
  return {
    store,
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, value) {
      store.set(key, value);
    },
    async delete(key) {
      store.delete(key);
    },
    async list({ prefix = "" } = {}) {
      const keys = [...store.keys()]
        .filter((key) => key.startsWith(prefix))
        .sort()
        .map((name) => ({ name }));
      return { keys, list_complete: true, cursor: null };
    }
  };
}

function env(extra = {}) {
  return {
    MAIL_PROVIDER: "capture",
    ALLOW_CAPTURE_CRON: "1",
    SIX_LINK_SECRET: "link-secret-for-tests",
    PUBLIC_BASE_URL: BASE,
    CART_URL: "https://lareina.homes/cart",
    SUPPORT_EMAIL: "maxmoneysix@gmail.com",
    SIX_KV: kv(),
    ...extra
  };
}

const CART = {
  email: "shopper@example.com",
  lang: "en",
  product: "LA REINA DEL CARTEL Hoodie",
  items: [
    { name: "LA REINA DEL CARTEL Hoodie", price: "69.99", qty: 1 },
    { name: "LA REINA DE LA CASA planner", price: "40", qty: 1 }
  ],
  url: "https://lareina.homes/products/la-reina-del-cartel"
};

async function post(path, body, e, headers = {}) {
  const response = await worker.fetch(
    new Request(BASE + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN, ...headers },
      body: JSON.stringify(body)
    }),
    e
  );
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, json, text, headers: response.headers };
}

async function get(path, e) {
  const response = await worker.fetch(new Request(BASE + path, { headers: { Origin: ORIGIN } }), e);
  return { status: response.status, text: await response.text(), headers: response.headers };
}

async function capture(e, body = CART) {
  sent.length = 0;
  return post("/api/cart", body, e);
}

function recordFor(e, email = CART.email) {
  const raw = e.SIX_KV.store.get(recordKey(email));
  return raw ? JSON.parse(raw) : null;
}

/* ---------- capture and dedupe ---------- */

test("the same email typed twice is one record", async () => {
  const e = env();
  const first = await capture(e, { ...CART, email: "  Shopper@Example.COM " });
  assert.equal(first.status, 200);
  assert.equal(first.json.ok, true);
  assert.equal(first.json.first, true);

  const before = recordFor(e);
  const second = await capture(e, {
    ...CART,
    email: "shopper@example.com",
    items: [{ name: "Crop Hoodie", price: "59.00", qty: 2 }]
  });
  assert.equal(second.status, 200);
  assert.equal(second.json.first, false, "the second capture is not a new record");

  const after = recordFor(e);
  assert.equal(after.email, "shopper@example.com", "the address is normalized");
  assert.equal(after.capturedAt, before.capturedAt, "the first capture time is kept");
  assert.equal(after.items.length, 1, "the newest cart wins");
  assert.equal(after.items[0].name, "Crop Hoodie");
  assert.equal(after.sent.length, 0);

  const cartKeys = [...e.SIX_KV.store.keys()].filter((k) => k.startsWith("cart:"));
  assert.equal(cartKeys.length, 1, "exactly one record per address");
});

test("a bad address is refused and nothing is stored", async () => {
  const e = env();
  for (const email of ["", "nope", "a@b", "two words@example.com", "@example.com"]) {
    const res = await capture(e, { ...CART, email });
    assert.equal(res.status, 400, `${email} should be refused`);
  }
  assert.equal([...e.SIX_KV.store.keys()].filter((k) => k.startsWith("cart:")).length, 0);
});

test("normalizeEmail lowercases and trims, recordKey is one key per person", () => {
  assert.equal(normalizeEmail(" A.B@Example.CO.UK "), "a.b@example.co.uk");
  assert.equal(normalizeEmail("a@b"), "");
  assert.equal(recordKey(" A@Example.com"), "cart:a@example.com");
});

/* ---------- two emails, never three ---------- */

test("reminders go out at 1 hour and 24 hours, and then stop", async () => {
  const e = env();
  await capture(e, { ...CART, email: "two@example.com" });
  const t0 = recordFor(e, "two@example.com").capturedAt;

  const early = await runReminders(e, t0 + 59 * 60 * 1000);
  assert.equal(early.sent, 0, "nothing before the first hour");

  const first = await runReminders(e, t0 + 61 * 60 * 1000);
  assert.equal(first.sent, 1, "the one hour email goes out");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "two@example.com");
  assert.match(sent[0].text, /LA REINA DEL CARTEL Hoodie/);
  assert.match(sent[0].text, /\$69\.99/);
  assert.match(sent[0].text, /because you asked us to save your cart/);

  const between = await runReminders(e, t0 + 2 * HOUR);
  assert.equal(between.sent, 0, "no second email two hours in");

  const second = await runReminders(e, t0 + 25 * HOUR);
  assert.equal(second.sent, 1, "the 24 hour email goes out");
  assert.equal(sent.length, 2);

  const later = await runReminders(e, t0 + 49 * HOUR);
  assert.equal(later.sent, 0, "no third email, ever");

  const record = recordFor(e, "two@example.com");
  assert.equal(record.sent.length, MAX_SENDS);
  assert.equal(record.stop, true, "the record closes after two emails");
  assert.equal(record.stopReason, "all reminders sent");
});

test("a record stops at two emails even if the clock runs again", () => {
  let record = { email: "cap@example.com", capturedAt: T0, sent: [], stop: false };
  for (let step = 1; step <= 2; step += 1) {
    const due = nextDue(record, T0 + step * 24 * HOUR);
    assert.equal(due.step, step);
    record = markSent(record, step, T0 + step * 24 * HOUR);
  }
  assert.equal(nextDue(record, T0 + 30 * 24 * HOUR), null, "no third email");
  assert.equal(record.sent.length, 2);
});

/* ---------- stop on buy, stop on request ---------- */

test("a bought ping stops every email for that record", async () => {
  const e = env();
  await capture(e, { ...CART, email: "buyer@example.com" });
  const ping = await post("/api/bought", { email: "Buyer@Example.com" }, e);
  assert.equal(ping.status, 200);
  assert.equal(ping.json.stopped, true);

  const t0 = recordFor(e, "buyer@example.com").capturedAt;
  const after = await runReminders(e, t0 + 2 * HOUR);
  assert.equal(after.sent, 0, "no email after the purchase");
  const dayAfter = await runReminders(e, t0 + 25 * HOUR);
  assert.equal(dayAfter.sent, 0, "still nothing a day later");

  const record = recordFor(e, "buyer@example.com");
  assert.equal(record.stop, true);
  assert.equal(record.boughtAt > 0, true);
});

test("the unsubscribe link in the email stops the record", async () => {
  const e = env();
  await capture(e, { ...CART, email: "gone@example.com" });
  const email = await buildCartEmail(recordFor(e, "gone@example.com"), 1, e);
  const link = email.text.match(/Unsubscribe: (\S+)/)[1];
  assert.match(link, /\/api\/stop\?e=gone%40example\.com&t=[0-9a-f]{32}/);

  const page = await get(link.replace(BASE, ""), e);
  assert.equal(page.status, 200);
  assert.match(page.text, /No more emails/);
  assert.match(page.text, /No recibirás más correos/);

  const t0 = recordFor(e, "gone@example.com").capturedAt;
  const after = await runReminders(e, t0 + 2 * HOUR);
  assert.equal(after.sent, 0);
  assert.equal(recordFor(e, "gone@example.com").stop, true);
});

test("a wrong unsubscribe token does not stop anything", async () => {
  const e = env();
  await capture(e, { ...CART, email: "keep@example.com" });
  const bad = await get("/api/stop?e=keep%40example.com&t=" + "0".repeat(32), e);
  assert.equal(bad.status, 400);
  assert.equal(recordFor(e, "keep@example.com").stop, false);
});

test("an order webhook from Fourthwall also stops the record", async () => {
  const e = env({ FOURTHWALL_WEBHOOK_SECRET: "order-secret" });
  await capture(e, { ...CART, email: "web@example.com" });
  const { createHmac } = await import("node:crypto");
  const raw = JSON.stringify({ id: "evt-1", type: "ORDER_PLACED", data: { email: "web@example.com" } });
  const res = await worker.fetch(
    new Request(BASE + "/webhook/fourthwall", {
      method: "POST",
      headers: { "X-Fourthwall-Hmac-SHA256": createHmac("sha256", "order-secret").update(raw).digest("base64") },
      body: raw
    }),
    e
  );
  assert.equal(res.status, 200);
  assert.equal(recordFor(e, "web@example.com").stop, true);
});

/* ---------- bilingual template ---------- */

test("the template speaks English, Spanish and both, with items, price, button and stop line", async () => {
  const e = env();
  const record = {
    email: "lang@example.com",
    lang: "en",
    items: CART.items,
    product: CART.product,
    url: CART.url,
    capturedAt: T0,
    sent: []
  };

  const en = await buildCartEmail({ ...record, lang: "en" }, 2, e);
  assert.match(en.subject, /cart/i);
  assert.match(en.text, /You asked me to save this cart|Last note from me/);
  assert.match(en.text, /Because|because you asked us to save your cart/);
  assert.match(en.text, /LA REINA DE LA CASA planner/);
  assert.match(en.text, /\$40/);
  assert.match(en.html, /href="https:\/\/lareina\.homes\/cart"/);
  assert.match(en.html, /Back to your cart/);
  assert.match(en.text, /Unsubscribe:/);

  const es = await buildCartEmail({ ...record, lang: "es" }, 1, e);
  assert.match(es.subject, /carrito/i);
  assert.match(es.text, /Me pediste guardar este carrito/);
  assert.match(es.text, /Recibes esto porque nos pediste guardar tu carrito/);
  assert.match(es.text, /LA REINA DE LA CASA planner/);
  assert.match(es.html, /Volver al carrito/);
  assert.match(es.text, /Baja de esta lista/);

  const both = await buildCartEmail({ ...record, lang: "both" }, 1, e);
  assert.match(both.text, /You asked me to save this cart/);
  assert.match(both.text, /Me pediste guardar este carrito/);
  assert.match(both.text, /Recibes esto porque/);

  for (const mail of [en, es, both]) {
    const budget = mail.meta.lang === "both" ? 110 : 80;
    assert.ok(countWords(mail.text) <= budget, `${mail.meta.lang} is over ${budget} words`);
    assert.doesNotMatch(mail.text, /free shipping|envío gratis|hurry|last chance|only \d+ left|% off|discount|limited time/i);
  }
});

test("the reason line and the stop link are always in the email", async () => {
  const e = env();
  for (const lang of ["en", "es", "both"]) {
    const mail = await buildCartEmail({ email: "r@example.com", lang, items: CART.items, capturedAt: T0, sent: [] }, 1, e);
    assert.match(mail.text, /asked us to save your cart|pediste guardar tu carrito/);
    assert.match(mail.headers["List-Unsubscribe"], /\/api\/stop\?/);
  }
});

/* ---------- transport and limits ---------- */

test("CORS lets lareina.homes post, and a preflight is answered", async () => {
  const e = env();
  const res = await capture(e);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN);

  const preflight = await worker.fetch(
    new Request(BASE + "/api/cart", { method: "OPTIONS", headers: { Origin: ORIGIN } }),
    e
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.match(preflight.headers.get("Access-Control-Allow-Headers"), /Content-Type/);
});

test("the daily cap keeps a free Resend plan under 100 a day", async () => {
  const e = env({ DAILY_CAP: "1" });
  await capture(e, { ...CART, email: "one@example.com" });
  await capture(e, { ...CART, email: "two@example.com" });
  const t0 = recordFor(e, "one@example.com").capturedAt;
  const run = await runReminders(e, t0 + 2 * HOUR);
  assert.equal(run.sent, 1, "only one email under a cap of one");
  assert.equal(run.capped, true);
});

test("with no KV the capture says so instead of losing the email", async () => {
  const res = await capture(env({ SIX_KV: null }));
  assert.equal(res.status, 503);
  assert.match(res.json.error, /cart store/);
});

test("the send path picks the provider from one env value", async () => {
  const e = env();
  const health = await get("/", e);
  assert.equal(health.status, 200);
  const body = JSON.parse(health.text);
  assert.equal(body.maxEmails, 2);
  assert.equal(body.provider, "capture");
});


test("unsubscribe validates the same fallback secret used to generate the email", async () => {
  const e = env({ SIX_LINK_SECRET: "", FOURTHWALL_WEBHOOK_SECRET: "fallback-secret" });
  await capture(e, { ...CART, email: "fallback@example.com" });
  const invalid = await get("/api/stop?e=fallback%40example.com&t=wrong", e);
  assert.equal(invalid.status, 400);
  assert.equal(recordFor(e, "fallback@example.com").stop, false);
  const mail = await buildCartEmail(recordFor(e, "fallback@example.com"), 1, e);
  const link = new URL(mail.meta.stop);
  const response = await worker.fetch(new Request(link, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "List-Unsubscribe=One-Click"
  }), e);
  assert.equal(response.status, 200);
  assert.equal(recordFor(e, "fallback@example.com").stop, true);
});

test("unsubscribe without a configured secret fails closed and preserves the record", async () => {
  const e = env({ SIX_LINK_SECRET: "", FOURTHWALL_WEBHOOK_SECRET: "" });
  await capture(e, { ...CART, email: "no-secret@example.com" });
  const result = await get("/api/stop?e=no-secret%40example.com", e);
  assert.equal(result.status, 503);
  assert.equal(recordFor(e, "no-secret@example.com").stop, false);
});
