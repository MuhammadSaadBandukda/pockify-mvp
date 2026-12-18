import { getNeonAuth, isNeonAuthConfigured } from "@/lib/auth/server";
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

async function handle(
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH",
  request: Request,
  context: RouteContext
) {
  if (!isNeonAuthConfigured()) {
    return NextResponse.json(
      {
        error: "AUTH_NOT_CONFIGURED",
        message:
          "Neon Auth environment variables (NEON_AUTH_BASE_URL, NEON_AUTH_COOKIE_SECRET) are not configured yet.",
      },
      { status: 503 }
    );
  }

  const handler = getNeonAuth().handler();
  return handler[method](request, context);
}

export async function GET(request: Request, context: RouteContext) {
  return handle("GET", request, context);
}

export async function POST(request: Request, context: RouteContext) {
  return handle("POST", request, context);
}

export async function PUT(request: Request, context: RouteContext) {
  return handle("PUT", request, context);
}

export async function DELETE(request: Request, context: RouteContext) {
  return handle("DELETE", request, context);
}

export async function PATCH(request: Request, context: RouteContext) {
  return handle("PATCH", request, context);
}
