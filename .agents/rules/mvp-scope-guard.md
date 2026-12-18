# 14-Day MVP Scope Guard

We are building a strict **14-day MVP prototype** with **2–3 junior developers**. Protect the deadline aggressively.

## DO NOT Build These Features Unless the User Explicitly Overrides Scope
- Online payment gateways (JazzCash, EasyPaisa, PayFast, Safepay, Stripe, card forms) — **MVP is COD only**.
- Per-merchant custom domain mapping (`mystore.pk`) & automated custom-domain SSL — **MVP uses wildcard subdomains on 1 Pockify domain connected to Vercel**.
- Merchant Staff / Employees & custom permission checkboxes — **MVP uses single Store Owner per store**.
- Pakistan KYC/CNIC document upload & verification pipeline — **MVP uses an Admin `ai_verified` ON/OFF toggle**.
- Coupon/promo codes, flash/automatic discounts, or discount stacking — **MVP uses Compare-at Sale Price only**.
- Multi-attribute product variation matrices (Size × Color) — **MVP uses single-level variations (e.g., Size OR Color)**.
- Subscription plans, Stripe/billing checkout, invoices, or `Finance Admin` role — **Deferred to Pre-Launch**.
- Third-party Pakistani courier APIs (TCS, Leopards, PostEx, Trax) — **Merchants self-handle delivery in MVP**.
- Multiple storefront themes, drag-and-drop page builder, WhatsApp toggle, Vacation Mode, or editable SEO forms — **MVP uses 1 configurable template + auto SEO/OG tags**.
- Unified Social Media Dashboard (IG/TikTok/FB APIs), Managed Ads, Pockify Academy, product videos, or multi-currency — **Post-Launch / Long-Term**.
- Any Pockify-owned AI chat UI / chatbot widget — **NEVER build a chatbot**.

## When Asked About Deferred Features
If a developer or user accidentally starts building a deferred feature during the 14-day sprint, gently remind them it is scheduled for Pre-Launch/Commercial Release in `docs/mvp-14-day-requirements.md` and ask whether they truly want to expand the 14-day scope before proceeding.
