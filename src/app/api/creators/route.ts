import { NextResponse } from "next/server";
import { getStore } from "@/db/store";
import { handleApiError } from "@/lib/errors";
import { serializeCreator } from "@/lib/serialize";

export async function GET() {
  try {
    const store = getStore();
    return NextResponse.json(
      {
        creators: Array.from(store.creators.values()).map(serializeCreator),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
