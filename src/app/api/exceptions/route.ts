import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_CAMPAIGN_ID, getStore } from "@/db/store";
import { ApiError, handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";

const createExceptionSchema = z.object({
  campaignId: z.string().min(1).default(DEFAULT_CAMPAIGN_ID),
  ruleCode: z.string().min(2).max(64).default("ANY"),
  exceptionPattern: z.string().min(6, "Pola pengecualian minimal 6 karakter agar aman dari bypass.").max(160),
  rationale: z.string().min(6).max(400),
  approvedBy: z.string().min(2).max(80).default("Brand Manager"),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const campaignId = url.searchParams.get("campaignId") || DEFAULT_CAMPAIGN_ID;
    const store = getStore();
    const exceptions = Array.from(store.brandExceptions.values()).filter(
      (e) => e.campaignId === campaignId && e.isActive,
    );
    return NextResponse.json({ exceptions }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "exceptions-write");
    const parsed = createExceptionSchema.parse(await request.json());
    const store = getStore();
    if (!store.campaigns.has(parsed.campaignId)) {
      throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Kampanye tidak ditemukan.");
    }

    const rec = {
      id: randomUUID(),
      campaignId: parsed.campaignId,
      ruleCode: parsed.ruleCode,
      exceptionPattern: parsed.exceptionPattern.trim(),
      rationale: parsed.rationale.trim(),
      approvedBy: parsed.approvedBy.trim(),
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    store.brandExceptions.set(rec.id, rec);

    store.appendAudit(
      {
        campaignId: rec.campaignId,
        agentRunId: null,
        actorType: "HUMAN_HITL",
        actorId: rec.approvedBy,
        eventType: "exception.added",
        summary: `Menambahkan Brand Exception Memory: "${rec.exceptionPattern}" (${rec.ruleCode}).`,
        entityType: "brand_exception",
        entityId: rec.id,
        reversible: true,
      },
      () => {
        store.brandExceptions.delete(rec.id);
      },
    );

    return NextResponse.json({ exception: rec }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    enforceRateLimit(request, "exceptions-write");
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) {
      throw new ApiError(422, "EXCEPTION_ID_REQUIRED", "Parameter query 'id' wajib diisi.");
    }
    const store = getStore();
    const existing = store.brandExceptions.get(id);
    if (!existing) {
      throw new ApiError(404, "EXCEPTION_NOT_FOUND", "Memori pengecualian tidak ditemukan.");
    }
    existing.isActive = false;

    store.appendAudit(
      {
        campaignId: existing.campaignId,
        agentRunId: null,
        actorType: "HUMAN_HITL",
        actorId: "Brand Manager",
        eventType: "exception.revoked",
        summary: `Mencabut Brand Exception Memory: "${existing.exceptionPattern}".`,
        entityType: "brand_exception",
        entityId: existing.id,
        reversible: true,
      },
      () => {
        existing.isActive = true;
      },
    );

    return NextResponse.json({ revoked: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
