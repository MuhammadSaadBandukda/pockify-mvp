import { NextResponse } from "next/server";
import { listMasterCategories } from "@/services/catalog.service";
import { handleApiError } from "@/lib/api";

export async function GET() {
  try {
    const categories = await listMasterCategories();
    return NextResponse.json({ categories });
  } catch (err) {
    return handleApiError(err);
  }
}
