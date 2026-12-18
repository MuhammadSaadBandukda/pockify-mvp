import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import {
  addToCustomerCart,
  getCustomerCart,
  removeCustomerCartItem,
  updateCustomerCartItem,
} from "@/services/cart.service";
import { handleApiError } from "@/lib/api";

export async function GET() {
  try {
    const user = await requireUser();
    const cart = await getCustomerCart(user.id);
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const cart = await addToCustomerCart(user.id, body);
    return NextResponse.json({ cart }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const cart = await updateCustomerCartItem(user.id, body);
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireUser();
    const variantId = request.nextUrl.searchParams.get("variantId") ?? "";
    const cart = await removeCustomerCartItem(user.id, variantId);
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}
