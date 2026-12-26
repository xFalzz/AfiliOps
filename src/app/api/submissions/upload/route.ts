import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_CAMPAIGN_ID, getStore } from "@/db/store";
import type { SubmissionRecord } from "@/db/types";
import { ApiError, handleApiError } from "@/lib/errors";
import {
  enforceRateLimit,
  MAX_VIDEO_BYTES,
  validateMediaMagicBytes,
} from "@/lib/security";

const jsonUploadSchema = z.object({
  campaignId: z.string().min(1).default(DEFAULT_CAMPAIGN_ID),
  creatorHandle: z.string().min(2).max(60).default("@nadia.glow"),
  caption: z.string().min(3).max(1500),
  transcript: z.string().max(4000).optional(),
  durationSec: z.number().int().min(3).max(60).default(15),
  parentSubmissionId: z.string().nullable().optional(),
  sourceEngine: z.enum(["direct_upload", "luna_companion", "demo_sample"]).default("direct_upload"),
});

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "submission-upload");
    const store = getStore();
    const contentType = request.headers.get("content-type") ?? "";

    let campaignId = DEFAULT_CAMPAIGN_ID;
    let creatorHandle = "@nadia.glow";
    let caption = "";
    let transcript = "";
    let durationSec = 15;
    let parentSubmissionId: string | null = null;
    let sourceEngine: SubmissionRecord["sourceEngine"] = "direct_upload";
    let storagePath = "";

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      campaignId = String(form.get("campaignId") || DEFAULT_CAMPAIGN_ID);
      creatorHandle = String(form.get("creatorHandle") || "@nadia.glow").trim();
      caption = String(form.get("caption") || "").trim();
      transcript = String(form.get("transcript") || caption).trim();
      durationSec = Math.min(60, Math.max(3, Number(form.get("durationSec") || 15) || 15));
      const rawParent = form.get("parentSubmissionId");
      parentSubmissionId = typeof rawParent === "string" && rawParent.trim() ? rawParent.trim() : null;
      const rawSource = String(form.get("sourceEngine") || "direct_upload");
      sourceEngine =
        rawSource === "luna_companion" || rawSource === "demo_sample"
          ? rawSource
          : "direct_upload";

      const file = form.get("file");
      if (!(file instanceof File)) {
        throw new ApiError(422, "VIDEO_FILE_REQUIRED", "File video MP4/WebM wajib diunggah.");
      }
      if (file.size > MAX_VIDEO_BYTES) {
        throw new ApiError(
          413,
          "VIDEO_TOO_LARGE",
          `Ukuran video ${(file.size / (1024 * 1024)).toFixed(1)} MB melebihi batas maksimal 12 MB. Kompres video atau potong di Luna Studio lalu unggah ulang.`,
        );
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      const check = validateMediaMagicBytes(bytes, file.type);
      if (!check.valid) {
        throw new ApiError(
          422,
          "INVALID_MEDIA_MAGIC_BYTES",
          check.reason || "Header file video tidak valid (hanya MP4/WebM asli yang diizinkan).",
        );
      }

      storagePath = `uploads/${randomUUID()}.${check.detectedFormat}`;
      if (!caption) {
        caption = `Unggahan draf video ${creatorHandle} (${check.detectedFormat.toUpperCase()}).`;
      }
    } else {
      const parsed = jsonUploadSchema.parse(await request.json());
      campaignId = parsed.campaignId;
      creatorHandle = parsed.creatorHandle;
      caption = parsed.caption;
      transcript = parsed.transcript ?? parsed.caption;
      durationSec = parsed.durationSec;
      parentSubmissionId = parsed.parentSubmissionId ?? null;
      sourceEngine = parsed.sourceEngine;
      storagePath = `uploads/${randomUUID()}.mp4`;
    }

    if (!store.campaigns.has(campaignId)) {
      throw new ApiError(404, "CAMPAIGN_NOT_FOUND", `Kampanye '${campaignId}' tidak ditemukan.`);
    }

    const normalizedHandle = creatorHandle.startsWith("@") ? creatorHandle : `@${creatorHandle}`;
    const matchedCreator = Array.from(store.creators.values()).find(
      (c) => c.handle.toLowerCase() === normalizedHandle.toLowerCase(),
    );
    const creatorId = matchedCreator?.id ?? Array.from(store.creators.values())[0]!.id;

    let version = 1;
    if (parentSubmissionId) {
      const parent = store.submissions.get(parentSubmissionId);
      if (parent) {
        version = parent.version + 1;
      }
    } else {
      const existingVersions = Array.from(store.submissions.values())
        .filter((s) => s.campaignId === campaignId && s.creatorHandle.toLowerCase() === normalizedHandle.toLowerCase())
        .map((s) => s.version);
      if (existingVersions.length > 0) {
        version = Math.max(...existingVersions) + 1;
      }
    }

    const subId = randomUUID();
    const now = new Date().toISOString();
    const submission: SubmissionRecord = {
      id: subId,
      campaignId,
      creatorId,
      creatorHandle: normalizedHandle,
      parentSubmissionId,
      version,
      sourceEngine,
      caption,
      durationSec,
      storagePath,
      frames: [
        {
          startSec: 0,
          endSec: Math.min(4, durationSec),
          scene: "Opening",
          visual: `Draf v${version} dari ${normalizedHandle}`,
          spoken: transcript.slice(0, 120),
          severity: "safe",
        },
        {
          startSec: Math.min(5, durationSec),
          endSec: durationSec,
          scene: "Isi & CTA",
          visual: caption.slice(0, 90),
          spoken: transcript,
          severity: "safe",
        },
      ],
      status: "PENDING_AUDIT",
      complianceScore: null,
      violations: [],
      inspectionArtifact: {
        transcript,
        onScreenTexts: [caption],
        visualObservations: [`Video draf v${version} (${sourceEngine}) siap diaudit`],
        analysisEngine: "sandbox-deterministic",
        modelId: "pending-audit",
        inspectedAt: now,
        durationMs: 0,
        segments: [
          {
            timestampSec: Math.min(8, Math.max(1, Math.floor(durationSec / 2))),
            timestampLabel: `00:${String(Math.min(8, Math.max(1, Math.floor(durationSec / 2)))).padStart(2, "0")}`,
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
      createdAt: now,
    };

    store.submissions.set(subId, submission);
    return NextResponse.json({ submission }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
