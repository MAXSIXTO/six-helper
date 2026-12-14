// One KV record per normalized email. Deduplicated: the same address, typed
// twice with a different case, a trailing space or a different cart, is one
// record with one capture time and one send history.

export const KEY_PREFIX = "cart:";
export const MAX_SENDS = 2;
export const RECORD_TTL = 60 * 24 * 60 * 60; // 60 days, then the record goes

export function normalizeEmail(value) {
  const s = String(value == null ? "" : value).trim().toLowerCase();
  if (s.length < 6 || s.length > 254) return "";
  if (/\s/.test(s)) return "";
  // one @, a dot in the domain, no leading or trailing dot in either half
  if (!/^[^@.][^@]*@[^@.]+(\.[^@.]+)+$/.test(s)) return "";
  return s;
}

export function recordKey(email) {
  const clean = normalizeEmail(email);
  return clean ? KEY_PREFIX + clean : "";
}

export function cleanItems(items) {
  const list = Array.isArray(items) ? items : [];
  const out = [];
  for (const item of list.slice(0, 12)) {
    if (!item) continue;
    const name = String(item.name || item.title || "").trim().slice(0, 120);
    if (!name) continue;
    const price = String(item.price == null ? "" : item.price).trim().slice(0, 20);
    const qty = Math.max(1, Math.min(99, Number(item.qty || item.quantity || 1) || 1));
    out.push({ name, price, qty });
  }
  return out;
}

export function newRecord({ email, lang, items, url, product, now }) {
  const clean = normalizeEmail(email);
  return {
    email: clean,
    lang: lang === "es" ? "es" : lang === "both" ? "both" : "en",
    items: cleanItems(items),
    product: String(product || "").trim().slice(0, 120),
    url: String(url || "").trim().slice(0, 300),
    capturedAt: now,
    lastSeenAt: now,
    sent: [],
    stop: false,
    stopReason: "",
    boughtAt: 0
  };
}

// Same email again: keep the first capture time and the send history, take the
// newest cart, the newest language. A stopped record stays stopped.
export function mergeCapture(existing, incoming, now) {
  if (!existing) return newRecord({ ...incoming, now });
  const items = cleanItems(incoming.items);
  return {
    ...existing,
    lang: incoming.lang === "es" || incoming.lang === "both" ? incoming.lang : existing.lang || "en",
    items: items.length ? items : existing.items || [],
    product: String(incoming.product || existing.product || "").slice(0, 120),
    url: String(incoming.url || existing.url || "").slice(0, 300),
    lastSeenAt: now,
    returnedAt: existing.capturedAt ? now : 0
  };
}

export function stopRecord(record, reason, now) {
  if (!record) return record;
  return {
    ...record,
    stop: true,
    stopReason: String(reason || "stop"),
    stoppedAt: now,
    boughtAt: reason === "bought" ? now : record.boughtAt || 0
  };
}

export async function readRecord(kv, email) {
  if (!kv) return null;
  const key = recordKey(email);
  if (!key) return null;
  const raw = await kv.get(key);
  if (!raw) return null;
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return parsed && parsed.email ? parsed : null;
  } catch {
    return null;
  }
}

export async function writeRecord(kv, record) {
  const key = recordKey(record.email);
  if (!kv || !key) return false;
  await kv.put(key, JSON.stringify(record), { expirationTtl: RECORD_TTL });
  return true;
}

export async function deleteRecord(kv, email) {
  const key = recordKey(email);
  if (!kv || !key) return false;
  await kv.delete(key);
  return true;
}
