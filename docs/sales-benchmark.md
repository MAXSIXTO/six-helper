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
