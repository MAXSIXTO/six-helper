// The cart email. Short, plain, warm, in the shopper's language. Item names and
// prices from the cart, one button back, one line saying why it arrived, and the
// stop link. No urgency, no discount, no shipping promise.
import { linkSecret, linkToken } from "./token.js";

const DEFAULT_CART_URL = "https://lareina.homes/cart";
const DEFAULT_SUPPORT = "maxmoneysix@gmail.com";
// One language stays under 80 words; the two-language fallback under 110.
const MAX_WORDS = 110;

export function money(value) {
  const s = String(value == null ? "" : value).trim();
  if (!s) return "";
  if (/^\$/.test(s)) return s;
  if (/^[0-9]+(\.[0-9]{1,2})?$/.test(s)) {
    const [whole, cents] = s.split(".");
    return `$${whole}${cents ? "." + (cents.length === 1 ? cents + "0" : cents) : ""}`;
  }
  return s.slice(0, 20);
}

export function itemLine(item) {
  const name = String((item && item.name) || "").trim().slice(0, 120);
  if (!name) return "";
  const price = money(item.price);
  const qty = Number(item.qty || item.quantity || 1) || 1;
  return `${name}${price ? " \u2014 " + price : ""}${qty > 1 ? " \u00d7 " + qty : ""}`;
}

export function cartLines(record) {
  const list = Array.isArray(record.items) ? record.items : [];
  const lines = list.map(itemLine).filter(Boolean).slice(0, 8);
  if (!lines.length && record.product) lines.push(String(record.product).slice(0, 120));
  return lines;
}

export async function buildCartEmail(record, step, env = {}) {
  const lang = record.lang === "es" ? "es" : record.lang === "both" ? "both" : "en";
  const cartUrl = String(env.CART_URL || record.url || DEFAULT_CART_URL);
  const support = String(env.SUPPORT_EMAIL || DEFAULT_SUPPORT);
  const from = String(env.MAIL_FROM || `SIX at MAXMONEYSIX <${support}>`);
  const secret = linkSecret(env);
  const token = secret ? await linkToken(record.email, secret) : "";
  const base = String(env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");
  const stop = base && token
    ? `${base}/api/stop?e=${encodeURIComponent(record.email)}&t=${token}`
    : `mailto:${support}?subject=${encodeURIComponent("stop emails")}`;

  const lines = cartLines(record);
  const subject = subjectFor(lang, step);
  const text = [introFor(lang, step), ...lines, cartLineFor(lang, cartUrl), noteFor(lang, step), reasonFor(lang), stopLineFor(lang, stop), "\u2014 SIX"].join("\n");

  return {
    to: record.email,
    from,
    replyTo: support,
    subject,
    text,
    html: htmlFor(lang, { step, lines, cartUrl, stop, support }),
    headers: {
      "List-Unsubscribe": `<${stop}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"
    },
    meta: { lang, step, words: countWords(text), cartUrl, stop }
  };
}

export function countWords(text) {
  return String(text).trim().split(/\s+/).filter(Boolean).length;
}

export function withinBudget(text) {
  return countWords(text) <= MAX_WORDS;
}

export function wordBudget(lang) {
  return lang === "both" ? MAX_WORDS : 80;
}

function subjectFor(lang, step) {
  if (lang === "es") return step === 2 ? "Tu carrito sigue aquí, sin prisa" : "Guardé tu carrito de MAXMONEYSIX";
  if (lang === "both") return step === 2 ? "Your cart / Tu carrito \u2014 no rush" : "I saved your cart / Guardé tu carrito";
  return step === 2 ? "Your cart is still here, no rush" : "I saved your cart at MAXMONEYSIX";
}

function introFor(lang, step) {
  if (lang === "es") {
    return step === 2
      ? "Hola, soy SIX otra vez. Último mensaje sobre este carrito."
      : "Hola, soy SIX de MAXMONEYSIX. Me pediste guardar este carrito, así que aquí está:";
  }
  if (lang === "both") {
    return step === 2
      ? "Hi, it's SIX again. Last note from me about this cart. / Hola, soy SIX otra vez. Último mensaje sobre este carrito."
      : "Hi, it's SIX. You asked me to save this cart, so here it is: / Hola, soy SIX. Me pediste guardar este carrito, así que aquí está:";
  }
  return step === 2
    ? "Hi, it's SIX again. Last note from me about this cart."
    : "Hi, it's SIX from MAXMONEYSIX. You asked me to save this cart, so here it is:";
}

function cartLineFor(lang, cartUrl) {
  if (lang === "es") return `Carrito: ${cartUrl}`;
  if (lang === "both") return `Cart / Carrito: ${cartUrl}`;
  return `Cart: ${cartUrl}`;
}

function noteFor(lang, step) {
  if (lang === "es") return step === 2 ? "Sin prisa. Si no es para ti, no pasa nada." : "Sin prisa. Si quieres, te reviso la talla o el envío.";
  if (lang === "both") return step === 2 ? "No pressure. / Sin prisa." : "No rush. I can check the size or the shipping. / Sin prisa. Te reviso la talla o el envío.";
  return step === 2 ? "No pressure. If it is not for you, that is fine." : "No rush. I can check the size or the shipping for you.";
}

function reasonFor(lang) {
  if (lang === "es") return "Recibes esto porque nos pediste guardar tu carrito.";
  if (lang === "both") return "You are getting this because you asked us to save your cart. / Recibes esto porque nos pediste guardar tu carrito.";
  return "You are getting this because you asked us to save your cart.";
}

function stopLineFor(lang, stop) {
  if (lang === "es") return `Baja de esta lista: ${stop}`;
  if (lang === "both") return `Unsubscribe / Baja: ${stop}`;
  return `Unsubscribe: ${stop}`;
}

function htmlFor(lang, { step, lines, cartUrl, stop, support }) {
  const safeCart = escapeHtml(cartUrl);
  const safeStop = escapeHtml(stop);
  const safeSupport = escapeHtml(support);
  const button = lang === "es" ? "Volver al carrito" : lang === "both" ? "Back to your cart" : "Back to your cart";
  const intro = escapeHtml(introFor(lang, step));
  const note = escapeHtml(noteFor(lang, step));
  const reason = escapeHtml(reasonFor(lang));
  const list = lines.map((line) => `<li style="margin:0 0 6px;">${escapeHtml(line)}</li>`).join("");
  return [
    '<div style="background:#f6f2e9;padding:24px;font-family:Helvetica,Arial,sans-serif;color:#1a1712;">',
    '<div style="max-width:520px;margin:0 auto;background:#fffdf7;border:1px solid #e3d9c2;border-radius:14px;padding:24px;">',
    `<p style="margin:0 0 12px;font-size:16px;line-height:1.5;">${intro}</p>`,
    list ? `<ul style="margin:0 0 14px;padding:0 0 0 20px;color:#3b352b;">${list}</ul>` : "",
    `<p style="margin:0 0 16px;"><a href="${safeCart}" style="display:inline-block;background:#1a1712;color:#f6f2e9;text-decoration:none;padding:11px 18px;border-radius:10px;font-weight:700;">${button}</a></p>`,
    `<p style="margin:0 0 12px;color:#4a4438;font-size:15px;line-height:1.5;">${note}</p>`,
    '<p style="margin:0 0 4px;color:#5c5548;font-size:15px;">\u2014 SIX</p>',
    `<p style="margin:18px 0 0;color:#8a8375;font-size:12px;line-height:1.5;">${reason}<br>${safeSupport} &middot; <a href="${safeStop}" style="color:#8a8375;">${lang === "es" ? "Baja de esta lista" : "Unsubscribe"}</a></p>`,
    "</div></div>"
  ].join("");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}
