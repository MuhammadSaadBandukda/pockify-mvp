import { describe, expect, it } from "vitest";
import { OrderStatus, ReviewOutcomeTag } from "@prisma/client";
import {
  addToCartSchema,
  pakistaniPhoneSchema,
} from "@/lib/validators/commerce";
import {
  formatReviewOutcomeBadge,
  resolveReviewOutcomeTag,
} from "@/lib/review-rules";
import {
  signMcpCustomerToken,
  verifyMcpCustomerToken,
} from "@/mcp/token";

describe("Zero-trust cart validation (fake price prompt-injection defense)", () => {
  it("strips fabricated price_pkr and discount fields from LLM/client payloads", () => {
    const parsed = addToCartSchema.parse({
      productId: "prod_1",
      variantId: "var_1",
      quantity: 2,
      price_pkr: 1,
      discount: 99,
      total_pkr: 2,
    });

    expect(parsed).toEqual({
      productId: "prod_1",
      variantId: "var_1",
      quantity: 2,
    });
    expect("price_pkr" in parsed).toBe(false);
    expect("discount" in parsed).toBe(false);
  });

  it("rejects non-positive quantities", () => {
    expect(
      addToCartSchema.safeParse({ productId: "prod_1", quantity: 0 }).success
    ).toBe(false);
    expect(
      addToCartSchema.safeParse({ productId: "prod_1", quantity: -3 }).success
    ).toBe(false);
  });
});

describe("Pakistani mobile number validation for COD checkout", () => {
  it("accepts valid Pakistani mobile formats", () => {
    expect(pakistaniPhoneSchema.safeParse("03001234567").success).toBe(true);
    expect(pakistaniPhoneSchema.safeParse("0321-123-4567").success).toBe(true);
    expect(pakistaniPhoneSchema.safeParse("+923001234567").success).toBe(true);
  });

  it("rejects invalid phone numbers", () => {
    expect(pakistaniPhoneSchema.safeParse("12345").success).toBe(false);
    expect(pakistaniPhoneSchema.safeParse("02112345678").success).toBe(false);
  });
});

describe("Verified-buyer review eligibility & immutable outcome badges (FR-MVP-06)", () => {
  it("blocks reviews for Pending, Confirmed, Dispatched, and Customer-Cancelled orders", () => {
    expect(resolveReviewOutcomeTag(OrderStatus.PENDING)).toBeNull();
    expect(resolveReviewOutcomeTag(OrderStatus.CONFIRMED)).toBeNull();
    expect(resolveReviewOutcomeTag(OrderStatus.DISPATCHED)).toBeNull();
    expect(resolveReviewOutcomeTag(OrderStatus.CANCELLED_BY_CUSTOMER)).toBeNull();
  });

  it("unlocks reviews with immutable outcome tags for Delivered, Disputed, and Merchant-Cancelled", () => {
    expect(resolveReviewOutcomeTag(OrderStatus.DELIVERED)).toBe(
      ReviewOutcomeTag.VERIFIED_DELIVERED
    );
    expect(resolveReviewOutcomeTag(OrderStatus.NOT_DELIVERED_DISPUTED)).toBe(
      ReviewOutcomeTag.VERIFIED_NOT_DELIVERED
    );
    expect(resolveReviewOutcomeTag(OrderStatus.CANCELLED_BY_MERCHANT)).toBe(
      ReviewOutcomeTag.VERIFIED_CANCELLED_BY_MERCHANT
    );
    expect(
      formatReviewOutcomeBadge(ReviewOutcomeTag.VERIFIED_NOT_DELIVERED)
    ).toBe("Verified — Not Delivered");
  });
});

describe("MCP Customer Bearer Token signing & verification", () => {
  it("verifies valid signed tokens and rejects tampered or expired tokens", () => {
    const { token } = signMcpCustomerToken("user_123", 3600);
    expect(verifyMcpCustomerToken(token)).toBe("user_123");

    // Tampered signature
    expect(verifyMcpCustomerToken(`${token}tampered`)).toBeNull();

    // Expired token
    const expired = signMcpCustomerToken("user_123", -10);
    expect(verifyMcpCustomerToken(expired.token)).toBeNull();
  });
});
