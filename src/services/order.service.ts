import { prisma } from "@/db";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { requireStoreOwner } from "@/services/auth.service";
import { OrderStatus } from "@prisma/client";

const MERCHANT_ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED_BY_MERCHANT],
  CONFIRMED: [OrderStatus.DISPATCHED, OrderStatus.CANCELLED_BY_MERCHANT],
  DISPATCHED: [OrderStatus.DELIVERED, OrderStatus.NOT_DELIVERED_DISPUTED],
  DELIVERED: [],
  CANCELLED_BY_CUSTOMER: [],
  CANCELLED_BY_MERCHANT: [],
  NOT_DELIVERED_DISPUTED: [OrderStatus.DELIVERED],
};

/**
 * Lists all COD orders for a Merchant's store (includes Storefront vs AI_PLUGIN badge).
 * Intentionally allows SUSPENDED store owners to view & finish existing in-progress orders.
 */
export async function listStoreOrdersForMerchant(
  ownerUserId: string,
  storeId: string
) {
  await requireStoreOwner(ownerUserId, storeId);

  return prisma.order.findMany({
    where: { storeId },
    orderBy: { createdAt: "desc" },
    include: {
      storeCustomer: {
        select: { name: true, phone: true, city: true, defaultAddress: true },
      },
      items: true,
    },
  });
}

/**
 * Advances an order's COD status by the Store Owner.
 * Restores stock if cancelled by merchant while still Pending/Confirmed,
 * and recalculates the store's public fulfillment rate.
 */
export async function updateStoreOrderStatusByMerchant(
  ownerUserId: string,
  storeId: string,
  orderId: string,
  nextStatus: OrderStatus
) {
  await requireStoreOwner(ownerUserId, storeId);

  const order = await prisma.order.findFirst({
    where: { id: orderId, storeId },
    include: { items: true },
  });

  if (!order) {
    throw new NotFoundError("Order not found in this store.", "ORDER_NOT_FOUND");
  }

  const allowed = MERCHANT_ALLOWED_TRANSITIONS[order.status] ?? [];
  if (!allowed.includes(nextStatus)) {
    throw new ValidationError(
      `Cannot change order status from ${order.status} to ${nextStatus}.`,
      "INVALID_STATUS_TRANSITION"
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.order.update({
      where: { id: order.id },
      data: { status: nextStatus },
      include: {
        storeCustomer: {
          select: { name: true, phone: true, city: true, defaultAddress: true },
        },
        items: true,
      },
    });

    // Restock if merchant cancels before dispatch
    if (nextStatus === OrderStatus.CANCELLED_BY_MERCHANT) {
      for (const item of order.items) {
        await tx.productVariant.updateMany({
          where: { id: item.variantId, storeId },
          data: { stockQuantity: { increment: item.quantity } },
        });
      }
    }

    return result;
  });

  await recalculateStoreFulfillmentRate(storeId);
  return updated;
}

/**
 * Customer order lookup (shared by `/account` AND MCP `get_order_status`).
 * Strictly scoped to authenticated `userId` — accessing another customer's order fails cleanly.
 */
export async function listCustomerOrders(userId: string, orderIdOrNumber?: string) {
  if (orderIdOrNumber) {
    const order = await prisma.order.findFirst({
      where: {
        userId,
        OR: [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }],
      },
      include: {
        store: { select: { id: true, name: true, slug: true, city: true } },
        items: {
          include: {
            review: {
              select: { id: true, rating: true, comment: true, orderOutcomeTag: true },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundError(
        "Order not found for your account.",
        "ORDER_NOT_FOUND"
      );
    }

    return [order];
  }

  return prisma.order.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 25,
    include: {
      store: { select: { id: true, name: true, slug: true, city: true } },
      items: {
        include: {
          review: {
            select: { id: true, rating: true, comment: true, orderOutcomeTag: true },
          },
        },
      },
    },
  });
}

/**
 * Customer self-service order actions:
 * - CANCEL: allowed ONLY while order is `PENDING` (restores stock).
 * - DISPUTE: marks `NOT_DELIVERED_DISPUTED` on overdue `CONFIRMED`/`DISPATCHED` orders
 *   so the verified buyer can leave a non-delivery protected review.
 */
export async function customerUpdateOrderStatus(
  userId: string,
  orderId: string,
  action: "CANCEL" | "DISPUTE"
) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });

  if (!order) {
    throw new NotFoundError("Order not found.", "ORDER_NOT_FOUND");
  }

  if (order.userId !== userId) {
    throw new ForbiddenError(
      "You cannot modify another customer's order.",
      "FORBIDDEN"
    );
  }

  if (action === "CANCEL") {
    if (order.status !== OrderStatus.PENDING) {
      throw new ConflictError(
        "Orders can only be cancelled while still Pending.",
        "CANNOT_CANCEL_ORDER"
      );
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.CANCELLED_BY_CUSTOMER },
      });

      for (const item of order.items) {
        await tx.productVariant.updateMany({
          where: { id: item.variantId, storeId: order.storeId },
          data: { stockQuantity: { increment: item.quantity } },
        });
      }

      return updated;
    });
  }

  // action === "DISPUTE"
  if (
    order.status !== OrderStatus.CONFIRMED &&
    order.status !== OrderStatus.DISPATCHED
  ) {
    throw new ConflictError(
      "Only Confirmed or Dispatched orders can be marked as Not Delivered / Disputed.",
      "CANNOT_DISPUTE_ORDER"
    );
  }

  const disputed = await prisma.order.update({
    where: { id: order.id },
    data: { status: OrderStatus.NOT_DELIVERED_DISPUTED },
  });

  await recalculateStoreFulfillmentRate(order.storeId);
  return disputed;
}

/**
 * Public confirmation lookup by orderNumber (returns non-PII summary for the confirmation screen).
 */
export async function getOrderConfirmationByNumber(
  storeSlug: string,
  orderNumber: string
) {
  const order = await prisma.order.findFirst({
    where: {
      orderNumber,
      store: { slug: storeSlug.toLowerCase() },
    },
    include: {
      store: { select: { name: true, slug: true, city: true, contactInfo: true } },
      items: true,
    },
  });

  if (!order) {
    throw new NotFoundError("Order confirmation not found.", "ORDER_NOT_FOUND");
  }

  return order;
}

export async function recalculateStoreFulfillmentRate(storeId: string) {
  const terminalCounts = await prisma.order.groupBy({
    by: ["status"],
    where: {
      storeId,
      status: {
        in: [
          OrderStatus.DELIVERED,
          OrderStatus.CANCELLED_BY_MERCHANT,
          OrderStatus.NOT_DELIVERED_DISPUTED,
        ],
      },
    },
    _count: { _all: true },
  });

  let delivered = 0;
  let totalMerchantOutcome = 0;
  for (const row of terminalCounts) {
    totalMerchantOutcome += row._count._all;
    if (row.status === OrderStatus.DELIVERED) {
      delivered = row._count._all;
    }
  }

  const rate =
    totalMerchantOutcome === 0
      ? 100
      : Math.round((delivered / totalMerchantOutcome) * 10000) / 100;

  await prisma.store.update({
    where: { id: storeId },
    data: { fulfillmentRate: rate },
  });
}
