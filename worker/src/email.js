// The email. One idea, 60 words maximum, SIX's voice.
// English, Spanish, or both, chosen from the payload hints (Fourthwall does not
// send a locale in CART_ABANDONED_1H, so "auto" falls back to two languages).

const MAX_WORDS = 60;
const DEFAULT_CART_URL = "https://lareina.homes/cart";
const DEFAULT_SUPPORT = "maxmoneysix@gmail.com";

const SPANISH_HINT = /\b(mx|mexico|méxico|es|esp|espana|españa|spain|ar|cl|co|pe|ec|uy|py|bo|ve|gt|sv|hn|ni|cr|pa|do|pr|es-419|es-mx|es-us)\b/i;
const ENGLISH_HINT = /\b(us|usa|united states|ca|canada|gb|uk|au|nz|ie|en|en-us|en-gb)\b/i;

export function pickLocale(data, env = {}) {
  const mode = String(env.EMAIL_LOCALE_MODE || "auto").toLowerCase();
  if (mode === "en" || mode === "es" || mode === "both") return mode;

  const meta = data.metadata || {};
  const checkout = data.checkout || {};
  const hints = [
    data.cartOrigin,
    meta.locale,
    meta.language,
    meta.country,
    meta.countryCode,
    checkout.locale,
    checkout.country,
    checkout.shippingCountry,
    checkout.billingCountry
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (SPANISH_HINT.test(hints)) return "es";
  if (ENGLISH_HINT.test(hints)) return "en";
  return "both";
}

export function buildEmail({ event, env = {} }) {
  const data = (event && event.data) || {};
  const cartUrl = String(env.CART_URL || DEFAULT_CART_URL);
  const support = String(env.SUPPORT_EMAIL || DEFAULT_SUPPORT);
  const from = String(env.MAIL_FROM || `SIX at MAXMONEYSIX <${support}>`);
  const promo = String(env.PROMO_CODE || "").trim();
  const locale = pickLocale(data, env);
  const unsubscribe = `mailto:${support}?subject=unsubscribe`;

  const lines = copyFor(locale, { cartUrl, promo, unsubscribe });
  const text = lines.join("\n");
  const words = countWords(text);

  if (words > MAX_WORDS) {
    throw new Error(`email is ${words} words, limit is ${MAX_WORDS}`);
  }

  return {
    to: String(data.email || ""),
    from,
    replyTo: support,
    subject: subjectFor(locale),
    text,
    html: htmlFor(locale, { cartUrl, promo, unsubscribe, support }),
    headers: {
      "List-Unsubscribe": `<${unsubscribe}>`
    },
    meta: { locale, words }
  };
}

function subjectFor(locale) {
  if (locale === "es") return "Tu carrito sigue en MAXMONEYSIX";
  if (locale === "both") return "Your cart / Tu carrito — MAXMONEYSIX";
  return "Your cart is still at MAXMONEYSIX";
}

function copyFor(locale, { cartUrl, promo, unsubscribe }) {
  const promoEn = promo ? ` If you want it, code ${promo} works at checkout.` : "";
  const promoEs = promo ? ` Si lo quieres, el código ${promo} sirve al pagar.` : "";

  if (locale === "es") {
    return [
      "Hola, soy SIX de MAXMONEYSIX.",
      "Tu carrito sigue aquí. ¿Te reviso la talla o el envío antes de terminar?",
      `Carrito: ${cartUrl}`,
      "Responde a este correo y te contesto." + promoEs,
      "— SIX",
      `Baja de esta lista: ${unsubscribe}`
    ];
  }

  if (locale === "both") {
    return [
      "EN: Hi, it's SIX. Your cart is still here. Want a size or shipping check?",
      `EN: ${cartUrl}`,
      "ES: Hola, soy SIX. Tu carrito sigue aquí. ¿Te reviso la talla o el envío?",
      (promo ? `Code ${promo} at checkout / Código ${promo} al pagar. ` : "") + "Reply / Responde.",
      "— SIX",
      `Unsubscribe / Baja: ${unsubscribe}`
    ];
  }

  return [
    "Hi, it's SIX from MAXMONEYSIX.",
    "Your cart is still here. Want me to check the size or the shipping before you finish?",
    `Cart: ${cartUrl}`,
    "Just reply to this email and I'll answer." + promoEn,
    "— SIX",
    `Unsubscribe: ${unsubscribe}`
  ];
}

function htmlFor(locale, { cartUrl, promo, unsubscribe, support }) {
  const safeCart = escapeHtml(cartUrl);
  const safePromo = escapeHtml(promo);
  const safeSupport = escapeHtml(support);
  const body = locale === "es"
    ? [
        "<p>Hola, soy SIX de MAXMONEYSIX.</p>",
        "<p>Tu carrito sigue aquí. ¿Te reviso la talla o el envío antes de terminar?</p>",
        promo ? `<p>Si lo quieres, el código <strong>${safePromo}</strong> sirve al pagar.</p>` : ""
      ]
    : locale === "both"
      ? [
          "<p>Hi, it's SIX. Your cart is still here. Want a size or shipping check before you finish?</p>",
          "<p>Hola, soy SIX. Tu carrito sigue aquí. ¿Te reviso la talla o el envío antes de terminar?</p>",
          promo ? `<p>Code ${safePromo} at checkout. / Código ${safePromo} al pagar.</p>` : ""
        ]
      : [
          "<p>Hi, it's SIX from MAXMONEYSIX.</p>",
          "<p>Your cart is still here. Want me to check the size or the shipping before you finish?</p>",
          promo ? `<p>If you want it, code <strong>${safePromo}</strong> works at checkout.</p>` : ""
        ];

  return [
    '<div style="background:#f6f2e9;padding:24px;font-family:Helvetica,Arial,sans-serif;color:#1a1712;">',
    '<div style="max-width:520px;margin:0 auto;background:#fffdf7;border:1px solid #e3d9c2;border-radius:14px;padding:24px;">',
    body.join(""),
    `<p style="margin:18px 0;"><a href="${safeCart}" style="color:#7a5a12;">${locale === "es" ? "Volver al carrito" : "Back to your cart"}</a></p>`,
    '<p style="color:#5c5548;font-size:14px;">— SIX, MAXMONEYSIX</p>',
    `<p style="color:#8a8375;font-size:12px;margin-top:18px;">${escapeHtml(support)} &middot; <a href="${escapeHtml(unsubscribe)}" style="color:#8a8375;">${locale === "es" ? "Baja de esta lista" : "Unsubscribe"}</a></p>`,
    "</div></div>"
  ].join("");
}

export function countWords(text) {
  return String(text).trim().split(/\s+/).filter(Boolean).length;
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
