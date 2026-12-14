# Cart recovery — SIX saves the cart, two emails, then silence

SIX asks one gentle question inside his panel: *"Want me to save this cart and
email it to you?"* / *"¿Quiero guardar tu carrito y enviártelo?"*. One field, one
button, a small **no thanks** link. It never sits over a buy button: it lives
inside the panel, under the replies.

The Worker (`src/index.js`) keeps one record per normalized email in Workers KV,
sends two reminders and never a third, and stops everything the moment the buyer
buys or asks us to stop.

## What happens

```
SIX panel            Worker                        KV record
----------           --------------------          ---------------------
POST /api/cart  ->   normalize + dedupe      ->    cart:<email>
                     capturedAt, items, lang
                     sent: []  stop: false

cron (*/15 min) ->   1 hour due?  send #1    ->    sent: [1h]
                     24 hours due? send #2   ->    sent: [1h, 24h], stop: true

POST /api/bought ->  stop = true, boughtAt   (thank-you page ping)
GET  /api/stop   ->  stop = true             (signed link in the email)
ORDER_PLACED     ->  stop = true             (Fourthwall webhook, optional)
```

- **One record per email.** The address is trimmed and lowercased, so
  `  Shopper@Example.COM ` and `shopper@example.com` are the same record with one
  capture time and one send history. A second capture updates the cart, not the
  clock.
- **Two emails, ever.** `sent.length` is the gate. After the second send the
  record is closed (`stop: true`) and no cron run can open it again.
- **Stop on buy.** The thank-you page posts `/api/bought` with the address the
  shopper saved. The signed unsubscribe link and the order webhook do the same.
- **A daily cap** (`DAILY_CAP`, default 90) keeps a free Resend plan under 100
  emails a day.

## The email

Short, plain, warm, in the shopper's language (`en`, `es`, or both). Item names
and prices from the captured cart, one button back to the cart, one line saying
*"You are getting this because you asked us to save your cart."*, and the stop
link. No urgency, no discount, no shipping promise, no pixel.

```
Hi, it's SIX from MAXMONEYSIX. You asked me to save this cart, so here it is:
LA REINA DEL CARTEL Hoodie — $69.99
LA REINA DE LA CASA planner — $40
Cart: https://lareina.homes/cart
No rush. I can check the size or the shipping for you.
You are getting this because you asked us to save your cart.
Unsubscribe: https://<worker>/api/stop?e=...&t=...
— SIX
```

## Endpoints

| Method | Path | What it does |
| --- | --- | --- |
| `POST` | `/api/cart` | `{ email, lang, items: [{name, price, qty}], product, url }` → one deduplicated record |
| `POST` | `/api/bought` | `{ email }` → stop every email for that record |
| `GET` | `/api/stop?e=&t=` | signed unsubscribe link, answers a small HTML page |
| `POST` | `/webhook/fourthwall` | unchanged: `CART_ABANDONED_1H`, plus `ORDER_PLACED` stops a record |
| `GET` | `/` | health: provider, KV bound, max emails |
| cron | `*/15 * * * *` | sends what is due, under the daily cap |

CORS allows `https://lareina.homes`, `https://www.lareina.homes` and localhost.

## Sending: one function, one env value

Every send goes through `sendMail()` in `src/send.js`, which asks
`getProvider(env)` for the provider. `MAIL_PROVIDER` is the only switch:
`resend` (default), `gmail`, or `capture` (prints the email, sends nothing).

Keys are Worker secrets. Nothing in this repo holds a key.

## What a person must do

1. **Cloudflare account + deploy.** `cd worker && npm install`, then
   `npx wrangler login` (opens a browser), then `npx wrangler deploy`.
2. **KV namespace.** `npx wrangler kv namespace create SIX_KV`, then paste the id
   it prints into `wrangler.toml` and deploy again.
3. **Resend account** at <https://resend.com> (free, 100 emails a day). Add the
   sending domain `lareina.homes` and create the DNS records it shows (SPF and
   DKIM). Create an API key.
4. **Secrets.** `npx wrangler secret put RESEND_API_KEY`,
   `npx wrangler secret put SIX_LINK_SECRET` (any long random string; it signs
   the unsubscribe links). No secret goes in this repo.
5. **Vars.** Set `PUBLIC_BASE_URL` to the deployed `https://...workers.dev` URL
   and `MAIL_FROM` to an address on the verified domain, then `npx wrangler deploy`.
6. **Fourthwall footer.** Paste the loader block from `loader.snippet.html` and
   add `data-six-cart-api="https://<worker-url>"` to that `<script>` tag. Save.
7. **Optional, worth it.** In Fourthwall → Settings → For developers → Webhooks,
   subscribe `ORDER_PLACED` to the same endpoint. Then a buyer is stopped even if
   the thank-you page never loads.

## Local check

```bash
node --test worker/test/*.test.mjs
```

Covers the dedupe, the 1 hour and 24 hour sends, the two-email cap, stop on buy,
the signed stop link, the order webhook, CORS, the daily cap and the bilingual
template. No account needed: the `capture` provider prints the email.
