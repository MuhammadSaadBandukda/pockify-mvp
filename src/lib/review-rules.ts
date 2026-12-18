import { OrderStatus, ReviewOutcomeTag } from "@prisma/client";

/**
 * Maps an order status to its immutable verified-buyer review outcome badge.
 * Returns null if the order is NOT eligible for review (e.g. PENDING, CONFIRMED,
 * DISPATCHED, or CANCELLED_BY_CUSTOMER).
 *
 * Per FR-MVP-06 (Non-Delivery Protection):
 * Verified buyers CAN leave reviews on Delivered orders AND on orders that were
 * Not Delivered / Disputed or Cancelled by Merchant.
 */
export function resolveReviewOutcomeTag(
  status: OrderStatus
): ReviewOutcomeTag | null {
  switch (status) {
    case OrderStatus.DELIVERED:
      return ReviewOutcomeTag.VERIFIED_DELIVERED;
    case OrderStatus.NOT_DELIVERED_DISPUTED:
      return ReviewOutcomeTag.VERIFIED_NOT_DELIVERED;
    case OrderStatus.CANCELLED_BY_MERCHANT:
      return ReviewOutcomeTag.VERIFIED_CANCELLED_BY_MERCHANT;
    default:
      return null;
  }
}

export function formatReviewOutcomeBadge(tag: ReviewOutcomeTag): string {
  switch (tag) {
    case ReviewOutcomeTag.VERIFIED_DELIVERED:
      return "Verified — Delivered";
    case ReviewOutcomeTag.VERIFIED_NOT_DELIVERED:
      return "Verified — Not Delivered";
    case ReviewOutcomeTag.VERIFIED_CANCELLED_BY_MERCHANT:
      return "Verified — Cancelled by Merchant";
  }
}
