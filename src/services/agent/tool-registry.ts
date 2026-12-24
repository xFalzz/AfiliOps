import { z } from 'zod';
import type { ToolName, ToolTier } from '@/db/schema';

export interface ToolDefinition<TSchema extends z.ZodTypeAny = z.ZodTypeAny> {
  readonly name: ToolName;
  readonly tier: ToolTier;
  readonly description: string;
  readonly inputSchema: TSchema;
}

export const TOOL_REGISTRY: Readonly<Record<ToolName, ToolDefinition>> = {
  inspect_creator_submission: {
    name: 'inspect_creator_submission',
    tier: 'TIER_1',
    description: 'Audit multimodal video, audio, teks layar, dan caption per detik.',
    inputSchema: z.object({ submissionId: z.string().uuid() }),
  },
  get_campaign_rulebook_and_exceptions: {
    name: 'get_campaign_rulebook_and_exceptions',
    tier: 'TIER_1',
    description: 'Membaca aturan kampanye dan Brand Exception Memory dari database.',
    inputSchema: z.object({ campaignId: z.string().uuid() }),
  },
  evaluate_compliance_rules: {
    name: 'evaluate_compliance_rules',
    tier: 'TIER_1',
    description: 'Skoring kepatuhan 0 hingga 100 dan klasifikasi tingkat pelanggaran.',
    inputSchema: z.object({ submissionId: z.string().uuid(), campaignId: z.string().uuid() }),
  },
  get_creator_performance_history: {
    name: 'get_creator_performance_history',
    tier: 'TIER_1',
    description: 'Membaca histori kepatuhan dan performa kreator.',
    inputSchema: z.object({ creatorId: z.string().uuid() }),
  },
  parse_and_clean_affiliate_csv: {
    name: 'parse_and_clean_affiliate_csv',
    tier: 'TIER_1',
    description: 'Filter COMPLETED vs CANCELLED/RETURNED dan hapus duplikat order_id.',
    inputSchema: z.object({ csvBytesLength: z.number().int().nonnegative() }),
  },
  detect_payout_anomalies: {
    name: 'detect_payout_anomalies',
    tier: 'TIER_1',
    description: 'Deteksi return spike, postal burst, dan konten belum lolos Fase A.',
    inputSchema: z.object({ campaignId: z.string().uuid(), creatorId: z.string().uuid() }),
  },
  calculate_deterministic_payouts: {
    name: 'calculate_deterministic_payouts',
    tier: 'TIER_1',
    description: 'Kalkulator finansial murni (Base + Komisi + Bonus - Retur) tanpa aritmetika LLM.',
    inputSchema: z.object({
      campaignId: z.string().uuid(),
      creatorId: z.string().uuid(),
      period: z.string().min(1).max(32),
    }),
  },
  draft_timestamped_revision: {
    name: 'draft_timestamped_revision',
    tier: 'TIER_2',
    description: 'Menyusun draf revisi per detik dan mendukung re-plan dari feedback manusia.',
    inputSchema: z.object({
      submissionId: z.string().uuid(),
      humanFeedback: z.string().max(1000).optional(),
    }),
  },
  dispatch_revision_or_rejection: {
    name: 'dispatch_revision_or_rejection',
    tier: 'TIER_3',
    description: 'Mengirim permintaan revisi atau penolakan konten ke kreator (Hard HITL Gate).',
    inputSchema: z.object({
      submissionId: z.string().uuid(),
      action: z.enum(['request_revision', 'reject']),
      revisionSummary: z.string().min(1).max(2000),
    }),
  },
  flag_creator_high_risk: {
    name: 'flag_creator_high_risk',
    tier: 'TIER_3',
    description: 'Menahan status kreator atau menandai pengawasan anomali (Hard HITL Gate).',
    inputSchema: z.object({
      creatorId: z.string().uuid(),
      reason: z.string().min(1).max(1000),
      riskTier: z.enum(['medium', 'high_risk']),
    }),
  },
  release_payout_settlement: {
    name: 'release_payout_settlement',
    tier: 'TIER_3',
    description: 'Merilis batch pembayaran, kunci idempotency, dan terbitkan slip (Hard HITL Gate).',
    inputSchema: z.object({
      payoutBatchId: z.string().uuid(),
      idempotencyKey: z.string().length(64),
      netPayoutIdr: z.string().regex(/^\d+$/),
    }),
  },
};
