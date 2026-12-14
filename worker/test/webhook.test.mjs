import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { buildEmail, countWords, pickLocale } from "../src/email.js";
import { sent } from "../src/providers/capture.js";
import { verifySignature } from "../src/verify.js";

const SECRET = "test-secret-0000";
const payload = JSON.parse(
  readFileSync(new URL("./payload.sample.json", import.meta.url), "utf8")
);

function env(extra = {}) {
  return {
    MAIL_PROVIDER: "capture",
    FOURTHWALL_WEBHOOK_SECRET: SECRET,
    SUPPORT_EMAIL: "maxmoneysix@gmail.com",
    CART_URL: "https://lareina.homes/cart",
    ...extra
  };
}

function sign(body) {
  return createHmac("sha256", SECRET).update(body).digest("base64");
}

async function post(body, { secret = SECRET, envExtra = {} } = {}) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  const request = new Request("https://six.example.workers.dev/webhook/fourthwall", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Fourthwall-Hmac-SHA256": createHmac("sha256", secret).update(raw).digest("base64")
    },
    body: raw
  });
  const response = await worker.fetch(request, env(envExtra));
  const json = await response.json();
  return { status: response.status, json };
}

test("signature check accepts the right HMAC and rejects another", async () => {
  const raw = JSON.stringify(payload);
  assert.equal(await verifySignature(raw, sign(raw), SECRET), true);
  assert.equal(await verifySignature(raw, sign(raw), "other"), false);
  assert.equal(await verifySignature(raw, null, SECRET), false);
});

test("a valid CART_ABANDONED_1H sends one email", async () => {
  sent.length = 0;
  const { status, json } = await post(payload);
  assert.equal(status, 200);
  assert.equal(json.sent, true);
  assert.equal(json.provider, "capture");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "customer@example.com");
  assert.match(sent[0].text, /lareina\.homes\/cart/);
  assert.match(sent[0].text, /unsubscribe/i);
  assert.match(sent[0].text, /SIX/);
  assert.ok(countWords(sent[0].text) <= 60, "email is over 60 words");
  assert.match(sent[0].headers["List-Unsubscribe"], /mailto:/);
});

test("a bad signature is rejected and nothing is sent", async () => {
  sent.length = 0;
  const { status } = await post(payload, { secret: "wrong-secret" });
  assert.equal(status, 401);
  assert.equal(sent.length, 0);
});

test("other event types are ignored", async () => {
  sent.length = 0;
  const { status, json } = await post({ ...payload, type: "CART_UPDATED" });
  assert.equal(status, 200);
  assert.equal(json.skipped, "event type");
  assert.equal(sent.length, 0);
});

test("no marketing consent means no email", async () => {
  sent.length = 0;
  const event = structuredClone(payload);
  event.data.marketingConsent = false;
  const { json } = await post(event);
  assert.equal(json.skipped, "no marketing consent");
  assert.equal(sent.length, 0);
});

test("test mode events are skipped unless allowed", async () => {
  sent.length = 0;
  const { json } = await post({ ...payload, testMode: true });
  assert.equal(json.skipped, "test event");
  assert.equal(sent.length, 0);
});

test("duplicate event ids are skipped when KV is bound", async () => {
  sent.length = 0;
  const store = new Map();
  const kv = {
    async get(key) {
      return store.get(key) || null;
    },
    async put(key, value) {
      store.set(key, value);
    }
  };
  const first = await post(payload, { envExtra: { SIX_KV: kv } });
  const second = await post(payload, { envExtra: { SIX_KV: kv } });
  assert.equal(first.json.sent, true);
  assert.equal(second.json.skipped, "duplicate");
  assert.equal(sent.length, 1);
});

test("the email is 60 words or less in every locale", () => {
  for (const mode of ["en", "es", "both", "auto"]) {
    const email = buildEmail({ event: payload, env: env({ EMAIL_LOCALE_MODE: mode }) });
    assert.ok(countWords(email.text) <= 60, `${mode} is over 60 words`);
    assert.match(email.text, /unsubscribe|baja/i);
  }
});

test("no discount unless PROMO_CODE is set", () => {
  const plain = buildEmail({ event: payload, env: env() });
  assert.doesNotMatch(plain.text, /code/i);

  const withCode = buildEmail({ event: payload, env: env({ PROMO_CODE: "REINA10" }) });
  assert.match(withCode.text, /REINA10/);
  assert.ok(countWords(withCode.text) <= 60);
});

test("Spanish hints pick Spanish, unknown picks both", () => {
  const spanish = structuredClone(payload);
  spanish.data.metadata = { locale: "es-MX" };
  assert.equal(pickLocale(spanish.data, { EMAIL_LOCALE_MODE: "auto" }), "es");

  const us = structuredClone(payload);
  us.data.metadata = { country: "US" };
  assert.equal(pickLocale(us.data, { EMAIL_LOCALE_MODE: "auto" }), "en");

  assert.equal(pickLocale(payload.data, { EMAIL_LOCALE_MODE: "auto" }), "both");
});
