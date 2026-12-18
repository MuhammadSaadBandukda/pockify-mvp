---
name: pockify-multi-tenant-guard
description: >-
  Use this skill whenever designing or modifying Pockify database schemas,
  Next.js wildcard subdomain middleware, Clerk/Supabase auth guards,
  store-scoped APIs, or atomic COD checkout and inventory transactions.
---

# Pockify Multi-Tenant & Transaction Safety Runbook

Follow this procedure whenever touching tenancy, routing, auth, inventory, or checkout code.

## 1. Wildcard Subdomain Routing (Vercel + 1 Pockify Domain)
1. Extract the incoming `host` header in middleware/proxy (`request.headers.get('host')`).
2. Support local development cleanly (`urbanwear.localhost:3000` AND fallback query/path dev testing if needed) alongside production (`urbanwear.<pockify-domain>`).
3. Exclude reserved hosts and root domain (`<pockify-domain>`, `www.<pockify-domain>`, `admin.*`, `api.*`, `mcp.*`, `*.vercel.app` root) so the main Pockify app, Merchant Dashboard, Admin Panel, and `/mcp/v1` never collide with storefront routing.
4. Rewrite valid `<store-slug>.<pockify-domain>/...` requests internally to `/store/<store-slug>/...` so all storefront pages live cleanly under one route tree.
5. When a store's `status === 'SUSPENDED'`, render a clean unavailable notice on storefront routes and reject all cart/checkout writes (`403 STORE_SUSPENDED`), while keeping Merchant Dashboard order-tracking routes readable for existing in-progress orders.

## 2. Store-Scoped Authorization Checklist
Before finalizing any Merchant API route or Server Action, verify every item:
- [ ] User identity is read from verified Clerk/Supabase session on the server.
- [ ] `store_id` ownership is verified (`stores.owner_user_id === currentUser.id`) inside a shared helper (e.g., `requireStoreOwner(userId, storeId)`).
- [ ] Every `SELECT`, `UPDATE`, and `DELETE` on store-owned tables includes `WHERE store_id = $storeId`.
- [ ] Suspended store cannot accept new orders or appear in MCP search, but Store Owner can still list and advance status of existing in-progress orders.

## 3. Atomic COD Order Placement Checklist
1. Validate customer delivery fields (Name, Pakistani phone format, City, Address).
2. Re-fetch every item's authoritative `price_pkr` (using `compare_at_price_pkr` / sale price logic from DB) and `store.flat_shipping_fee_pkr`.
3. Open a single DB transaction:
   - Verify store is `ACTIVE` and every product is `PUBLISHED`.
   - Atomically decrement stock (`stock_quantity = stock_quantity - qty WHERE stock_quantity >= qty`). Abort & rollback immediately if any item fails.
   - Insert `order` (with `order_source = 'STOREFRONT' | 'AI_PLUGIN'`, `payment_method = 'COD'`, `status = 'PENDING'`, snapshotted totals & address) and `order_items`.
   - If initiated from an MCP `checkout_session`, mark `checkout_sessions.used_at = NOW()` and clear those ordered items from the customer's cart.
4. Commit transaction and return order confirmation number.

## 4. Verification Before Finishing
- Test cross-store isolation: Store A owner requesting Store B product/order returns `403`.
- Test reserved slug rejection (`admin`, `mcp`, `www`).
- Test `stock_quantity = 0` blocks add-to-cart and checkout on both Storefront and MCP.
- Test concurrent order attempt on last `1` unit succeeds once and rejects the second cleanly.
