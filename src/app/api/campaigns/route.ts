import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_AUTONOMY_POLICY, getStore } from "@/db/store";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { RULEBOOK_PRESETS } from "@/services/compliance/rulebooks";

const createCampaignSchema = z.object({
  name: z.string().min(3).max(120),
  niche: z.string().min(2).max(60).default("skincare"),
  rulebookPreset: z
    .enum(["skincare_anti_overclaim", "fnb_health", "fashion_local"])
    .default("skincare_anti_overclaim"),
});

export async function GET() {
  try {
    const store = getStore();
    return NextResponse.json(
      {
        campaigns: Array.from(store.campaigns.values()),
        rulebooks: Object.values(RULEBOOK_PRESETS).map((r) => ({
          presetId: r.presetId,
          name: r.name,
          briefSummary: r.briefSummary,
          rulesCount: r.rules.length,
          mandatoryChecksCount: r.mandatoryChecks.length,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "campaigns-write");
    const parsed = createCampaignSchema.parse(await request.json());
    const store = getStore();
    const id = randomUUID();
    const slug = `${parsed.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${id.slice(0, 6)}`;
    const record = {
      id,
      slug,
      name: parsed.name,
      niche: parsed.niche,
      rulebookPreset: parsed.rulebookPreset,
      autonomyPolicy: { ...DEFAULT_AUTONOMY_POLICY },
      createdAt: new Date().toISOString(),
    };
    store.campaigns.set(id, record);
    return NextResponse.json({ campaign: record }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
