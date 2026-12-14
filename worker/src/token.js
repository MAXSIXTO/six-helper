// The unsubscribe link carries the email and a short signature of it, so the
// Worker can stop a record without a token table in KV.
import { normalizeEmail } from "./store.js";

const encoder = new TextEncoder();

async function hmacHex(text, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(text));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function linkSecret(env = {}) {
  return String(env.SIX_LINK_SECRET || env.FOURTHWALL_WEBHOOK_SECRET || "");
}

export async function linkToken(email, secret) {
  const clean = normalizeEmail(email);
  if (!clean || !secret) return "";
  const digest = await hmacHex("six-stop:" + clean, secret);
  return digest.slice(0, 32);
}

export async function tokenOk(email, token, secret) {
  const want = await linkToken(email, secret);
  if (!want || !token) return false;
  const got = String(token).trim();
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i += 1) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}
