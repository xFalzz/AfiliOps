import { createHash } from "node:crypto";
import { z } from "zod";
import type { ToolName, ToolTier } from "@/db/types";

export interface ToolDefinitionMeta {
  readonly name: ToolName;
  readonly tier: ToolTier;
  readonly description: string;
  readonly schema: z.ZodTypeAny;
  readonly jsonSchema: Record<string, unknown>;
}

export const inspectSubmissionArgsSchema = z.object({
  submissionId: z.string().min(1),
});

export const getCampaignRulebookArgsSchema = z.object({
  campaignId: z.string().min(1),
});

export const evaluateComplianceArgsSchema = z.object({
  submissionId: z.string().min(1),
  campaignId: z.string().min(1),
});

export const getCreatorHistoryArgsSchema = z.object({
  creatorId: z.string().min(1),
});

export const parseAffiliateCsvArgsSchema = z.object({
  campaignId: z.string().min(1),
  period: z.string().min(4).max(32),
  csvPreviewRowCount: z.number().int().nonnegative().optional(),
});

export const detectAnomaliesArgsSchema = z.object({
  campaignId: z.string().min(1),
  creatorHandle: z.string().min(2),
});

export const calculatePayoutsArgsSchema = z.object({
  campaignId: z.string().min(1),
  creatorId: z.string().min(1),
  period: z.string().min(4).max(32),
});

export const draftRevisionArgsSchema = z.object({
  submissionId: z.string().min(1),
  tone: z.enum(["sopan_ringkas", "edit_cepat_tanpa_reshoot", "tegas_bpo_compliance"]).optional(),
  humanConstraint: z.string().max(500).optional(),
});

export const dispatchRevisionArgsSchema = z.object({
  submissionId: z.string().min(1),
  action: z.enum(["request_revision", "reject_submission"]),
  draftMessage: z.string().min(10).max(2000),
});

export const flagCreatorHighRiskArgsSchema = z.object({
  creatorId: z.string().min(1),
  payoutBatchId: z.string().optional(),
  reason: z.string().min(5).max(1000),
});

export const releasePayoutArgsSchema = z.object({
  payoutBatchId: z.string().min(1),
  idempotencyKey: z.string().min(8),
  netPayoutIdr: z.string().regex(/^\d+$/),
});

export const TOOL_REGISTRY: Readonly<Record<ToolName, ToolDefinitionMeta>> = {
  inspect_creator_submission: {
    name: "inspect_creator_submission",
    tier: "TIER_1",
    description:
      "Inspeksi multimodal draf video pendek kreator: ekstrak transkrip audio, teks layar, observasi visual, dan segmen per detik.",
    schema: inspectSubmissionArgsSchema,
    jsonSchema: {
      type: "object",
      properties: {
        submissionId: { type: "string", description: "UUID submission draf video kreator." },
      },
      required: ["submissionId"],
    },
  },
  get_campaign_rulebook_and_exceptions: {
    name: "get_campaign_rulebook_and_exceptions",
    tier: "TIER_1",
    description:
      "Mengambil preset Brand Rulebook kampanye, ambang kebijakan otonomi, dan daftar Brand Exception Memory aktif.",
    schema: getCampaignRulebookArgsSchema,
    jsonSchema: {
      type: "object",
      properties: {
        campaignId: { type: "string", description: "UUID kampanye." },
      },
      required: ["campaignId"],
    },
  },
  evaluate_compliance_rules: {
    name: "evaluate_compliance_rules",
    tier: "TIER_1",
    description:
      "Menjalankan evaluator kepatuhan hibrida (aturan BPOM/rulebook, semantik bahasa gaul, cek brief wajib, dan pengecualian brand) untuk menghitung skor 0-100.",
    schema: evaluateComplianceArgsSchema,
    jsonSchema: {
      type: "object",
      properties: {
        submissionId: { type: "string", description: "UUID submission." },
        campaignId: { type: "string", description: "UUID kampanye." },
      },
      required: ["submissionId", "campaignId"],
    },
  },
  get_creator_performance_history: {
    name: "get_creator_performance_history",
    tier: "TIER_1",
    description:
      "Membaca riwayat kepatuhan konten, tingkat retur historis, dan profil tier kreator.",
    schema: getCreatorHistoryArgsSchema,
    jsonSchema: {
      type: "object",
      properties: {
        creatorId: { type: "string", description: "UUID kreator." },
      },
      required: ["creatorId"],
    },
  },
  parse_and_clean_affiliate_csv: {
    name: "parse_and_clean_affiliate_csv",
    tier: "TIER_1",
    description:
      "Memisahkan order COMPLETED vs CANCELLED/RETURNED dan menghapus order_id duplikat secara deterministik tanpa PII pembeli.",
    schema: parseAffiliateCsvArgsSchema,
    jsonSchema: {
      type: "object",
      properties: {
        campaignId: { type: "string" },
        period: { type: "string" },
        csvPreviewRowCount: { type: "integer" },
      },
      required: ["campaignId", "period"],
    },
  },
  detect_payout_anomalies: {
    name: "detect_payout_anomalies",
    tier: "TIER_1",
    description:
      "Mendeteksi indikator return spike, postal burst, dan konten Fase A yang belum disetujui.",
    schema: detectAnomaliesArgsSchema,
    jsonSchema: {
      type: "object",
      properties: {
        campaignId: { type: "string" },
        creatorHandle: { type: "string" },
      },
      required: ["campaignId", "creatorHandle"],
    },
  },
  calculate_deterministic_payouts: {
    name: "calculate_deterministic_payouts",
    tier: "TIER_1",
    description:
      "Kalkulator finansial BigInt murni (Base Fee + Komisi Valid + Bonus - Retur) dengan idempotency_key SHA-256 (Zero LLM Math).",
    schema: calculatePayoutsArgsSchema,
    jsonSchema: {
      type: "object",
      properties: {
        campaignId: { type: "string" },
        creatorId: { type: "string" },
        period: { type: "string" },
      },
      required: ["campaignId", "creatorId", "period"],
    },
  },
  draft_timestamped_revision: {
    name: "draft_timestamped_revision",
    tier: "TIER_2",
    description:
      "Menyusun draf pesan revisi per detik yang sopan bagi kreator serta panduan operasi CutFixDirective untuk Luna Studio.",
    schema: draftRevisionArgsSchema,
    jsonSchema: {
      type: "object",
      properties: {
        submissionId: { type: "string" },
        tone: {
          type: "string",
          enum: ["sopan_ringkas", "edit_cepat_tanpa_reshoot", "tegas_bpo_compliance"],
        },
        humanConstraint: { type: "string" },
      },
      required: ["submissionId"],
    },
  },
  dispatch_revision_or_rejection: {
    name: "dispatch_revision_or_rejection",
    tier: "TIER_3",
    description:
      "[TIER 3 HARD HITL GATE] Mengajukan pengiriman permintaan revisi atau penolakan konten ke kreator. Wajib dicegat Policy Gate untuk persetujuan Brand Manager.",
    schema: dispatchRevisionArgsSchema,
    jsonSchema: {
      type: "object",
      properties: {
        submissionId: { type: "string" },
        action: { type: "string", enum: ["request_revision", "reject_submission"] },
        draftMessage: { type: "string" },
      },
      required: ["submissionId", "action", "draftMessage"],
    },
  },
  flag_creator_high_risk: {
    name: "flag_creator_high_risk",
    tier: "TIER_3",
    description:
      "[TIER 3 HARD HITL GATE] Menahan dana escrow atau menandai kreator berisiko tinggi akibat anomali transaksi. Wajib persetujuan manusia.",
    schema: flagCreatorHighRiskArgsSchema,
    jsonSchema: {
      type: "object",
      properties: {
        creatorId: { type: "string" },
        payoutBatchId: { type: "string" },
        reason: { type: "string" },
      },
      required: ["creatorId", "reason"],
    },
  },
  release_payout_settlement: {
    name: "release_payout_settlement",
    tier: "TIER_3",
    description:
      "[TIER 3 HARD HITL GATE] Merilis pencairan komisi bersih di atas ambang otonomi dan menerbitkan slip rekap transfer. Wajib persetujuan manusia.",
    schema: releasePayoutArgsSchema,
    jsonSchema: {
      type: "object",
      properties: {
        payoutBatchId: { type: "string" },
        idempotencyKey: { type: "string" },
        netPayoutIdr: { type: "string" },
      },
      required: ["payoutBatchId", "idempotencyKey", "netPayoutIdr"],
    },
  },
};

export function getToolMeta(name: string): ToolDefinitionMeta | null {
  if (name in TOOL_REGISTRY) {
    return TOOL_REGISTRY[name as ToolName];
  }
  return null;
}

export function isTier3Tool(name: ToolName): boolean {
  return TOOL_REGISTRY[name].tier === "TIER_3";
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

export function hashToolArgs(args: Record<string, unknown>): string {
  return createHash("sha256").update(canonicalJson(args)).digest("hex");
}

export function getGeminiPhaseAToolDeclarations(): Array<{
  type: "function";
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}> {
  const phaseATools: ToolName[] = [
    "inspect_creator_submission",
    "get_campaign_rulebook_and_exceptions",
    "evaluate_compliance_rules",
    "get_creator_performance_history",
    "draft_timestamped_revision",
    "dispatch_revision_or_rejection",
  ];
  return phaseATools.map((name) => {
    const def = TOOL_REGISTRY[name];
    return {
      type: "function" as const,
      name: def.name,
      description: def.description,
      parameters: def.jsonSchema,
    };
  });
}
