import { ForbiddenError } from "@/lib/errors";
import { PlatformRole, StoreStatus, type Store, type User } from "@prisma/client";

/**
 * Pure multi-tenant ownership assertion.
 * Throws 403 ForbiddenError on cross-store access or when an ACTIVE store is required.
 */
export function assertStoreOwnership(
  userId: string,
  store: Pick<Store, "ownerUserId" | "status">,
  options?: { requireActive?: boolean }
): void {
  if (store.ownerUserId !== userId) {
    throw new ForbiddenError(
      "You do not own this store.",
      "CROSS_TENANT_ACCESS_DENIED"
    );
  }

  if (options?.requireActive && store.status !== StoreStatus.ACTIVE) {
    throw new ForbiddenError(
      "This store is currently suspended.",
      "STORE_SUSPENDED"
    );
  }
}

/**
 * Pure Pockify Admin role assertion (`OPS_ADMIN` or `SUPER_ADMIN`).
 */
export function assertAdminRole(
  user: Pick<User, "platformRole">,
  requiredRole: "OPS_ADMIN" | "SUPER_ADMIN" = "OPS_ADMIN"
): void {
  if (requiredRole === "SUPER_ADMIN") {
    if (user.platformRole !== PlatformRole.SUPER_ADMIN) {
      throw new ForbiddenError("Super Admin access required.");
    }
    return;
  }

  if (
    user.platformRole !== PlatformRole.OPS_ADMIN &&
    user.platformRole !== PlatformRole.SUPER_ADMIN
  ) {
    throw new ForbiddenError("Pockify Admin access required.");
  }
}
