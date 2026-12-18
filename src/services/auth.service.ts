import { prisma } from "@/db";
import { getNeonAuth, isNeonAuthConfigured } from "@/lib/auth/server";
import { assertAdminRole, assertStoreOwnership } from "@/lib/auth/guards";
import { NotFoundError, UnauthorizedError } from "@/lib/errors";
import { PlatformRole, type Store, type User } from "@prisma/client";

export { assertAdminRole, assertStoreOwnership };

interface SessionUserLike {
  id: string;
  email?: string | null;
  name?: string | null;
}

/**
 * Reads the verified Neon Auth session on the server and syncs/returns
 * the corresponding Pockify `users` record.
 * NEVER trusts client-supplied user IDs from request bodies or headers.
 */
export async function getCurrentUser(): Promise<User | null> {
  if (!isNeonAuthConfigured()) {
    return null;
  }

  const sessionResult = await getNeonAuth().getSession();
  const sessionUser = extractSessionUser(sessionResult);
  if (!sessionUser) {
    return null;
  }

  const email =
    sessionUser.email?.trim().toLowerCase() ||
    `${sessionUser.id}@users.pockify.local`;

  return prisma.user.upsert({
    where: { authProviderId: sessionUser.id },
    update: {
      email,
      ...(sessionUser.name ? { fullName: sessionUser.name } : {}),
    },
    create: {
      authProviderId: sessionUser.id,
      email,
      fullName: sessionUser.name ?? null,
      platformRole: PlatformRole.USER,
    },
  });
}

function extractSessionUser(sessionResult: unknown): SessionUserLike | null {
  if (!sessionResult || typeof sessionResult !== "object") return null;

  // Handle both `{ data: { user } }` and `{ user }` shapes returned by Better Auth / Neon Auth
  const obj = sessionResult as Record<string, unknown>;
  const data = (obj.data as Record<string, unknown> | undefined) ?? obj;
  const user = data?.user as Record<string, unknown> | undefined;

  if (!user || typeof user.id !== "string" || user.id.length === 0) {
    return null;
  }

  return {
    id: user.id,
    email: typeof user.email === "string" ? user.email : null,
    name: typeof user.name === "string" ? user.name : null,
  };
}

/**
 * Throws 401 Unauthorized if no verified session exists.
 */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    throw new UnauthorizedError("Please sign in to continue.");
  }
  return user;
}

/**
 * Core multi-tenant authorization guard (see .agents/rules/security-and-tenancy.md).
 * Verifies that `store.ownerUserId === userId`.
 * Returns 403 Forbidden on any cross-store access attempt.
 */
export async function requireStoreOwner(
  userId: string,
  storeId: string,
  options?: { requireActive?: boolean }
): Promise<Store> {
  const store = await prisma.store.findUnique({
    where: { id: storeId },
  });

  if (!store) {
    throw new NotFoundError("Store not found.", "STORE_NOT_FOUND");
  }

  assertStoreOwnership(userId, store, options);
  return store;
}

export async function requireAdmin(
  requiredRole: "OPS_ADMIN" | "SUPER_ADMIN" = "OPS_ADMIN"
): Promise<User> {
  const user = await requireUser();
  assertAdminRole(user, requiredRole);
  return user;
}
