import { prisma } from "@/db";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { resolveReviewOutcomeTag } from "@/lib/review-rules";
import { createReviewSchema } from "@/lib/validators/commerce";

/**
 * Creates a verified-buyer review for a specific `orderItemId`.
 *
 * Rules enforced server-side (.agents/rules/security-and-tenancy.md #5):
 * 1. Order item must exist and belong to `userId` (403 otherwise).
 * 2. Parent order status MUST be DELIVERED, NOT_DELIVERED_DISPUTED, or CANCELLED_BY_MERCHANT (403 otherwise).
 * 3. Strictly 1 review per `orderItemId` (409 otherwise).
 * 4. Immutable `orderOutcomeTag` is computed server-side (never client-supplied).
 * 5. Automatically updates product & store `ratingAvg` and `reviewCount`.
 */
export async function createVerifiedBuyerReview(
  userId: string,
  rawInput: unknown
) {
  const parsed = createReviewSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid review input."
    );
  }

  const { orderItemId, rating, comment } = parsed.data;

  const orderItem = await prisma.orderItem.findUnique({
    where: { id: orderItemId },
    include: {
      order: { select: { id: true, userId: true, status: true, storeId: true } },
      review: { select: { id: true } },
    },
  });

  if (!orderItem) {
    throw new NotFoundError("Order item not found.", "ORDER_ITEM_NOT_FOUND");
  }

  if (orderItem.order.userId !== userId) {
    throw new ForbiddenError(
      "Only the verified buyer who placed this order can review this product.",
      "NOT_VERIFIED_BUYER"
    );
  }

  const outcomeTag = resolveReviewOutcomeTag(orderItem.order.status);
  if (!outcomeTag) {
    throw new ForbiddenError(
      "Reviews are unlocked only after an order is Delivered, Not Delivered / Disputed, or Cancelled by Merchant.",
      "ORDER_NOT_ELIGIBLE_FOR_REVIEW"
    );
  }

  if (orderItem.review) {
    throw new ConflictError(
      "You have already submitted a review for this order item.",
      "REVIEW_ALREADY_EXISTS"
    );
  }

  const review = await prisma.review.create({
    data: {
      productId: orderItem.productId,
      storeId: orderItem.storeId,
      orderId: orderItem.order.id,
      orderItemId: orderItem.id,
      userId,
      rating,
      comment,
      orderOutcomeTag: outcomeTag,
    },
  });

  await recalculateRatings(orderItem.productId, orderItem.storeId);
  return review;
}

async function recalculateRatings(productId: string, storeId: string) {
  const [productAgg, storeAgg] = await Promise.all([
    prisma.review.aggregate({
      where: { productId },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.review.aggregate({
      where: { storeId },
      _avg: { rating: true },
      _count: { _all: true },
    }),
  ]);

  await Promise.all([
    prisma.product.update({
      where: { id: productId },
      data: {
        ratingAvg: productAgg._avg.rating
          ? Math.round(productAgg._avg.rating * 100) / 100
          : 0,
        reviewCount: productAgg._count._all,
      },
    }),
    prisma.store.update({
      where: { id: storeId },
      data: {
        ratingAvg: storeAgg._avg.rating
          ? Math.round(storeAgg._avg.rating * 100) / 100
          : 0,
        reviewCount: storeAgg._count._all,
      },
    }),
  ]);
}
