import crypto from "node:crypto";
import { prisma } from "@/db";
import { buildStorefrontUrl } from "@/lib/constants";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { placeCodOrderSchema } from "@/lib/validators/commerce";
import { getCustomerCart } from "@/services/cart.service";
import { OrderSource, OrderStatus, PaymentMethod, ProductStatus, StoreStatus } from "@prisma/client";

const CHECKOUT_SESSION_TTL_MINUTES = 30;

function hashCheckoutToken(rawToken: string): string {
  const pepper = process.env.CHECKOUT_TOKEN_SECRET?.trim() || "pockify-mvp-dev-secret";
  return crypto
    .createHmac("sha256", pepper)
    .update(rawToken)
    .digest("hex");
}

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `PKF-${datePart}-${randPart}`;
}

export interface InitiatedMerchantCheckout {
  store_id: string;
  store_slug: string;
  merchant_name: string;
  subtotal_pkr: number;
  shipping_fee_pkr: number;
  total_pkr: number;
  payment_method: "COD";
  expires_in_minutes: number;
  expires_at: string;
  checkout_url: string;
  items: Array<{
    product_id: string;
    variant_id: string;
    title: string;
    variant_label: string | null;
    unit_price_pkr: number;
    quantity: number;
    line_total_pkr: number;
  }>;
}

/**
 * MCP Tool #8 (`initiate_checkout`) & Web Checkout Handoff.
 *
 * Architectural Non-Negotiable:
 * NEVER places an order inside chat! Only re-validates live DB prices & stock,
 * groups cart items by Merchant, creates single-use hashed 30-min checkout_sessions,
 * and returns secure storefront checkout URL(s) for human confirmation.
 */
export async function initiateCheckoutSessionsFromCart(
  userId: string,
  options?: { storeId?: string; source?: OrderSource }
): Promise<{
  checkouts: InitiatedMerchantCheckout[];
  notice: string;
}> {
  const cart = await getCustomerCart(userId);
  if (cart.merchants.length === 0) {
    throw new ValidationError("Your cart is empty.", "EMPTY_CART");
  }

  const targetMerchants = options?.storeId
    ? cart.merchants.filter((m) => m.store_id === options.storeId)
    : cart.merchants;

  if (targetMerchants.length === 0) {
    throw new NotFoundError(
      "No cart items found for the selected store.",
      "STORE_CART_EMPTY"
    );
  }

  for (const merchant of targetMerchants) {
    if (merchant.store_status !== StoreStatus.ACTIVE) {
      throw new ForbiddenError(
        `${merchant.merchant_name} is currently unavailable.`,
        "STORE_UNAVAILABLE"
      );
    }
    const blockingItem = merchant.items.find((i) => i.status_warning !== null);
    if (blockingItem) {
      throw new ConflictError(
        `Cannot checkout "${blockingItem.title}": ${blockingItem.status_warning} (available: ${blockingItem.available_stock}).`,
        blockingItem.status_warning ?? "INSUFFICIENT_STOCK"
      );
    }
  }

  const expiresAt = new Date(
    Date.now() + CHECKOUT_SESSION_TTL_MINUTES * 60 * 1000
  );
  const source = options?.source ?? OrderSource.AI_PLUGIN;

  const checkouts: InitiatedMerchantCheckout[] = [];

  for (const merchant of targetMerchants) {
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashCheckoutToken(rawToken);

    await prisma.checkoutSession.create({
      data: {
        tokenHash,
        userId,
        storeId: merchant.store_id,
        source,
        expiresAt,
      },
    });

    checkouts.push({
      store_id: merchant.store_id,
      store_slug: merchant.store_slug,
      merchant_name: merchant.merchant_name,
      subtotal_pkr: merchant.subtotal_pkr,
      shipping_fee_pkr: merchant.flat_shipping_fee_pkr,
      total_pkr: merchant.estimated_total_pkr,
      payment_method: "COD",
      expires_in_minutes: CHECKOUT_SESSION_TTL_MINUTES,
      expires_at: expiresAt.toISOString(),
      checkout_url: buildStorefrontUrl(
        merchant.store_slug,
        `/checkout?session=${rawToken}`
      ),
      items: merchant.items.map((item) => ({
        product_id: item.product_id,
        variant_id: item.variant_id,
        title: item.title,
        variant_label: item.variant_label,
        unit_price_pkr: item.unit_price_pkr,
        quantity: item.quantity,
        line_total_pkr: item.line_total_pkr,
      })),
    });
  }

  return {
    checkouts,
    notice:
      "Orders are NEVER placed automatically inside chat. Open each merchant's secure checkout link within 30 minutes to enter your Pakistani delivery address and confirm Cash on Delivery (COD).",
  };
}

/**
 * Resolves a signed MCP `?session=<token>` on a Merchant's storefront checkout page.
 * Re-reads live DB prices and stock from the bound user's cart for that store.
 */
export async function resolveCheckoutSession(
  rawToken: string,
  expectedStoreSlug?: string
) {
  const tokenHash = hashCheckoutToken(rawToken);
  const session = await prisma.checkoutSession.findUnique({
    where: { tokenHash },
    include: {
      store: {
        select: {
          id: true,
          slug: true,
          name: true,
          status: true,
          flatShippingFeePkr: true,
        },
      },
      user: {
        select: { id: true, fullName: true, email: true, phone: true },
      },
    },
  });

  if (!session) {
    throw new NotFoundError(
      "Checkout session link is invalid.",
      "INVALID_CHECKOUT_SESSION"
    );
  }

  if (expectedStoreSlug && session.store.slug !== expectedStoreSlug.toLowerCase()) {
    throw new ForbiddenError(
      "Checkout session does not belong to this store.",
      "STORE_MISMATCH"
    );
  }

  if (session.usedAt) {
    throw new ConflictError(
      "This checkout link has already been used.",
      "CHECKOUT_SESSION_USED"
    );
  }

  if (session.expiresAt.getTime() < Date.now()) {
    throw new ConflictError(
      "This checkout link has expired. Please initiate checkout again.",
      "CHECKOUT_SESSION_EXPIRED"
    );
  }

  if (session.store.status !== StoreStatus.ACTIVE) {
    throw new ForbiddenError(
      "This store is currently unavailable.",
      "STORE_SUSPENDED"
    );
  }

  const cart = await getCustomerCart(session.userId);
  const merchantGroup = cart.merchants.find((m) => m.store_id === session.storeId);

  if (!merchantGroup || merchantGroup.items.length === 0) {
    throw new ValidationError(
      "No items remain in your cart for this store.",
      "EMPTY_CART"
    );
  }

  return {
    sessionId: session.id,
    userId: session.userId,
    source: session.source,
    expiresAt: session.expiresAt.toISOString(),
    customerPrefill: {
      name: session.user.fullName ?? "",
      email: session.user.email ?? "",
      phone: session.user.phone ?? "",
    },
    merchant: merchantGroup,
  };
}

/**
 * Atomic Cash on Delivery (COD) Order Placement.
 *
 * Security & Concurrency Guarantees (.agents/rules/security-and-tenancy.md):
 * 1. Never trusts client-supplied prices, shipping fees, or totals.
 * 2. Executes conditional atomic stock decrement (`WHERE stock_quantity >= qty`)
 *    inside a single Prisma transaction; if any item has 0 affected rows, rolls back
 *    the entire order cleanly with `INSUFFICIENT_STOCK`.
 * 3. Snapshots titles, unit prices, shipping fee, grand total, and shipping address
 *    so future catalog edits never alter historical orders.
 */
export async function placeCodOrder(
  rawInput: unknown,
  authenticatedUserId?: string | null
) {
  const parsed = placeCodOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid COD checkout details."
    );
  }

  const input = parsed.data;

  const store = await prisma.store.findUnique({
    where: { slug: input.storeSlug },
  });

  if (!store) {
    throw new NotFoundError("Store not found.", "STORE_NOT_FOUND");
  }

  if (store.status !== StoreStatus.ACTIVE) {
    throw new ForbiddenError(
      "This store is currently unavailable and cannot accept new orders.",
      "STORE_SUSPENDED"
    );
  }

  // Determine order source, acting userId, and authoritative line items to order
  let resolvedUserId: string | null = authenticatedUserId ?? null;
  let orderSource: OrderSource = OrderSource.STOREFRONT;
  let sessionIdToMarkUsed: string | null = null;
  let requestedItems: Array<{ variantId: string; quantity: number }> = [];

  if (input.sessionToken) {
    const resolved = await resolveCheckoutSession(input.sessionToken, store.slug);
    resolvedUserId = resolved.userId;
    orderSource = resolved.source;
    sessionIdToMarkUsed = resolved.sessionId;
    requestedItems = resolved.merchant.items.map((i) => ({
      variantId: i.variant_id,
      quantity: i.quantity,
    }));
  } else {
    if (!resolvedUserId && !store.allowGuestCheckout) {
      throw new ForbiddenError(
        "This store requires signing in before placing an order.",
        "GUEST_CHECKOUT_DISABLED"
      );
    }

    if (!input.items || input.items.length === 0) {
      throw new ValidationError("Your cart is empty.", "EMPTY_CART");
    }
    requestedItems = input.items;
  }

  // Merge duplicate variantIds if any
  const qtyByVariant = new Map<string, number>();
  for (const item of requestedItems) {
    qtyByVariant.set(
      item.variantId,
      (qtyByVariant.get(item.variantId) ?? 0) + item.quantity
    );
  }
  const mergedItems = Array.from(qtyByVariant.entries()).map(([variantId, quantity]) => ({
    variantId,
    quantity,
  }));

  // Execute atomic DB transaction
  return prisma.$transaction(async (tx) => {
    // Re-verify checkout session hasn't been used concurrently
    if (sessionIdToMarkUsed) {
      const updatedSession = await tx.checkoutSession.updateMany({
        where: {
          id: sessionIdToMarkUsed,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });
      if (updatedSession.count !== 1) {
        throw new ConflictError(
          "This checkout link was already used or expired.",
          "CHECKOUT_SESSION_USED"
        );
      }
    }

    // Fetch authoritative variants + products scoped strictly to THIS store
    const variantIds = mergedItems.map((i) => i.variantId);
    const dbVariants = await tx.productVariant.findMany({
      where: {
        id: { in: variantIds },
        storeId: store.id,
      },
      include: {
        product: {
          select: { id: true, title: true, status: true },
        },
      },
    });

    if (dbVariants.length !== variantIds.length) {
      throw new NotFoundError(
        "One or more items are no longer available in this store.",
        "PRODUCT_NOT_FOUND"
      );
    }

    const variantMap = new Map(dbVariants.map((v) => [v.id, v]));

    let subtotalPkr = 0;
    const orderItemsData: Array<{
      storeId: string;
      productId: string;
      variantId: string;
      productTitleSnapshot: string;
      variantLabelSnapshot: string | null;
      unitPricePkrSnapshot: number;
      quantity: number;
      lineTotalPkr: number;
    }> = [];

    for (const item of mergedItems) {
      const variant = variantMap.get(item.variantId)!;

      if (variant.product.status !== ProductStatus.PUBLISHED) {
        throw new ConflictError(
          `"${variant.product.title}" is no longer available for purchase.`,
          "PRODUCT_UNAVAILABLE"
        );
      }

      // ATOMIC STOCK DECREMENT: prevents overselling under simultaneous Storefront + AI checkouts
      const decremented = await tx.productVariant.updateMany({
        where: {
          id: variant.id,
          storeId: store.id,
          stockQuantity: { gte: item.quantity },
        },
        data: {
          stockQuantity: { decrement: item.quantity },
        },
      });

      if (decremented.count !== 1) {
        throw new ConflictError(
          `Insufficient stock for "${variant.product.title}".`,
          "INSUFFICIENT_STOCK"
        );
      }

      const lineTotal = variant.pricePkr * item.quantity;
      subtotalPkr += lineTotal;

      orderItemsData.push({
        storeId: store.id,
        productId: variant.product.id,
        variantId: variant.id,
        productTitleSnapshot: variant.product.title,
        variantLabelSnapshot:
          variant.optionName && variant.optionValue
            ? `${variant.optionName}: ${variant.optionValue}`
            : variant.optionValue || null,
        unitPricePkrSnapshot: variant.pricePkr,
        quantity: item.quantity,
        lineTotalPkr: lineTotal,
      });
    }

    const shippingFeePkr = store.flatShippingFeePkr;
    const totalPkr = subtotalPkr + shippingFeePkr;

    // Create store-scoped customer snapshot record
    const storeCustomer = await tx.storeCustomer.create({
      data: {
        storeId: store.id,
        userId: resolvedUserId,
        name: input.customerName,
        phone: input.phone,
        email: input.email || null,
        defaultAddress: input.address,
        city: input.city,
      },
    });

    const order = await tx.order.create({
      data: {
        orderNumber: generateOrderNumber(),
        storeId: store.id,
        userId: resolvedUserId,
        storeCustomerId: storeCustomer.id,
        orderSource,
        paymentMethod: PaymentMethod.COD,
        status: OrderStatus.PENDING,
        subtotalPkr,
        shippingFeePkr,
        totalPkr,
        shippingAddressSnapshot: {
          customerName: input.customerName,
          phone: input.phone,
          email: input.email || null,
          city: input.city,
          address: input.address,
        },
        items: {
          create: orderItemsData,
        },
      },
      include: {
        items: true,
        store: { select: { name: true, slug: true, city: true } },
      },
    });

    // Clear ordered items from persistent cart if placed from an authenticated session
    if (resolvedUserId) {
      const userCart = await tx.cart.findUnique({
        where: { userId: resolvedUserId },
        select: { id: true },
      });
      if (userCart) {
        await tx.cartItem.deleteMany({
          where: {
            cartId: userCart.id,
            storeId: store.id,
            variantId: { in: variantIds },
          },
        });
      }
    }

    return order;
  });
}
