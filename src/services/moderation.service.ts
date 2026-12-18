import { prisma } from "@/db";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { assertAdminRole } from "@/lib/auth/guards";
import { createProductReportSchema } from "@/lib/validators/commerce";
import { ProductStatus, ReportStatus, type User } from "@prisma/client";

/**
 * Customer "Report Product" submission (FR-MVP-04).
 */
export async function createProductReport(userId: string, rawInput: unknown) {
  const parsed = createProductReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid report input."
    );
  }

  const product = await prisma.product.findUnique({
    where: { id: parsed.data.productId },
    select: { id: true, storeId: true },
  });

  if (!product) {
    throw new NotFoundError("Product not found.", "PRODUCT_NOT_FOUND");
  }

  return prisma.productReport.create({
    data: {
      productId: product.id,
      storeId: product.storeId,
      reporterUserId: userId,
      reason: parsed.data.reason,
      status: ReportStatus.OPEN,
    },
  });
}

export async function listProductReportsForAdmin(
  adminUser: Pick<User, "platformRole">
) {
  assertAdminRole(adminUser);

  return prisma.productReport.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: {
      product: {
        select: { id: true, title: true, slug: true, status: true, aiEnabled: true },
      },
      store: { select: { id: true, name: true, slug: true } },
      reporter: { select: { id: true, email: true, fullName: true } },
      resolvedByAdmin: { select: { id: true, email: true, fullName: true } },
    },
  });
}

/**
 * Admin moderation action:
 * - TAKEDOWN: immediately unpublishes/archives product (`status = ARCHIVED`, `aiEnabled = false`),
 *   logs `takedownReason`, and marks report `RESOLVED`.
 * - DISMISS: marks report `DISMISSED`.
 */
export async function resolveProductReportByAdmin(
  adminUser: Pick<User, "id" | "platformRole">,
  reportId: string,
  input: { action: "TAKEDOWN" | "DISMISS"; notes?: string }
) {
  assertAdminRole(adminUser);

  const report = await prisma.productReport.findUnique({
    where: { id: reportId },
    select: { id: true, productId: true },
  });

  if (!report) {
    throw new NotFoundError("Product report not found.", "REPORT_NOT_FOUND");
  }

  return prisma.$transaction(async (tx) => {
    if (input.action === "TAKEDOWN") {
      await tx.product.update({
        where: { id: report.productId },
        data: {
          status: ProductStatus.ARCHIVED,
          aiEnabled: false,
          takedownReason:
            input.notes?.trim() || "Removed by Pockify Trust & Safety Admin.",
        },
      });
    }

    return tx.productReport.update({
      where: { id: report.id },
      data: {
        status:
          input.action === "TAKEDOWN"
            ? ReportStatus.RESOLVED
            : ReportStatus.DISMISSED,
        resolvedByAdminId: adminUser.id,
        resolutionNotes: input.notes?.trim() || null,
      },
    });
  });
}
