import { prisma } from "@/db";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { addToCartSchema, updateCartItemSchema } from "@/lib/validators/commerce";
import { buildStorefrontUrl } from "@/lib/constants";
import { ProductStatus, StoreStatus } from "@prisma/client";

export interface CartStoreGroupItem {
  cart_item_id: string;
  product_id: string;
  variant_id: string;
  title: string;
  variant_label: string | null;
  unit_price_pkr: number;
  quantity: number;
  line_total_pkr: number;
  available_stock: number;
  status_warning: "OUT_OF_STOCK" | "INSUFFICIENT_STOCK" | "PRODUCT_UNAVAILABLE" | null;
  cover_image_url: string | null;
  storefront_product_url: string;
}

export interface CartStoreGroup {
  store_id: string;
  store_slug: string;
  merchant_name: string;
  store_status: StoreStatus;
  subtotal_pkr: number;
  flat_shipping_fee_pkr: number;
  estimated_total_pkr: number;
  has_blocking_issues: boolean;
  items: CartStoreGroupItem[];
}

export interface AuthoritativeCartSummary {
  user_id: string;
  total_items_count: number;
  grand_subtotal_pkr: number;
  grand_shipping_pkr: number;
  grand_total_pkr: number;
  merchants: CartStoreGroup[];
}

async function getOrCreateCart(userId: string) {
  return prisma.cart.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

/**
 * Returns the customer's persistent cart grouped by Merchant with live DB PKR prices,
 * live stock availability, and blocking warnings. Never trusts cached or client prices.
 */
export async function getCustomerCart(
  userId: string
): Promise<AuthoritativeCartSummary> {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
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
          product: {
            select: {
              id: true,
              title: true,
              slug: true,
              status: true,
              images: {
                orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }],
                take: 1,
                select: { url: true },
              },
            },
          },
          variant: {
            select: {
              id: true,
              optionName: true,
              optionValue: true,
              pricePkr: true,
              stockQuantity: true,
            },
          },
        },
      },
    },
  });

  if (!cart || cart.items.length === 0) {
    return {
      user_id: userId,
      total_items_count: 0,
      grand_subtotal_pkr: 0,
      grand_shipping_pkr: 0,
      grand_total_pkr: 0,
      merchants: [],
    };
  }

  const groupMap = new Map<string, CartStoreGroup>();

  for (const item of cart.items) {
    let group = groupMap.get(item.store.id);
    if (!group) {
      group = {
        store_id: item.store.id,
        store_slug: item.store.slug,
        merchant_name: item.store.name,
        store_status: item.store.status,
        subtotal_pkr: 0,
        flat_shipping_fee_pkr: item.store.flatShippingFeePkr,
        estimated_total_pkr: 0,
        has_blocking_issues: item.store.status !== StoreStatus.ACTIVE,
        items: [],
      };
      groupMap.set(item.store.id, group);
    }

    let warning: CartStoreGroupItem["status_warning"] = null;
    if (item.product.status !== ProductStatus.PUBLISHED) {
      warning = "PRODUCT_UNAVAILABLE";
    } else if (item.variant.stockQuantity === 0) {
      warning = "OUT_OF_STOCK";
    } else if (item.quantity > item.variant.stockQuantity) {
      warning = "INSUFFICIENT_STOCK";
    }

    if (warning) {
      group.has_blocking_issues = true;
    }

    const lineTotal = item.variant.pricePkr * item.quantity;
    group.subtotal_pkr += lineTotal;

    group.items.push({
      cart_item_id: item.id,
      product_id: item.product.id,
      variant_id: item.variant.id,
      title: item.product.title,
      variant_label:
        item.variant.optionName && item.variant.optionValue
          ? `${item.variant.optionName}: ${item.variant.optionValue}`
          : item.variant.optionValue || null,
      unit_price_pkr: item.variant.pricePkr,
      quantity: item.quantity,
      line_total_pkr: lineTotal,
      available_stock: item.variant.stockQuantity,
      status_warning: warning,
      cover_image_url: item.product.images[0]?.url ?? null,
      storefront_product_url: buildStorefrontUrl(
        item.store.slug,
        `/products/${item.product.slug}`
      ),
    });
  }

  const merchants = Array.from(groupMap.values()).map((g) => ({
    ...g,
    estimated_total_pkr: g.subtotal_pkr + g.flat_shipping_fee_pkr,
  }));

  const totalItemsCount = merchants.reduce(
    (sum, m) => sum + m.items.reduce((s, i) => s + i.quantity, 0),
    0
  );
  const grandSubtotal = merchants.reduce((sum, m) => sum + m.subtotal_pkr, 0);
  const grandShipping = merchants.reduce((sum, m) => sum + m.flat_shipping_fee_pkr, 0);

  return {
    user_id: userId,
    total_items_count: totalItemsCount,
    grand_subtotal_pkr: grandSubtotal,
    grand_shipping_pkr: grandShipping,
    grand_total_pkr: grandSubtotal + grandShipping,
    merchants,
  };
}

/**
 * Adds an item to the authenticated customer's persistent cart.
 * Strictly ignores any client/LLM-supplied price/discount and validates live DB stock.
 */
export async function addToCustomerCart(
  userId: string,
  rawInput: unknown,
  options?: { requireAiEligible?: boolean }
): Promise<AuthoritativeCartSummary> {
  const parsed = addToCartSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid cart item input."
    );
  }

  const { productId, variantId, quantity } = parsed.data;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      store: { select: { id: true, status: true, aiVerified: true } },
      variants: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
    },
  });

  if (!product || product.status !== ProductStatus.PUBLISHED) {
    throw new NotFoundError("Product not found or unavailable.", "PRODUCT_NOT_FOUND");
  }

  if (product.store.status !== StoreStatus.ACTIVE) {
    throw new ForbiddenError("This store is currently unavailable.", "STORE_UNAVAILABLE");
  }

  if (options?.requireAiEligible && (!product.aiEnabled || !product.store.aiVerified)) {
    throw new NotFoundError(
      "Product is not available for AI discovery.",
      "PRODUCT_NOT_FOUND"
    );
  }

  const variant = variantId
    ? product.variants.find((v) => v.id === variantId)
    : product.variants[0];

  if (!variant) {
    throw new NotFoundError("Selected product variant not found.", "VARIANT_NOT_FOUND");
  }

  if (variant.stockQuantity <= 0) {
    throw new ConflictError("This item is currently out of stock.", "OUT_OF_STOCK");
  }

  const cart = await getOrCreateCart(userId);
  const existing = await prisma.cartItem.findUnique({
    where: { cartId_variantId: { cartId: cart.id, variantId: variant.id } },
  });

  const newQty = (existing?.quantity ?? 0) + quantity;
  if (newQty > variant.stockQuantity) {
    throw new ConflictError(
      `Only ${variant.stockQuantity} unit(s) available in stock.`,
      "INSUFFICIENT_STOCK"
    );
  }

  await prisma.cartItem.upsert({
    where: { cartId_variantId: { cartId: cart.id, variantId: variant.id } },
    update: { quantity: newQty },
    create: {
      cartId: cart.id,
      storeId: product.store.id,
      productId: product.id,
      variantId: variant.id,
      quantity: newQty,
    },
  });

  return getCustomerCart(userId);
}

export async function updateCustomerCartItem(
  userId: string,
  rawInput: unknown
): Promise<AuthoritativeCartSummary> {
  const parsed = updateCartItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid cart update."
    );
  }

  const { variantId, quantity } = parsed.data;
  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) {
    throw new NotFoundError("Cart item not found.", "CART_ITEM_NOT_FOUND");
  }

  const existing = await prisma.cartItem.findUnique({
    where: { cartId_variantId: { cartId: cart.id, variantId } },
    include: { variant: { select: { stockQuantity: true } } },
  });

  if (!existing) {
    throw new NotFoundError("Cart item not found.", "CART_ITEM_NOT_FOUND");
  }

  if (quantity === 0) {
    await prisma.cartItem.delete({ where: { id: existing.id } });
    return getCustomerCart(userId);
  }

  if (existing.variant.stockQuantity <= 0) {
    throw new ConflictError("This item is currently out of stock.", "OUT_OF_STOCK");
  }

  if (quantity > existing.variant.stockQuantity) {
    throw new ConflictError(
      `Only ${existing.variant.stockQuantity} unit(s) available in stock.`,
      "INSUFFICIENT_STOCK"
    );
  }

  await prisma.cartItem.update({
    where: { id: existing.id },
    data: { quantity },
  });

  return getCustomerCart(userId);
}

export async function removeCustomerCartItem(
  userId: string,
  variantId: string
): Promise<AuthoritativeCartSummary> {
  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (cart) {
    await prisma.cartItem.deleteMany({
      where: { cartId: cart.id, variantId },
    });
  }
  return getCustomerCart(userId);
}
