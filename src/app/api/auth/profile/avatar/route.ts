import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { updateOwnUserProfile } from "@/db/rbac-repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { enforceRateLimit, validateAvatarMagicBytes } from "@/lib/security";
import { requireAuthenticatedActor } from "@/lib/supabase/server";

const AVATAR_BUCKET = "profile-avatars";

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "profile-avatar-upload");
    const { actor, supabase } = await requireAuthenticatedActor();

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new ApiError(422, "AVATAR_FILE_REQUIRED", "Pilih file foto profil terlebih dahulu.");
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const check = validateAvatarMagicBytes(bytes, file.type);
    if (!check.valid || !check.ext || !check.contentType) {
      throw new ApiError(422, "INVALID_AVATAR_IMAGE", check.reason ?? "File gambar tidak valid.");
    }

    const storagePath = `${actor.id}/avatar-${randomUUID()}.${check.ext}`;
    const { error: uploadError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .upload(storagePath, bytes, {
        contentType: check.contentType,
        upsert: true,
        cacheControl: "3600",
      });

    if (uploadError) {
      throw new ApiError(
        502,
        "AVATAR_STORAGE_FAILED",
        `Gagal mengunggah foto profil ke penyimpanan: ${uploadError.message}`,
      );
    }

    const { data: pub } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(storagePath);
    const avatarUrl = pub.publicUrl;

    const profile = await updateOwnUserProfile({
      userId: actor.id,
      avatarUrl,
    });

    return NextResponse.json(
      { avatarUrl: profile.avatarUrl, profile },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    enforceRateLimit(request, "profile-avatar-delete");
    const { actor, supabase } = await requireAuthenticatedActor();

    if (actor.avatarUrl) {
      const marker = `/storage/v1/object/public/${AVATAR_BUCKET}/`;
      const idx = actor.avatarUrl.indexOf(marker);
      if (idx !== -1) {
        const objectPath = actor.avatarUrl.slice(idx + marker.length).split("?")[0];
        if (objectPath && objectPath.startsWith(`${actor.id}/`)) {
          await supabase.storage.from(AVATAR_BUCKET).remove([objectPath]);
        }
      }
    }

    const profile = await updateOwnUserProfile({
      userId: actor.id,
      avatarUrl: null,
    });

    return NextResponse.json(
      { avatarUrl: null, profile },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
