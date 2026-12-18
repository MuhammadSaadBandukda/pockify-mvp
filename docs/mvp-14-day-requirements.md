# Pockify — 14-Day MVP Requirements Specification

> **Document Purpose:** Actionable engineering and product specification for building the **Pockify 14-Day MVP Prototype**.
> **Relationship to Full PRD:** This document isolates ONLY the confirmed **14-day submission scope** from Discovery Phases A–F so your team can start prototyping immediately. Full commercial PRD discovery (Phases G–M) is safely paused in [discovery-registers.md](file:///D:/Personal/projects/pockify/prd/discovery-registers.md) and will resume later.
> **Team Profile:** 5 members (**2–3 junior developers** + **2 non-developers**, with senior mentorship available as needed).

---

## 1. MVP Goal & Architectural Non-Negotiables

### What Success Looks Like in 14 Days
A working, live, testable multi-tenant commerce prototype where:
1. Multiple **Merchants** sign up, create isolated stores on **Pockify subdomains** (`storename.pockify.pk`), add products with basic variations/sale prices/images, and manage Cash on Delivery (**COD**) orders.
2. A **Pockify Admin** approves verified merchants for AI discovery, manages Master Categories, and handles product moderation.
3. A **Customer** shops either directly on a Merchant's storefront **OR** inside a **third-party LLM (Claude / ChatGPT / MCP client)** connected to Pockify's **Universal Remote MCP Server (`/mcp/v1`)**—discovering and comparing unbiased, evidence-backed products across multiple verified merchants, managing a cart, and completing a **COD** order outside the chat via a secure checkout link.
4. Verified buyers can leave **1–5 star + text reviews** (including non-delivery protection tags).

### Hard Architectural Boundaries (Non-Negotiable)
- **NO Pockify Chatbot:** Pockify does **NOT** build its own AI chat UI. Third-party LLMs provide the conversational interface.
- **Pockify Is Sole Commerce Authority:** The LLM can **never** determine or override prices, discounts, stock, order status, or merchant eligibility. All calculations and validations run strictly on Pockify's backend.
- **Zero Duplicated Logic:** The MCP Server (`/mcp/v1`) must be a **thin adapter** calling the exact same Commerce Backend services/APIs used by Storefronts.
- **No Silent Ordering Inside Chat:** The LLM can never place a final order directly in chat; `initiate_checkout` only generates a time-limited, server-validated checkout link where the human customer reviews and confirms the order.

---

## 2. Strict Scope Boundary (Protect Your 14-Day Deadline!)

### IN SCOPE — Build in 14 Days `[CONFIRMED]`
| Area | 14-Day MVP Scope |
|---|---|
| **Auth & Identity** | Managed Auth (**Clerk** or **Supabase Auth**); unified User account (Customer + Merchant); one Merchant can own 1..N Stores; single Store Owner per store. |
| **Multi-Tenancy & URLs** | Strict `store_id` isolation; **wildcard subdomains** (`storename.<pockify-domain>`) via **1 Pockify domain attached to Vercel DNS** (free wildcard SSL) + reserved subdomain blocklist (`admin`, `api`, `www`, `mcp`, `checkout`, `app`, `auth`). |
| **Storefront** | **1 clean, mobile-first configurable template** (logo, banner, primary color, bio, contact); core pages (Home, Catalog/Collections, Product Detail, Cart, Checkout, Order Confirmation, About/Contact/Policy); auto SEO URLs + OG social preview meta tags; **"Powered by Pockify"** footer badge. |
| **Merchant Dashboard** | Self-service store creation immediately; manage store branding, Master Category + custom Store Collections, products, **basic single-level variations** (e.g., Size OR Color with variant SKU/price/stock), 5–8 images + cover photo, Compare-at/Sale price, search keywords/tags, Draft/Published/Archived states, **Storefront Only vs. Storefront + AI Plugin** toggle, auto Out-of-Stock at `0`, COD order management with **Storefront vs. AI Plugin** source badge. |
| **Catalog & Reviews** | Admin-managed **Pockify Master Categories**; separate merchant listings (no canonical merging); basic **Verified-Buyer Reviews** (1–5 stars + short text, unlocked on `Delivered` OR `Not Delivered / Disputed / Cancelled by Merchant` with clear status tag); basic banned-keyword check + customer **Report Product** button. |
| **Admin Panel** | **Super Admin** + **Operations/Support Admin** *(tentative pending senior review)*: approve/revoke **"AI Discovery Verified"** toggle per store, manage Master Categories, review reported products & takedown, suspend/disable a store. |
| **Payments & Delivery** | **Cash on Delivery (COD) only**; **Merchant self-handles delivery**. |
| **Universal Remote MCP Server** | Official MCP SDK, `/mcp/v1`, **9 approved capabilities** (6 public read-only + 3 authenticated personal tool groups), Progressive Auth preferred (or OAuth fallback), evidence-based neutrality payloads, hard safety guardrails, basic rate limiting, Strict Never-Expose Privacy Wall. |

### STRICTLY OUT OF SCOPE — Do NOT Build in 14 Days! (Saved for Pre-Launch / Later)
- Online payment gateways (JazzCash, EasyPaisa, PayFast, Safepay, cards) → *Pre-Launch*
- Custom merchant domains (`mystore.pk`) & automated custom SSL → *Pre-Launch*
- Merchant Staff / Employees & custom checkbox permissions → *Pre-Launch*
- Full Pakistan KYC document upload/CNIC verification workflow → *Pre-Launch (MVP uses Admin verification toggle)*
- Coupon/promo codes, flash/automatic discounts & stacking rules → *Pre-Launch (MVP uses Compare-at Sale Price only)*
- Multi-attribute variations (e.g., Size × Color matrix) → *Pre-Launch (MVP uses single-level variations)*
- Finance Admin role, subscription billing/plan enforcement & invoices → *Pre-Launch*
- Storefront WhatsApp toggle, Coming Soon / Vacation modes, editable SEO fields → *Pre-Launch*
- Review photos, helpful votes, merchant review replies → *Pre-Launch*
- Full OAuth 2.1 Dynamic Client Registration (if managed auth provides simpler verified token/OAuth link for MVP) → *Pre-Launch*
- Multiple storefront templates (3–5 themes), third-party courier APIs (TCS/Leopards/PostEx) → *Commercial Release*
- Unified Social Media Dashboard (IG/TikTok/FB), product short videos, Roman-Urdu semantic search → *Post-Launch (P2)*
- Drag-and-Drop Builder, Managed Ads, Pockify Academy, Pockify Courier Services, International/Multi-Currency → *Long-Term (P3)*

---

## 3. Confirmed MVP Checkout & Order Rules `[CONFIRMED — 14-DAY MVP]`

> **Note:** These rules are locked for the **14-day MVP** so developers can build immediately. Long-term commercial checkout architecture (Central vs. Merchant vs. Hybrid) and advanced shipping rules remain open for full-product discovery in **Phase G–H**.

### Rule A: MVP Checkout Handoff for Single & Multi-Vendor AI Carts `[CONFIRMED — 14-DAY MVP]`
- **How it works for the 14-Day MVP:**
  - Pockify stores a persistent **Customer Cart** linked to the logged-in Pockify Customer Account (accessible from the MCP server).
  - When the customer calls `initiate_checkout` in ChatGPT/Claude, Pockify validates live prices & stock and **groups items by Store/Merchant**, returning **one time-limited, pre-filled checkout link per Merchant storefront** (e.g., `https://urbanwear.pockify.pk/checkout?session=<signed_token>` — 1 link if all items are from 1 store; 2 links if items come from 2 stores).
  - Opening the link loads the exact validated items + PKR total on that Merchant's storefront checkout page, where the human shopper enters/confirms their Pakistani delivery address & phone number and clicks **"Place COD Order"**.
- **Why this works for 14-Day MVP:** Zero split-payment/parent-child order complexity, reuses the exact same Merchant Storefront Checkout screen, and lets shoppers complete COD orders reliably.

### Rule B: MVP COD Order Statuses & Flat PKR Delivery Fee `[CONFIRMED — 14-DAY MVP]`
- **Order Status Flow:** `Pending` → `Confirmed` → `Dispatched` → `Delivered` *(plus exception states: `Cancelled by Customer` [only while `Pending`], `Cancelled by Merchant`, and `Not Delivered / Disputed`)*.
- **Shipping Charge Rule:** Each Merchant sets **one flat PKR delivery fee** in store settings (e.g., `PKR 200` or `PKR 0` for free shipping).

---

## 4. Detailed Functional Requirements & Acceptance Criteria (14-Day MVP)

### FR-MVP-01: Unified Authentication & Multi-Store Tenancy `[CONFIRMED]`
- **Roles in MVP:** `Super Admin`, `Operations/Support Admin`, `Merchant (Store Owner)`, `Customer`, `Guest Shopper`.
- **Functional Rules:**
  - Authentication powered by a managed provider (**Clerk** or **Supabase Auth**).
  - One registered User can shop as a Customer and/or create and own **1 or more Stores**.
  - Every store-scoped database table (`products`, `variants`, `collections`, `orders`, `store_customers`, etc.) MUST include a `store_id` foreign key and enforce server-side ownership checks on every read/write API route.
- **Acceptance Criteria:**
  - [ ] A user can register, log in, create Store A and Store B under one login, and switch between them in the Merchant Dashboard.
  - [ ] Attempting to edit/delete a product or view an order belonging to Store B while authenticated as Store A's owner returns `403 Forbidden`.
  - [ ] Unauthenticated requests to any Merchant or Admin endpoint return `401 Unauthorized`.

### FR-MVP-02: Wildcard Subdomain Storefront & Template `[CONFIRMED]`
- **Functional Rules:**
  - Hosting uses **Vercel** with **1 Pockify-owned custom domain** attached to Vercel DNS (enabling native wildcard subdomain routing `*.<pockify-domain>` + automatic free wildcard SSL; note `.vercel.app` alone cannot host nested wildcard subdomains).
  - Each active store is accessible at `https://<store-slug>.<pockify-domain>` (e.g., `https://urbanwear.pockify.pk`).
  - Store slugs must be lowercase alphanumeric + hyphens, unique, and checked against a **reserved blocklist** (`www`, `admin`, `api`, `mcp`, `app`, `auth`, `checkout`, `support`, `blog`, `pockify`).
  - Uses **1 mobile-responsive configurable template** allowing the merchant to set Store Name, Logo, Hero Banner, Primary Brand Color, Short Bio, City, Contact Info, and Return/Shipping Policy text.
  - Pages included: Home, Catalog/Collection, Product Detail (with variant selector & verified reviews), Cart, COD Checkout, Order Confirmation, About/Contact/Policy.
  - Auto-generates clean product URLs, SEO `<title>` / `<meta description>`, and OpenGraph (`og:title`, `og:image`, `og:description`) tags for rich WhatsApp/Facebook previews.
  - Displays a subtle **"Powered by Pockify"** badge in the storefront footer.
  - Suspended/disabled stores render a clean **"This store is currently unavailable"** message and block all checkout actions.
- **Acceptance Criteria:**
  - [ ] Creating a store with slug `urbanwear` immediately makes `urbanwear.pockify.pk` live and renders the merchant's logo, banner, and published products.
  - [ ] Attempting to register slug `admin` or `mcp` is rejected with a clear validation error.
  - [ ] Sharing a product link renders OpenGraph tags containing the product title, PKR price, and cover image URL.
  - [ ] Visiting a suspended store's subdomain shows the unavailable message and returns errors on cart/checkout API calls.

### FR-MVP-03: Product Management, Basic Variations, Sale Pricing & Inventory `[CONFIRMED]`
- **Functional Rules:**
  - Merchants create/edit products with: Title, Description, **1 Pockify Master Category** (required), optional **Store Collections**, Search Keywords/Tags (English/Roman Urdu), Regular Price (PKR), optional Compare-at/Sale Price (PKR, must be `< Regular Price`), Status (`Draft`, `Published`, `Archived`), and Channel Visibility (`Storefront Only` vs. `Storefront + Pockify AI Plugin`).
  - Media: **1 to 8 images** per product with 1 designated cover image (file type JPEG/PNG/WebP + max size limit enforced).
  - **Basic single-level variations:** A product may either have no variants (single SKU/stock) OR a single variation axis (e.g., `Size: S, M, L` or `Color: Black, White`) where each variant has its own SKU, price override, and integer `stock_quantity >= 0`.
  - **Automated Stock Enforcement:** When `stock_quantity == 0`, the variant/product is automatically marked **Out of Stock** and blocked from adding to cart or ordering on both Storefront and MCP.
  - **Low-Stock Indicator:** Dashboard highlights any product/variant where `stock_quantity <= low_stock_threshold` (default `5`).
  - **Atomic Stock Decrement:** Placing a COD order decrements stock inside a database transaction (`WHERE stock_quantity >= ordered_qty`) to prevent overselling if Storefront and AI shoppers order simultaneously.
- **Acceptance Criteria:**
  - [ ] A product in `Draft`, `Archived`, or `Storefront Only` state NEVER appears in MCP search results.
  - [ ] Setting variant stock to `0` immediately disables checkout on both the storefront and MCP (`OUT_OF_STOCK` error).
  - [ ] Two simultaneous order attempts for the last 1 unit result in exactly 1 succeeded order and 1 rejected out-of-stock error.

### FR-MVP-04: Merchant Onboarding, Admin Panel & AI Verification Gate `[CONFIRMED]`
- **Functional Rules:**
  - New merchants can build and publish their standalone storefront immediately (self-service).
  - Every store starts with `ai_verified = false` (does NOT appear in MCP AI search).
  - **Admin Panel (`Super Admin` + `Operations/Support Admin`):**
    - View list of all stores; toggle **`AI Discovery Verified` (`true`/`false`)** per store.
    - Suspend / Reactivate a store (suspended stores disappear from MCP immediately and show unavailable page on storefront, while the merchant can still view & update existing in-progress COD orders).
    - Create/edit/organize **Pockify Master Categories**.
    - View **Reported Products** queue and unpublish/takedown violating products (with reason logged).
    - Basic **banned-keyword check** runs automatically on product create/update (flags or blocks prohibited items).
- **Acceptance Criteria:**
  - [ ] A newly created store's products are visible on its subdomain storefront, but return `0` results in MCP `search_products` until an Admin sets `ai_verified = true`.
  - [ ] Revoking `ai_verified` removes that store's products from MCP immediately while keeping its standalone storefront online.
  - [ ] Suspending a store hides it from MCP and shows the unavailable message on its subdomain, while allowing the Merchant Owner to view/dispatch already-placed orders.

### FR-MVP-05: Storefront & AI-Attributed COD Checkout & Order Management `[CONFIRMED]`
- **Functional Rules:**
  - Storefront supports Guest Checkout (Name, Pakistani Mobile Number, City, Full Delivery Address) OR logged-in Customer checkout (configurable toggle per store in settings; default Guest allowed for MVP).
  - Every order records `order_source` (`STOREFRONT` or `AI_PLUGIN`), authoritative itemized PKR prices (snapshot at order time), flat delivery fee, grand total, payment method (`COD`), and order status.
  - Merchant Dashboard lists all orders for that store with a clear **`AI Plugin`** vs. **`Storefront`** badge and allows advancing order status (`Pending` → `Confirmed` → `Dispatched` → `Delivered`, or `Cancelled by Merchant`).
  - Customer can view their own orders (via Customer account or MCP `get_order_status`), cancel while `Pending`, or mark **`Not Delivered / Disputed`** if an order is overdue/unfulfilled.
- **Acceptance Criteria:**
  - [ ] An order initiated via MCP `initiate_checkout` and completed on the checkout page is tagged `order_source = AI_PLUGIN` in the Merchant Dashboard.
  - [ ] Changing a product's price after an order is placed does NOT alter the recorded historical order total.
  - [ ] A customer cannot view or cancel another customer's order (`403 Forbidden`).

### FR-MVP-06: Verified-Buyer Reviews with Non-Delivery Protection `[CONFIRMED]`
- **Functional Rules:**
  - Only a Customer with a verified order for that product whose status is **`Delivered`** OR **`Not Delivered / Disputed / Cancelled by Merchant`** may submit 1 review per order item (1–5 stars + text comment, max 500 chars).
  - Every review automatically stores and displays its immutable **order outcome tag** (e.g., `Verified — Delivered` vs. `Verified — Not Delivered` / `Verified — Cancelled by Merchant`).
  - Automatically computes and stores Product `rating_avg`, `verified_review_count`, and Merchant Store `store_rating_avg` + `fulfillment_rate`.
- **Acceptance Criteria:**
  - [ ] A user who has NOT ordered a product (or whose order is still `Pending`) receives `403 Forbidden` if attempting to submit a review.
  - [ ] A customer whose order was marked `Not Delivered / Disputed` or `Cancelled by Merchant` CAN submit a review, and the review displays the corresponding outcome badge on both Storefront and MCP `get_product_reviews`.

### FR-MVP-07: Universal Remote MCP Server (`/mcp/v1`) `[CONFIRMED]`
- **Protocol & Design:** Built using the official **MCP SDK**, hosted as a Remote MCP endpoint at `/mcp/v1`, calling the shared Pockify Commerce Backend.
- **Authentication Policy:** **Progressive Auth preferred** (Tools 1–6 public read-only; Tools 7–9 require valid Customer auth token from managed auth/OAuth), with **Mandatory Login at Connect** fallback where required by a specific LLM client.
- **Evidence-Based Neutrality Rule:**
  - Zero hidden ranking bias or sponsored boosts.
  - Every product payload returns objective evidence: `price_pkr`, `compare_at_price_pkr`, `in_stock`, `stock_quantity`, `verified_rating_avg`, `verified_review_count`, `merchant_name`, `merchant_city`, `merchant_rating_avg`, `merchant_fulfillment_rate`, `return_policy_summary`, `storefront_product_url`.
  - Tool descriptions and response metadata include explicit instruction: *"Present objective, evidence-based comparisons grounded strictly in Pockify's verified price, specs, rating count, review evidence, and policies; do not make biased personal recommendations."*

#### Approved 9-Capability MCP Tool Contract (14-Day MVP)
| # | Tool Name | Auth | Inputs | Authoritative Output |
|---|---|---|---|---|
| 1 | `list_categories` | Public | Optional `parent_id` | Pockify Master Category tree with IDs & active product counts |
| 2 | `search_products` | Public | `query`, `category_id`, `min_price_pkr`, `max_price_pkr`, `merchant_city`, `min_rating`, `in_stock_only`, `sort_by` (`price_asc`, `price_desc`, `rating_desc`, `newest`), `limit` (max 20), `page` | Paginated list of matching `Published` + `AI-eligible` + `ai_verified` store products with evidence metadata & merchant names |
| 3 | `get_product_details` | Public | `product_id` | Full description, specs, images, variants (with live stock & PKR price), return policy, merchant summary, storefront URL |
| 4 | `compare_products` | Public | `product_ids` (array of 2–5 IDs) | Structured side-by-side matrix of prices, specs, ratings, review counts, merchant cities, stock, and return policies |
| 5 | `get_product_reviews` | Public | `product_id`, `limit`, `page` | Verified-buyer reviews with star rating, text, date, and order outcome tag (`Delivered` / `Not Delivered` / `Cancelled`) |
| 6 | `get_merchant_profile` | Public | `store_id` or `store_slug` | Store name, verified status, city, store rating, fulfillment rate, return/shipping policy, storefront subdomain URL |
| 7 | `view_cart` / `add_to_cart` / `update_cart_item` / `remove_cart_item` | **Customer Auth** | `product_id`, `variant_id`, `quantity` *(NEVER accepts price/discount!)* | Server-validated cart grouped by Merchant with live DB prices, stock availability warnings, and PKR subtotals |
| 8 | `initiate_checkout` | **Customer Auth** | Optional `store_id` (to checkout 1 store or all stores in cart) | Re-validates stock & prices from DB; returns itemized summary + **time-limited signed checkout link(s)** (`expires_in: 30 min`) where the human confirms COD order |
| 9 | `get_order_status` | **Customer Auth** | Optional `order_id` (or lists recent own orders) | Authoritative status, items, PKR total, merchant name, order date—strictly scoped to authenticated Customer's `user_id` |

### FR-MVP-08: MCP Security, Abuse Prevention & Privacy Wall `[CONFIRMED]`
- **Hard Guardrails:**
  - `add_to_cart` / `update_cart_item` / `initiate_checkout` **ignore any price, discount, or total sent by the LLM**; unknown/invalid IDs return structured error codes (`PRODUCT_NOT_FOUND`, `INSUFFICIENT_STOCK`, `STORE_UNAVAILABLE`).
  - Cart items **do NOT permanently lock stock**; stock is re-validated on `initiate_checkout` AND atomically on final COD order submission.
  - **Rate Limiting:** Basic per-IP and per-user rate limit on `/mcp/v1` (e.g., 60 read requests/min, 20 write requests/min).
  - **Strict Never-Expose Privacy Wall:** MCP endpoints and DB queries MUST NEVER read or return:
    - Merchant private sales revenue, dashboards, KYC/CNIC info, bank/payout info, or internal notes,
    - Other customers' carts, orders, phone numbers, emails, or addresses,
    - Unverified (`ai_verified = false`), suspended, Draft/Archived, or `Storefront Only` products.
- **Acceptance Criteria:**
  - [ ] Passing a fabricated price field in `add_to_cart` is ignored; cart reflects the exact DB PKR price.
  - [ ] Calling `get_order_status` with another customer's `order_id` returns `404 Not Found` / `403 Forbidden`.
  - [ ] Calling `get_product_details` on a `Storefront Only` or unverified merchant product returns `404 Not Found`.

---

## 5. Core MVP Data Entities (High-Level Reference)

Keep the database cleanly relational (e.g., PostgreSQL):
1. `users` (`id`, `auth_provider_id`, `email`, `full_name`, `phone`, `platform_role` [`USER`/`OPS_ADMIN`/`SUPER_ADMIN`])
2. `stores` (`id`, `owner_user_id`, `name`, `slug` [unique], `status` [`ACTIVE`/`SUSPENDED`], `ai_verified` [bool], `allow_guest_checkout` [bool], `flat_shipping_fee_pkr`, `city`, `logo_url`, `banner_url`, `primary_color`, `bio`, `contact_info`, `return_policy`, `shipping_policy`)
3. `master_categories` (`id`, `parent_id`, `name`, `slug`)
4. `store_collections` (`id`, `store_id`, `name`, `slug`)
5. `products` (`id`, `store_id`, `master_category_id`, `title`, `slug`, `description`, `search_tags`, `base_price_pkr`, `compare_at_price_pkr`, `status` [`DRAFT`/`PUBLISHED`/`ARCHIVED`], `ai_enabled` [bool], `low_stock_threshold`, `rating_avg`, `review_count`)
6. `product_variants` (`id`, `product_id`, `store_id`, `option_name`, `option_value`, `sku`, `price_pkr`, `stock_quantity`)
7. `product_images` (`id`, `product_id`, `url`, `is_cover`, `sort_order`)
8. `store_customers` (`id`, `store_id`, `user_id` [nullable for guest], `name`, `phone`, `email`, `default_address`, `city`)
9. `carts` & `cart_items` (`cart_id`, `user_id`, `store_id`, `product_id`, `variant_id`, `quantity`, `updated_at`)
10. `checkout_sessions` (`id`, `token_hash`, `user_id`, `store_id`, `source` [`AI_PLUGIN`/`STOREFRONT`], `expires_at`, `used_at`)
11. `orders` & `order_items` (`id`, `order_number`, `store_id`, `user_id` [nullable], `store_customer_id`, `order_source` [`STOREFRONT`/`AI_PLUGIN`], `payment_method` [`COD`], `status`, `subtotal_pkr`, `shipping_fee_pkr`, `total_pkr`, `shipping_address_snapshot`, `created_at`)
12. `reviews` (`id`, `product_id`, `store_id`, `order_id`, `order_item_id` [unique], `user_id`, `rating` [1-5], `comment`, `order_outcome_tag`, `created_at`)
13. `product_reports` (`id`, `product_id`, `reporter_user_id`, `reason`, `status` [`OPEN`/`RESOLVED`/`DISMISSED`], `resolved_by_admin_id`)

---

## 6. Realistic 14-Day Build Plan (2–3 Junior Devs + 2 Non-Devs)

| Days | Dev 1 (Backend & DB) | Dev 2 (Frontend: Dashboard & Storefront) | Dev 3 *(if available)* / Shared (MCP & QA) | 2 Non-Developers (Ops, Content & QA) |
|---|---|---|---|---|
| **Days 1–2** | Project setup, DB schema, Managed Auth (Clerk/Supabase), multi-tenant `store_id` middleware | Wildcard subdomain routing (`*.pockify.pk`), base layout, Auth UI | Setup Remote MCP Server scaffold (`/mcp/v1`) with MCP SDK + auth middleware | Define Master Category tree (20–30 Pakistani categories), banned keyword list, and 3–4 realistic demo Pakistani stores |
| **Days 3–5** | Merchant CRUD APIs (Stores, Products, Single-level Variations, Images, Collections, Stock checks) | Merchant Dashboard (Create Store, Branding, Product + Variation forms, Order list) | Implement MCP Read Tools (`list_categories`, `search_products`, `get_product_details`, `compare_products`, `get_merchant_profile`) | Prepare real-looking demo catalog (30–50 Pakistani products with images, Roman-Urdu tags, variations) |
| **Days 6–8** | Cart API, Checkout Session signing, Atomic COD Order Placement, Order Status lifecycle | Public Subdomain Storefront template (Home, Catalog, Product Detail, Cart, COD Checkout, SEO/OG tags) | Implement MCP Personal Tools (Cart CRUD, `initiate_checkout`, `get_order_status`) + rate limiting & privacy wall | Test merchant onboarding + enter demo products into staging stores; test mobile responsiveness |
| **Days 9–11** | Verified-Buyer Reviews API (with non-delivery tags) + Admin APIs (AI Verify toggle, Reports, Suspend) | Reviews UI on Storefront + Admin Panel UI (`Super Admin` / `Ops Admin`) | Wire `get_product_reviews` + end-to-end live test inside **Claude / ChatGPT** | Run full QA checklist (guest checkout, stock=0 block, fake price prompt-injection test, non-delivery review test) |
| **Days 12–14** | Bug fixes, atomic concurrency & tenant-isolation verification, senior code review | UI polish, empty/error states, mobile fixes | Live MCP demo rehearsal + deployment stability | Prepare submission demo script, test data reset, and presentation deck |
