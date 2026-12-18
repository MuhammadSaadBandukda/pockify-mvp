import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  comparePublicAiProducts,
  getPublicAiProductDetails,
  listMasterCategories,
  listPublicAiProductReviews,
  searchPublicAiProducts,
} from "@/services/catalog.service";
import { getPublicAiMerchantProfile } from "@/services/store.service";
import {
  addToCustomerCart,
  getCustomerCart,
  removeCustomerCartItem,
  updateCustomerCartItem,
} from "@/services/cart.service";
import { initiateCheckoutSessionsFromCart } from "@/services/checkout.service";
import { listCustomerOrders } from "@/services/order.service";
import { MCP_NEUTRALITY_NOTICE } from "@/lib/constants";
import { AppError } from "@/lib/errors";
import { OrderSource } from "@prisma/client";
import { requireMcpCustomer, type McpAuthContext } from "./auth";

function jsonResult(payload: Record<string, unknown>) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(
          {
            ...payload,
            neutrality_guidance: MCP_NEUTRALITY_NOTICE,
          },
          null,
          2
        ),
      },
    ],
  };
}

function errorResult(err: unknown) {
  if (err instanceof AppError) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({ error: err.code, message: err.message }, null, 2),
        },
      ],
    };
  }
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(
          { error: "INTERNAL_ERROR", message: "Unexpected error processing MCP tool." },
          null,
          2
        ),
      },
    ],
  };
}

/**
 * Creates a stateless Pockify Remote MCP Server instance with all 9 approved
 * 14-Day MVP capabilities (6 public read-only + 3 authenticated personal tool groups).
 *
 * Architectural Non-Negotiable:
 * This layer is a THIN ADAPTER ONLY. Every tool delegates to `src/services/*`
 * so Storefronts, Dashboards, Admin, and `/mcp/v1` share one source of truth.
 */
export function createPockifyMcpServer(authCtx: McpAuthContext): McpServer {
  const server = new McpServer({
    name: "pockify-commerce-mcp",
    version: "1.0.0",
  });

  // ==========================================================================
  // PUBLIC READ-ONLY TOOLS (#1 – #6)
  // ==========================================================================

  // Tool #1: list_categories
  server.tool(
    "list_categories",
    `Browse Pockify's official Pakistan Master Category tree with active AI-verified product counts. ${MCP_NEUTRALITY_NOTICE}`,
    {
      parent_id: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe(
          "Optional parent category ID to list subcategories. Omit to list all categories."
        ),
    },
    async ({ parent_id }) => {
      try {
        const categories = await listMasterCategories(
          parent_id !== undefined ? { parentId: parent_id } : undefined
        );
        return jsonResult({ categories, total_count: categories.length });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // Tool #2: search_products
  server.tool(
    "search_products",
    `Search unbiased, verified Pakistani merchant products across Pockify. Returns objective PKR prices, stock, verified ratings, merchant fulfillment rates, and return policies. ${MCP_NEUTRALITY_NOTICE}`,
    {
      query: z.string().trim().max(120).optional().describe("Search keywords (English or Roman Urdu)."),
      category_id: z.string().trim().min(1).optional().describe("Filter by Pockify Master Category ID."),
      min_price_pkr: z.number().int().min(0).optional().describe("Minimum price in integer PKR."),
      max_price_pkr: z.number().int().min(1).optional().describe("Maximum price in integer PKR."),
      merchant_city: z.string().trim().max(60).optional().describe("Filter by merchant city (e.g., Lahore, Karachi, Islamabad)."),
      min_rating: z.number().min(0).max(5).optional().describe("Minimum verified average rating (0-5)."),
      in_stock_only: z.boolean().optional().describe("When true, returns only products with stock > 0."),
      sort_by: z
        .enum(["price_asc", "price_desc", "rating_desc", "newest"])
        .optional()
        .describe("Objective sort order."),
      limit: z.number().int().min(1).max(20).optional().describe("Results per page (default 10, max 20)."),
      page: z.number().int().min(1).optional().describe("Page number (default 1)."),
    },
    async (args) => {
      try {
        const result = await searchPublicAiProducts({
          query: args.query,
          categoryId: args.category_id,
          minPricePkr: args.min_price_pkr,
          maxPricePkr: args.max_price_pkr,
          merchantCity: args.merchant_city,
          minRating: args.min_rating,
          inStockOnly: args.in_stock_only,
          sortBy: args.sort_by,
          limit: args.limit,
          page: args.page,
        });
        return jsonResult({
          products: result.items,
          total: result.total,
          page: result.page,
          limit: result.limit,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // Tool #3: get_product_details
  server.tool(
    "get_product_details",
    `Fetch full verified product specifications, images, single-level variations with live PKR prices and stock, merchant summary, and storefront URL. ${MCP_NEUTRALITY_NOTICE}`,
    {
      product_id: z.string().trim().min(1).describe("The Pockify product ID."),
    },
    async ({ product_id }) => {
      try {
        const product = await getPublicAiProductDetails(product_id);
        return jsonResult({ product });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // Tool #4: compare_products
  server.tool(
    "compare_products",
    `Compare 2 to 5 Pockify products side by side using objective verified evidence (PKR price, shipping fee, stock, ratings, fulfillment rate, return policy). ${MCP_NEUTRALITY_NOTICE}`,
    {
      product_ids: z
        .array(z.string().trim().min(1))
        .min(2)
        .max(5)
        .describe("Array of 2 to 5 product IDs to compare."),
    },
    async ({ product_ids }) => {
      try {
        const comparison = await comparePublicAiProducts(product_ids);
        return jsonResult({
          compared_count: comparison.length,
          comparison,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // Tool #5: get_product_reviews
  server.tool(
    "get_product_reviews",
    `Read verified-buyer reviews for a Pockify product, including immutable order outcome tags (Verified Delivered, Not Delivered, or Cancelled by Merchant). ${MCP_NEUTRALITY_NOTICE}`,
    {
      product_id: z.string().trim().min(1).describe("The Pockify product ID."),
      limit: z.number().int().min(1).max(20).optional().describe("Reviews per page (default 10, max 20)."),
      page: z.number().int().min(1).optional().describe("Page number (default 1)."),
    },
    async ({ product_id, limit, page }) => {
      try {
        const data = await listPublicAiProductReviews(product_id, { limit, page });
        return jsonResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // Tool #6: get_merchant_profile
  server.tool(
    "get_merchant_profile",
    `Inspect a verified Pockify merchant's public profile, city, store rating, fulfillment rate, flat COD shipping fee, return policy, and storefront subdomain URL. ${MCP_NEUTRALITY_NOTICE}`,
    {
      store_id: z.string().trim().min(1).optional().describe("Merchant store ID."),
      store_slug: z.string().trim().min(1).optional().describe("Merchant store subdomain slug (e.g., urbanwear)."),
    },
    async ({ store_id, store_slug }) => {
      try {
        const merchant = await getPublicAiMerchantProfile({
          storeId: store_id,
          storeSlug: store_slug,
        });
        return jsonResult({ merchant });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // ==========================================================================
  // AUTHENTICATED PERSONAL TOOLS (#7 – #9)
  // ==========================================================================

  // Tool #7a: view_cart
  server.tool(
    "view_cart",
    "View the authenticated customer's persistent Pockify cart grouped by Merchant with authoritative live DB PKR prices and stock warnings.",
    {},
    async () => {
      try {
        const userId = requireMcpCustomer(authCtx);
        const cart = await getCustomerCart(userId);
        return jsonResult({ cart });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // Tool #7b: add_to_cart (ZERO-TRUST: never accepts price or discount)
  server.tool(
    "add_to_cart",
    "Add a verified AI-eligible product/variant to the authenticated customer's cart. Prices and stock are always validated authoritatively from Pockify's database.",
    {
      product_id: z.string().trim().min(1).describe("The Pockify product ID."),
      variant_id: z.string().trim().min(1).optional().describe("Optional variant ID (defaults to product's default SKU)."),
      quantity: z.number().int().min(1).max(50).describe("Positive integer quantity to add."),
    },
    async ({ product_id, variant_id, quantity }) => {
      try {
        const userId = requireMcpCustomer(authCtx);
        const cart = await addToCustomerCart(
          userId,
          { productId: product_id, variantId: variant_id, quantity },
          { requireAiEligible: true }
        );
        return jsonResult({ cart });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // Tool #7c: update_cart_item
  server.tool(
    "update_cart_item",
    "Update the quantity of a variant in the authenticated customer's cart (set quantity to 0 to remove).",
    {
      variant_id: z.string().trim().min(1).describe("The variant ID in the cart."),
      quantity: z.number().int().min(0).max(50).describe("New quantity (0 removes the item)."),
    },
    async ({ variant_id, quantity }) => {
      try {
        const userId = requireMcpCustomer(authCtx);
        const cart = await updateCustomerCartItem(userId, {
          variantId: variant_id,
          quantity,
        });
        return jsonResult({ cart });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // Tool #7d: remove_cart_item
  server.tool(
    "remove_cart_item",
    "Remove a variant from the authenticated customer's cart.",
    {
      variant_id: z.string().trim().min(1).describe("The variant ID to remove."),
    },
    async ({ variant_id }) => {
      try {
        const userId = requireMcpCustomer(authCtx);
        const cart = await removeCustomerCartItem(userId, variant_id);
        return jsonResult({ cart });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // Tool #8: initiate_checkout (NEVER places an order inside chat!)
  server.tool(
    "initiate_checkout",
    "Re-validates live DB prices and stock for the customer's cart and returns time-limited (30 min) signed checkout link(s) grouped by Merchant where the human shopper confirms their Cash on Delivery (COD) order outside chat.",
    {
      store_id: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe("Optional store_id to checkout only one merchant; omit to generate links for all merchants in cart."),
    },
    async ({ store_id }) => {
      try {
        const userId = requireMcpCustomer(authCtx);
        const handoff = await initiateCheckoutSessionsFromCart(userId, {
          storeId: store_id,
          source: OrderSource.AI_PLUGIN,
        });
        return jsonResult(handoff);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // Tool #9: get_order_status (strictly scoped to authenticated user_id)
  server.tool(
    "get_order_status",
    "Check authoritative COD order status, itemized PKR totals, and merchant info for the authenticated customer's own orders only.",
    {
      order_id: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe("Optional order ID or order number (e.g., PKF-...). Omit to list recent own orders."),
    },
    async ({ order_id }) => {
      try {
        const userId = requireMcpCustomer(authCtx);
        const orders = await listCustomerOrders(userId, order_id);
        return jsonResult({
          orders: orders.map((o) => ({
            order_id: o.id,
            order_number: o.orderNumber,
            merchant_name: o.store.name,
            merchant_city: o.store.city,
            order_source: o.orderSource,
            payment_method: o.paymentMethod,
            status: o.status,
            subtotal_pkr: o.subtotalPkr,
            shipping_fee_pkr: o.shippingFeePkr,
            total_pkr: o.totalPkr,
            created_at: o.createdAt.toISOString(),
            items: o.items.map((item) => ({
              title: item.productTitleSnapshot,
              variant: item.variantLabelSnapshot,
              unit_price_pkr: item.unitPricePkrSnapshot,
              quantity: item.quantity,
              line_total_pkr: item.lineTotalPkr,
            })),
          })),
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  return server;
}
