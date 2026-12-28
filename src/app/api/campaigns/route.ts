import { NextResponse } from "next/server";
import { z } from "zod";
import { createCampaignForOwner, listCampaignsForOwner } from "@/db/repository";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { requireAuthenticatedRole } from "@/lib/supabase/server";
import { RULEBOOK_PRESETS } from "@/services/compliance/rulebooks";

const createCampaignSchema = z.object({
  name: z.string().trim().min(3, "Nama kampanye minimal 3 karakter.").max(140),
  niche: z.string().trim().min(2).max(60).default("skincare"),
  rulebookPreset: z
    .enum(["skincare_anti_overclaim", "fnb_health", "fashion_local"])
    .default("skincare_anti_overclaim"),
});

export async function GET() {
  try {
    const { actor } = await requireAuthenticatedRole([
      "owner",
      "admin",
      "kreator",
      "developer",
    ]);
    const campaigns = await listCampaignsForOwner(actor.id);
    return NextResponse.json(
      {
        campaigns,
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
    const { actor } = await requireAuthenticatedRole(["owner", "admin", "developer"]);
    const parsed = createCampaignSchema.parse(await request.json());
    const campaign = await createCampaignForOwner({
      ownerId: actor.id,
      name: parsed.name,
      niche: parsed.niche,
      rulebookPreset: parsed.rulebookPreset,
      actorLabel: `${actor.displayName} (${actor.email})`,
    });
    return NextResponse.json({ campaign }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
