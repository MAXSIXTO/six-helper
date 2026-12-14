// The live footer may post to /api/capture. It is the same handler as
// /api/cart. Both store origins must be allowed through CORS.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { recordKey } from "../src/store.js";

const BASE = "https://six-cart-recovery.example.workers.dev";
const FOURTHWALL = "https://maximo-shop.fourthwall.com";

function kv() {
  const store = new Map();
  return {
    store,
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, value) {
      store.set(key, value);
    }
  };
}

function env() {
  return {
    MAIL_PROVIDER: "capture",
    SIX_LINK_SECRET: "link-secret-for-tests",
    SIX_KV: kv()
  };
}

const CART = {
  email: "route@example.com",
  lang: "en",
  items: [{ name: "LA REINA DEL CARTEL Hoodie", price: "69.99", qty: 1 }],
  url: "https://lareina.homes/cart",
  product: "LA REINA DEL CARTEL Hoodie"
};

test("POST /api/capture stores the cart and answers the Fourthwall origin", async () => {
  const e = env();
  const res = await worker.fetch(
    new Request(BASE + "/api/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: FOURTHWALL },
      body: JSON.stringify(CART)
    }),
    e
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.first, true);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), FOURTHWALL);
  assert.ok(e.SIX_KV.store.has(recordKey(CART.email)), "one cart: record is written");
});

test("a preflight from the Fourthwall origin is allowed", async () => {
  const res = await worker.fetch(
    new Request(BASE + "/api/capture", { method: "OPTIONS", headers: { Origin: FOURTHWALL } }),
    env()
  );
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), FOURTHWALL);
});

test("/api/cart and /api/capture land on the same record", async () => {
  const e = env();
  for (const path of ["/api/cart", "/api/capture"]) {
    const res = await worker.fetch(
      new Request(BASE + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://lareina.homes" },
        body: JSON.stringify(CART)
      }),
      e
    );
    assert.equal(res.status, 200, path);
  }
  const keys = [...e.SIX_KV.store.keys()].filter((k) => k.startsWith("cart:"));
  assert.deepEqual(keys, ["cart:route@example.com"]);
});
