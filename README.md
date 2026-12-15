# SIX - the MAXMONEYSIX standing mascot

SIX is the little dude at the counter of **lareina.homes** (Fourthwall shop
MAXMONEYSIX, black and gold, English and Spanish). He stands bottom right, breathes,
waves, winks, thinks while he composes an answer and talks while it types out.

Free to run. No AI API, no key, no framework, no analytics, no cookie.

## Shipped files (jsDelivr, `@main`)

| File | What it is |
| --- | --- |
| `six.min.js` | The whole widget: CSS, UI, mascot states, bilingual reply engine. |
| `mascot-stand.png` | Default pose, arms down. |
| `mascot-hello.png` | Waving, big smile. |
| `mascot-wink.png` | Wink, sunglasses down. |
| `mascot-idle.png` | Idle stage pose, hand at the sunglasses. |
| `mascot-think.png` | Hand on chin, used while SIX composes. |
| `mascot-talk.png` | Talking pose, used while the reply types. |
| `mascot-face.png` | Headshot for the panel header. |
| `loader.snippet.html` | Footer loader, 384 characters. |

## What he does

- Stands bottom right at all times: 168 px tall on desktop, 128 px on phones, feet on
a soft gold glow. Breathe (bob 1.5% 4 s), weight shift (6 s), head tilt (2 deg).
- Waves on load, after 10 s of quiet then an input, on scroll stop and when the tab
comes back after 60 s. Wave is stand -> hello (with a 4 deg hand sweep) -> wink ->
stand, crossfaded 140 ms. Never while the panel is open or while he talks. Never
more than once every 15 s. Stops after 90 minutes idle.
- First visit bubble: "Hey, boss. Looking for something special?" / "Hola, jefe.
¿Busca algo especial?", 4 s, remembered in `localStorage` as `six.welcomed`.
- Panel: 380 px on desktop, 82 vh bottom sheet on phones, headshot and name in the
header, think and talk poses in the 96 px stage.
- Voice off by default, mic only where the browser has SpeechRecognition.
- `prefers-reduced-motion`: no bob, no wave, no wink, stand only.
- He measures every add-to-cart and buy button and lifts himself clear.

## Facts he must get right

- LA REINA DE LA CASA planner: **$40**, zip, instant download, code **MAXMONEY6**.
- HUSTLE BOT: **$30**, the full working app. Tees: **$22 to $49.99**.
- Flagship hoodie: **$69.99**. Free shipping is **US only**.
- No promise to email a file, a code or a discount. No Payhip, no Paybook, no coupons.
- Chest width, laid flat, inches: S 20 - M 21 - L 23 - XL 25 - 2XL 26 - 3XL 28.

## Sources

| Path | What it is |
| --- | --- |
| `src/six-widget.js` | Readable source of `six.min.js`. |
| `src/knowledge.json` | Every fact and every line, both languages. |
| `src/build.mjs` | Inlines the copy, strips comments, writes `six.min.js`. |
| `tools/cutout.js` | Cuts the studio background off the mascot renders. |
| `tests/preview.html` | Offline test page with a fake product and a sticky bar. |
| `tests/knowledge.test.mjs` | Facts, tone, art, wave and loader tests. |
| `worker/` | Cloudflare Worker for the `CART_ABANDONED_1H` email. |

```bash
npm i sharp
npm run art     # raw/*.png -> mascot-*.png
npm run build   # src -> six.min.js
npm test        # node only
npm run serve   # http://localhost:3000/tests/preview.html
```

## Sales Concierge upgrade (Dec 2026)

Part 5 is a local, deterministic shopping concierge, not a paid AI model. It reads the public `/collections/all` catalogue at request time (three-minute in-memory cache), matches product type, color, theme and shopper budget, and offers linked product cards. It offers complementary garments, cheaper alternatives and size-guide assistance; English and Spanish use the same matching logic. No new tracking or customer data transmission was added. Native product pages handle size, color, stock and checkout; there is no new direct cart mutation. The existing separately deployed cart-recovery worker and opt-in capture are unchanged.

`src/parts/p5.js` is the readable source; `dist/six.p5.js` ships it unchanged. Parts 1–3 remain dist-only in this repository. The `salesInput` hook in p3 takes precedence only for discovery intents; legacy support remains the fallback. The loader requires all five parts, pinned to the new release commit.


## Native sales closing release

Part 6 adds verified product-page native option selection, explicit add-to-cart,
actual product-specific size charts, one gentle sizing invitation per tab, and
campaign-labelled recommendation/cart links. No extra API service or recurring
expense. Fourthwall's native recovery is used while custom capture is disabled
by default; historical purchase suppression is kept. See
[the sales benchmark and verification notes](docs/sales-benchmark.md).
