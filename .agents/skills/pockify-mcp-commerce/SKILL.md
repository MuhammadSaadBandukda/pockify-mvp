---
name: pockify-mcp-commerce
description: >-
  Use this skill whenever building, updating, or testing Pockify's Universal
  Remote MCP Server (/mcp/v1), its 9 approved commerce tools, MCP OAuth/token
  linking, evidence-based neutrality responses, or MCP security guardrails.
---

# Pockify Remote MCP Server Implementation Runbook

Use this skill **together with** the `build-mcp-server` skill (`build-mcp-server` provides MCP SDK transport, OAuth, and Claude/ChatGPT protocol specifics; this skill enforces Pockify's exact commerce contract).

## 1. Architecture & Endpoint
- Transport: **Remote Streamable HTTP MCP Server** (official MCP SDK) exposed at `/mcp/v1` (or `/api/mcp/v1` rewritten cleanly to `/mcp/v1`).
- **Thin Adapter Only:** Every MCP tool handler MUST call Pockify's shared Commerce Service functions (never duplicate SQL or pricing logic inside MCP handlers).
- Do NOT build a local MCPB or stdio-only server for production—Pockify is a cloud multi-tenant SaaS accessed remotely by Claude, ChatGPT, and other MCP clients.

## 2. Exact 9-Capability Tool Contract (14-Day MVP)
Keep the tool surface compact and well-typed (Zod schemas):

### Public Read-Only Tools (No Customer Token Required under Progressive Auth)
1. `list_categories` — Browse Pockify Master Categories (`parent_id?`).
2. `search_products` — Structured filters: `query?`, `category_id?`, `min_price_pkr?`, `max_price_pkr?`, `merchant_city?`, `min_rating?`, `in_stock_only?`, `sort_by?` (`price_asc` | `price_desc` | `rating_desc` | `newest`), `limit` (default 10, max 20), `page`.
3. `get_product_details` — Full product specs, images, single-level variations with live PKR prices & stock, merchant info, return policy, storefront URL.
4. `compare_products` — Accepts 2–5 `product_ids`; returns structured side-by-side factual comparison matrix.
5. `get_product_reviews` — Verified-buyer reviews with star rating, comment, date, and immutable order outcome tag (`Verified — Delivered`, `Verified — Not Delivered`, `Verified — Cancelled by Merchant`).
6. `get_merchant_profile` — Store name, `ai_verified`, city, store rating, fulfillment rate, shipping/return policy, storefront subdomain URL.

### Authenticated Personal Tools (Valid Customer Token Required)
7. Cart management: `view_cart`, `add_to_cart`, `update_cart_item`, `remove_cart_item` — Accepts ONLY IDs & positive integer `quantity` (NEVER prices or discounts). Returns cart grouped by Merchant with live DB PKR prices & stock warnings.
8. `initiate_checkout` — Re-validates live DB stock & prices, groups cart items by Merchant, creates single-use signed `checkout_session` token(s) (`expires_in: 30 min`), and returns itemized summary + secure storefront checkout URL(s) (`https://<store-slug>.<domain>/checkout?session=<token>`). **NEVER creates an order inside chat.**
9. `get_order_status` — Strictly filtered by authenticated `user_id`; returns own order status, items, PKR total, and merchant name.

## 3. Mandatory Evidence-Based Neutrality Rule
- Filter public queries strictly by: `store.status = 'ACTIVE' AND store.ai_verified = true AND product.status = 'PUBLISHED' AND product.ai_enabled = true`.
- Never inject paid boosts or hidden biased rankings.
- Include objective evidence in every product payload (`price_pkr`, `compare_at_price_pkr`, `in_stock`, `stock_quantity`, `verified_rating_avg`, `verified_review_count`, `merchant_name`, `merchant_city`, `merchant_rating_avg`, `merchant_fulfillment_rate`, `return_policy_summary`, `storefront_product_url`).
- Include explicit neutrality instruction in discovery tool descriptions/responses guiding the LLM to present factual, evidence-based comparisons without biased personal recommendations.

## 4. Security & Verification Checklist
Before marking MCP work complete, verify all 6 checks:
- [ ] Unverified (`ai_verified = false`), suspended, Draft, Archived, and `Storefront Only` products return zero results / `404`.
- [ ] Passing a fake `price_pkr` in `add_to_cart` is ignored; DB price is returned.
- [ ] Requesting `quantity > stock_quantity` or `stock_quantity = 0` returns structured `INSUFFICIENT_STOCK` / `OUT_OF_STOCK` error.
- [ ] Calling `get_order_status` with another user's `order_id` fails cleanly (`403`/`404`).
- [ ] No merchant private sales, KYC/CNIC, bank details, or other customers' PII ever appear in any MCP response.
- [ ] Basic per-IP / per-user rate limiting is active on `/mcp/v1`.
- [ ] End-to-end live test passes with an actual MCP client (MCP Inspector + Claude/ChatGPT).
