import { NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import { signMcpCustomerToken } from "@/mcp/token";
import { handleApiError } from "@/lib/api";

export async function POST() {
  try {
    const user = await requireUser();
    const issued = signMcpCustomerToken(user.id);
    return NextResponse.json(issued);
  } catch (err) {
    return handleApiError(err);
  }
}
