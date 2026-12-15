# SIX sales benchmark and rollout, 2026-12-15

## Evidence (vendor reported; not comparable worldwide revenue rankings)
- REP AI / Cabana Life (apparel): 5.4x assisted conversion lift; 34% conversion on in-chat add-to-cart, 7.3x reported ROI. https://www.hellorep.ai/case-studies/how-cabana-lifes-ai-concierge-jess-recovered-weekend-sales-and-lifted-conversion-5-4x
- REP AI / Charlie B: product and checkout guidance, recovered orders and in-chat cart additions. https://www.hellorep.ai/case-studies/how-charlie-b-collection-turned-ticket-overload-into-an-8-3x-return-with-rep-ai
- REP AI feature breakdown: live product data, proactive prompts, cart tools, contextual answers. https://help.hellorep.ai/hc/en-us/articles/41178534839186-What-is-the-REP-AI-shopping-assistant
- Gorgias report: 14% attributed conversation-to-order rate, 47% higher assisted order value, 1.9% influenced online GMV. https://www.gorgias.com/research/ai-shopping-assistants-are-now-officially-influencing-sales
- Constructor: +16% revenue per visitor, +12% conversion, +5% average order value for its shopping agent. https://info.constructor.com/agentic-commerce-demo
- Baymard independent checkout research: unclear delivery and unexpected account requirements contribute to abandonment. https://baymard.com/research/checkout-usability

## Implementation
Live same-origin collection data, multi-intent budget/color/type filtering, listed-from price and native links, Spanish, matching garment, no-match handling, garment measurement advice, preserving opt-in cart recovery and mascot. No added model fees. No automatic cart changes; no new tracking. Product listing data does not prove variant availability, delivery, or total price; the retail product page and checkout remain authoritative.

## Criteria for beating generic assistants on this store
1. Measure recommendation clicks, add-to-cart after assistance, checkout completion, AOV and net profit per eligible session, not total chat engagement.
2. Compare randomized eligible sessions with and without the expanded sales assistance; keep the same traffic, stock and promotions. Do not count orders merely because chat opened.
3. Improve only after evidence. Add approved, privacy-aware attribution, exact product-level measurements/variant lookup, native cart actions, and verified recovery attribution. Do not add paid AI or coupons without approval. Do not send extra recovery emails without consent.
4. Validate English and Spanish conversations, gift budgets, no matches, size, shipping, human handoff, product links, opt-out and purchase suppression. Mobile layout must not cover checkout controls.

## Current status
29 automated widget/docking/knowledge checks passed. On live storefront, the prior mixed intent gift query now produces two matching hoodies within budget, Spanish equivalent works, and no-match flow refuses to exceed budget. Checkout purchase and recovery delivery have not been exercised by a real customer. No proof of competitor outperformance until sufficient sales data exists.


## Close-and-measure release
- Native cart assistant on product pages: shoppers explicitly choose available options and press Add to Cart; the shop's existing product button performs the action. A fresh native cart announcement confirms success. No payment submission or independent cart.
- Recommendation cards link to the product page with the open-on-arrival SIX picker. Product-level sizing reads the actual published Fourthwall chart, including its active measurement units; it compares flat garment widths rather than inferring fit from height or weight.
- Once-per-tab, dismissible product sizing invitation, with no automatic modal and no urgency. A shopper's brief color-only followup preserves their previous product category and budget. Outfit budgets include the starting item's listed price.
- Fourthwall's built-in three reminders are already enabled. New custom capture is disabled by default to avoid introducing a second reminder series. Existing saved records and purchase suppression are retained; no changes to backend infrastructure or payment settings. The native cart reminder system still needs a real delivery/purchase observation.
- Navigation from SIX appends fixed campaign labels to supported product/cart links (no identity, chat text or private shopper information). Existing UTM source on the current URL is preserved, but Fourthwall may attribute an assisted navigation as a new campaign touch. This is directional attribution, not evidence of incremental sales; direct native button adds and returning sessions are not all attributed. Read Fourthwall's Sales by UTM Parameters and Conversion Rates reports weekly. Track paid orders, revenue, and net profit, not merely cart creation.
- Automated tests use fixtures and mocked mail, not live customer records. Incremental lift and actual recovery delivery cannot be tested without consenting shoppers and genuine sales. Compare against an appropriately sized control after traffic increases.

Live QA refinement: suppress the old asynchronous greeting when the shopper intentionally opens the native purchase picker, wrap toolbar controls, clear stale picker forms, and display published product-specific shipping and exchange terms. The shop's exact cart/checkout remains the final authority.
