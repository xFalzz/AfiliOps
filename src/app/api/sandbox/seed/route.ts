import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      code: "SANDBOX_SEED_DISABLED",
      message:
        "Mode data dummy telah dinonaktifkan. Seluruh data kini tersimpan dan disinkronkan secara realtime melalui Supabase PostgreSQL.",
    },
    { status: 410, headers: { "Cache-Control": "no-store" } },
  );
}
