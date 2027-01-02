import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createSubmissionRecord,
  findOrCreateCreatorForBrand,
  getCampaignByIdUnscoped,
  listSubmissionsForCampaign,
} from "@/db/repository";
import type { SubmissionRecord } from "@/db/types";
import { ApiError, handleApiError } from "@/lib/errors";
import {
  enforceRateLimit,
  MAX_VIDEO_BYTES,
  validateMediaMagicBytes,
} from "@/lib/security";
import { requireBrandAccess } from "@/lib/supabase/server";

const jsonUploadSchema = z.object({
  campaignId: z.string().uuid("campaignId wajib berupa UUID kampanye yang valid."),
  creatorHandle: z.string().trim().min(2, "Handle kreator wajib diisi.").max(64),
  caption: z.string().trim().min(3, "Caption konten minimal 3 karakter.").max(1500),
  transcript: z.string().trim().min(3, "Isi ucapan video minimal 3 karakter.").max(4000),
  durationSec: z.number().int().min(3).max(600).default(15),
  parentSubmissionId: z.string().uuid().nullable().optional(),
  sourceEngine: z.enum(["direct_upload", "luna_companion"]).default("direct_upload"),
});

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "submission-upload");
    const contentType = request.headers.get("content-type") ?? "";

    const subId = randomUUID();
    let campaignId = "";
    let creatorHandle = "";
    let caption = "";
    let transcript = "";
    let durationSec = 15;
    let parentSubmissionId: string | null = null;
    let sourceEngine: SubmissionRecord["sourceEngine"] = "direct_upload";
    let videoFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      campaignId = String(form.get("campaignId") || "").trim();
      creatorHandle = String(form.get("creatorHandle") || "").trim();
      caption = String(form.get("caption") || "").trim();
      transcript = String(form.get("transcript") || caption).trim();
      durationSec = Math.min(600, Math.max(3, Number(form.get("durationSec") || 15) || 15));
      const rawParent = form.get("parentSubmissionId");
      parentSubmissionId =
        typeof rawParent === "string" && rawParent.trim() ? rawParent.trim() : null;
      const rawSource = String(form.get("sourceEngine") || "direct_upload");
      sourceEngine = rawSource === "luna_companion" ? "luna_companion" : "direct_upload";

      if (!campaignId) {
        throw new ApiError(422, "CAMPAIGN_ID_REQUIRED", "Pilih kampanye terlebih dahulu.");
      }
      if (!creatorHandle || creatorHandle.length < 2) {
        throw new ApiError(422, "CREATOR_HANDLE_REQUIRED", "Handle kreator wajib diisi.");
      }
      const file = form.get("file");
      if (!(file instanceof File)) {
        throw new ApiError(422, "VIDEO_FILE_REQUIRED", "File video MP4/WebM wajib diunggah.");
      }
      videoFile = file;
    } else {
      const parsed = jsonUploadSchema.parse(await request.json());
      campaignId = parsed.campaignId;
      creatorHandle = parsed.creatorHandle;
      caption = parsed.caption;
      transcript = parsed.transcript;
      durationSec = parsed.durationSec;
      parentSubmissionId = parsed.parentSubmissionId ?? null;
      sourceEngine = parsed.sourceEngine;
    }

    const campaign = await getCampaignByIdUnscoped(campaignId);
    if (!campaign || !campaign.brandId) {
      throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Kampanye tujuan tidak ditemukan.");
    }

    // Verify caller is an active member of the campaign's owning brand.
    const { actor, supabase, brand, brandRole } = await requireBrandAccess(
      ["owner", "admin", "kreator"],
      { explicitBrandId: campaign.brandId },
    );

    let storagePath = `text-only/${brand.id}/${campaignId}/${subId}.json`;
    let videoMimeType: string | null = null;
    let fileSizeBytes: number | null = null;
    let videoSignedUrl: string | null = null;

    if (videoFile) {
      if (videoFile.size > MAX_VIDEO_BYTES) {
        throw new ApiError(
          413,
          "VIDEO_TOO_LARGE",
          `Ukuran video ${(videoFile.size / (1024 * 1024)).toFixed(1)} MB melebihi batas maksimal 12 MB.`,
        );
      }

      const bytes = new Uint8Array(await videoFile.arrayBuffer());
      const check = validateMediaMagicBytes(bytes, videoFile.type);
      if (!check.valid) {
        throw new ApiError(
          422,
          "INVALID_MEDIA_MAGIC_BYTES",
          check.reason || "Header file video tidak valid (hanya MP4/WebM asli yang diizinkan).",
        );
      }

      const ext = check.detectedFormat === "webm" ? "webm" : "mp4";
      videoMimeType = ext === "webm" ? "video/webm" : "video/mp4";
      fileSizeBytes = bytes.byteLength;
      storagePath = `${brand.id}/${campaignId}/${subId}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("creator-videos")
        .upload(storagePath, bytes, {
          contentType: videoMimeType,
          upsert: false,
        });

      if (uploadErr) {
        throw new ApiError(
          502,
          "STORAGE_UPLOAD_FAILED",
          `Gagal mengunggah video ke penyimpanan aman: ${uploadErr.message}`,
        );
      }

      const { data: signedData } = await supabase.storage
        .from("creator-videos")
        .createSignedUrl(storagePath, 3600);
      videoSignedUrl = signedData?.signedUrl ?? null;

      if (!caption) {
        caption = `Unggahan video ${creatorHandle} (${ext.toUpperCase()}).`;
      }
      if (!transcript) {
        transcript = caption;
      }
    }

    const effectiveHandle =
      brandRole === "kreator" && actor.creatorHandle ? actor.creatorHandle : creatorHandle;

    const normalizedEffective = effectiveHandle.trim().startsWith("@")
      ? effectiveHandle.trim().toLowerCase()
      : `@${effectiveHandle.trim().toLowerCase()}`;
    const shouldLinkActorUser =
      brandRole === "kreator" ||
      (actor.isPlatformDeveloper &&
        Boolean(actor.creatorHandle) &&
        actor.creatorHandle!.toLowerCase() === normalizedEffective);

    const creator = await findOrCreateCreatorForBrand({
      brandId: brand.id,
      ownerId: actor.id,
      userId: shouldLinkActorUser ? actor.id : null,
      handle: effectiveHandle,
      displayName: shouldLinkActorUser ? actor.displayName : undefined,
    });

    const existingSubs = await listSubmissionsForCampaign(brand.id, campaignId);
    let version = 1;
    if (parentSubmissionId) {
      const parent = existingSubs.find((s) => s.id === parentSubmissionId);
      if (parent) version = parent.version + 1;
    } else {
      const sameCreatorVersions = existingSubs
        .filter((s) => s.creatorId === creator.id)
        .map((s) => s.version);
      if (sameCreatorVersions.length > 0) {
        version = Math.max(...sameCreatorVersions) + 1;
      }
    }

    const now = new Date().toISOString();
    const midSec = Math.min(Math.max(1, Math.floor(durationSec / 2)), durationSec);

    const submission = await createSubmissionRecord({
      id: subId,
      brandId: brand.id,
      campaignId,
      creatorId: creator.id,
      creatorHandle: creator.handle,
      parentSubmissionId,
      version,
      sourceEngine,
      caption,
      durationSec,
      storagePath,
      videoMimeType,
      fileSizeBytes,
      frames: [
        {
          startSec: 0,
          endSec: Math.min(4, durationSec),
          scene: "Pembuka",
          visual: `Draf v${version} (${creator.handle})`,
          spoken: transcript.slice(0, 140),
          severity: "safe",
        },
        {
          startSec: Math.min(5, durationSec),
          endSec: durationSec,
          scene: "Isi & CTA",
          visual: caption.slice(0, 120),
          spoken: transcript,
          severity: "safe",
        },
      ],
      inspectionArtifact: {
        transcript,
        onScreenTexts: [caption],
        visualObservations: [
          videoMimeType
            ? `Video ${videoMimeType} (${Math.round((fileSizeBytes ?? 0) / 1024)} KB) tersimpan aman pada ruang kerja ${brand.name}`
            : `Naskah & caption draf v${version} tersimpan pada ruang kerja ${brand.name}`,
        ],
        analysisEngine: "sandbox-deterministic",
        modelId: "pending-audit",
        inspectedAt: now,
        durationMs: 0,
        segments: [
          {
            timestampSec: midSec,
            timestampLabel: `00:${String(midSec).padStart(2, "0")}`,
            channel: "audio",
            text: transcript,
          },
          {
            timestampSec: Math.max(0, durationSec - 1),
            timestampLabel: `00:${String(Math.max(0, durationSec - 1)).padStart(2, "0")}`,
            channel: "caption",
            text: caption,
          },
        ],
      },
    });

    return NextResponse.json(
      { submission: { ...submission, videoSignedUrl } },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
