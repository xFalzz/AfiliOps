import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { requireAuthenticatedActor } from "@/lib/supabase/server";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Masukkan kata sandi saat ini untuk verifikasi."),
  newPassword: z
    .string()
    .min(8, "Kata sandi baru minimal 8 karakter.")
    .max(128, "Kata sandi terlalu panjang."),
});

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "password-change");
    const { actor, supabase } = await requireAuthenticatedActor();
    const parsed = changePasswordSchema.parse(await request.json());

    if (parsed.currentPassword === parsed.newPassword) {
      throw new ApiError(
        422,
        "PASSWORD_UNCHANGED",
        "Kata sandi baru harus berbeda dengan kata sandi saat ini.",
      );
    }

    // Re-authenticate with current password before allowing credential update.
    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: actor.email,
      password: parsed.currentPassword,
    });
    if (verifyErr) {
      throw new ApiError(
        401,
        "INVALID_CURRENT_PASSWORD",
        "Kata sandi saat ini belum cocok. Periksa kembali lalu coba lagi.",
      );
    }

    const { error: updateErr } = await supabase.auth.updateUser({
      password: parsed.newPassword,
    });
    if (updateErr) {
      throw new ApiError(400, "PASSWORD_UPDATE_FAILED", updateErr.message);
    }

    return NextResponse.json(
      { ok: true, message: "Kata sandi berhasil diperbarui." },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
