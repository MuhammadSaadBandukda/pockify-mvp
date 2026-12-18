import { Prisma, ProductStatus, StoreStatus } from "@prisma/client";

/**
 * Mandatory eligibility clause for ALL public MCP product queries:
 * Draft, Archived, Storefront-Only, Unverified, and Suspended store products
 * are NEVER returned.
 */
export function buildPublicAiEligibilityWhere(): Prisma.ProductWhereInput {
  return {
    status: ProductStatus.PUBLISHED,
    aiEnabled: true,
    store: {
      status: StoreStatus.ACTIVE,
      aiVerified: true,
    },
  };
}
