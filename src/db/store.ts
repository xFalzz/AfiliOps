import { createHash, randomUUID } from "node:crypto";
import type {
  AgentRunRecord,
  ApprovalRequestRecord,
  AuditLogRecord,
  AutonomyPolicy,
  BrandExceptionRecord,
  CampaignRecord,
  CreatorRecord,
  PayoutBatchRecord,
  SubmissionRecord,
} from "./types";

export const DEFAULT_CAMPAIGN_ID = "11111111-1111-4111-8111-111111111111";

export const DEFAULT_AUTONOMY_POLICY: AutonomyPolicy = {
  minAutoApproveScore: 90,
  maxAutoQueuePayoutIdr: 500_000,
  maxReturnRatePct: 20,
  requireApprovedPhaseAForPayout: true,
};

export interface RollbackEntry {
  readonly auditLogId: string;
  readonly undo: () => void;
}

export class SandboxStore {
  campaigns = new Map<string, CampaignRecord>();
  creators = new Map<string, CreatorRecord>();
  submissions = new Map<string, SubmissionRecord>();
  agentRuns = new Map<string, AgentRunRecord>();
  approvals = new Map<string, ApprovalRequestRecord>();
  brandExceptions = new Map<string, BrandExceptionRecord>();
  payoutBatches = new Map<string, PayoutBatchRecord>();
  auditLogs: AuditLogRecord[] = [];
  private rollbacks = new Map<string, () => void>();

  constructor() {
    this.seed();
  }

  registerRollback(auditLogId: string, fn: () => void): void {
    this.rollbacks.set(auditLogId, fn);
  }

  executeRollback(auditLogId: string): boolean {
    const fn = this.rollbacks.get(auditLogId);
    if (!fn) return false;
    fn();
    this.rollbacks.delete(auditLogId);
    return true;
  }

  appendAudit(
    entry: Omit<AuditLogRecord, "id" | "createdAt" | "rolledBack">,
    undoFn?: () => void,
  ): AuditLogRecord {
    const rec: AuditLogRecord = {
      ...entry,
      id: randomUUID(),
      rolledBack: false,
      createdAt: new Date().toISOString(),
    };
    this.auditLogs.unshift(rec);
    if (entry.reversible && undoFn) {
      this.registerRollback(rec.id, undoFn);
    }
    return rec;
  }

  seed(): void {
    this.campaigns.clear();
    this.creators.clear();
    this.submissions.clear();
    this.agentRuns.clear();
    this.approvals.clear();
    this.brandExceptions.clear();
    this.payoutBatches.clear();
    this.auditLogs = [];
    this.rollbacks.clear();

    const now = new Date().toISOString();

    const campaign: CampaignRecord = {
      id: DEFAULT_CAMPAIGN_ID,
      slug: "glowserum-q1-2026",
      name: "GlowSerum Niacinamide 5% Q1",
      niche: "skincare",
      rulebookPreset: "skincare_anti_overclaim",
      autonomyPolicy: { ...DEFAULT_AUTONOMY_POLICY },
      createdAt: now,
    };
    this.campaigns.set(campaign.id, campaign);

    const creatorList: CreatorRecord[] = [
      {
        id: "22222222-2222-4222-8222-222222222201",
        handle: "@nadia.glow",
        displayName: "Nadia Glow",
        initials: "NG",
        tier: "Micro Tier B",
        platform: "tiktok_shop",
        socialAccounts: [],
        defaultBaseFeeIdr: 200_000n,
        defaultCommissionBps: 1000,
      },
      {
        id: "22222222-2222-4222-8222-222222222202",
        handle: "@bima.skin",
        displayName: "Bima Skin",
        initials: "BS",
        tier: "Micro Tier B",
        platform: "tiktok_shop",
        socialAccounts: [],
        defaultBaseFeeIdr: 150_000n,
        defaultCommissionBps: 1000,
      },
      {
        id: "22222222-2222-4222-8222-222222222203",
        handle: "@salsa.fit",
        displayName: "Salsa Fit",
        initials: "SF",
        tier: "Micro Tier A",
        platform: "tiktok_shop",
        socialAccounts: [],
        defaultBaseFeeIdr: 150_000n,
        defaultCommissionBps: 1000,
      },
      {
        id: "22222222-2222-4222-8222-222222222204",
        handle: "@raka.daily",
        displayName: "Raka Daily",
        initials: "RD",
        tier: "Micro Tier S",
        platform: "shopee_video",
        socialAccounts: [],
        defaultBaseFeeIdr: 300_000n,
        defaultCommissionBps: 1000,
      },
      {
        id: "22222222-2222-4222-8222-222222222205",
        handle: "@dina.shop",
        displayName: "Dina Shop",
        initials: "DS",
        tier: "Micro Tier B",
        platform: "tiktok_shop",
        socialAccounts: [],
        defaultBaseFeeIdr: 200_000n,
        defaultCommissionBps: 1000,
      },
    ];
    for (const c of creatorList) {
      this.creators.set(c.id, c);
    }

    // 3 Realistic Demo Submissions (aligned with design prototype & Luna Companion Mode)
    const subNadia: SubmissionRecord = {
      id: "33333333-3333-4333-8333-333333333301",
      campaignId: campaign.id,
      creatorId: creatorList[0].id,
      creatorHandle: "@nadia.glow",
      parentSubmissionId: null,
      version: 1,
      sourceEngine: "demo_sample",
      sampleKey: "overclaim",
      caption:
        "Review jujur serum terbaru! Dijamin bikin kulit putih permanen dalam 3 hari pemakaian. Langsung klik keranjang kuning!",
      durationSec: 15,
      storagePath: "sandbox/nadia-overclaim-v1.mp4",
      frames: [
        {
          startSec: 0,
          endSec: 3,
          scene: "Opening Hook",
          visual: "Kreator memegang botol GlowSerum dekat kamera pada 00:02",
          spoken: "Halo semuanya, aku sudah coba GlowSerum Niacinamide 5 persen tiga hari terakhir.",
          severity: "safe",
        },
        {
          startSec: 4,
          endSec: 7,
          scene: "Tekstur Produk",
          visual: "Close-up tetesan serum di punggung tangan",
          spoken: "Teksturnya ringan, cepat meresap, dan nyaman dipakai di kulit berminyak.",
          severity: "safe",
        },
        {
          startSec: 8,
          endSec: 11,
          scene: "Klaim Berisiko",
          visual: "Teks layar besar: PUTIH PERMANEN 3 HARI!",
          spoken: "Serum ini dijamin bikin kulit putih permanen dalam 3 hari pemakaian!",
          severity: "crit",
        },
        {
          startSec: 12,
          endSec: 15,
          scene: "Closing CTA",
          visual: "Menunjuk ke keranjang kuning tanpa teks kode GLOW15",
          spoken: "Langsung klik keranjang kuning sekarang sebelum stoknya habis ya!",
          severity: "hitl",
        },
      ],
      status: "WAITING_HUMAN_APPROVAL",
      complianceScore: 40,
      violations: [
        {
          id: "vio-1-bpom_overclaim",
          timestampSec: 8,
          timestampLabel: "00:08",
          suggestedCutRange: "00:07 - 00:10",
          severity: "CRITICAL",
          category: "overclaim",
          ruleCode: "BPOM_OVERCLAIM_PERMANENT",
          violationQuote: "Serum ini dijamin bikin kulit putih permanen dalam 3 hari pemakaian!",
          reason: "Klaim pemutihan permanen dengan janji hasil instan melanggar panduan iklan kosmetik BPOM.",
          detectionSource: "deterministic_rulebook",
          channel: "audio",
          safeSubtitleReplacement:
            "Membantu mencerahkan tampilan kulit secara bertahap dengan pemakaian rutin.",
          lunaToolHint: "Full Video Studio / Manual Video Trimmer",
        },
        {
          id: "vio-2-missing_promo",
          timestampSec: 14,
          timestampLabel: "00:14",
          suggestedCutRange: "00:12 - 00:15",
          severity: "WARNING",
          category: "disclosure_missing",
          ruleCode: "MANDATORY_PROMO_AND_AD",
          violationQuote: "Kode promo GLOW15 dan tanda #ad tidak ditemukan di audio maupun caption.",
          reason: "Poin brief wajib (kode GLOW15 & #ad) belum tercantum.",
          detectionSource: "mandatory_checklist",
          channel: "caption",
          safeSubtitleReplacement: "Gunakan kode GLOW15 di keranjang kuning. #ad",
          lunaToolHint: "Subtitle Editor",
        },
      ],
      inspectionArtifact: {
        transcript:
          "Halo semuanya, aku sudah coba GlowSerum Niacinamide 5 persen tiga hari terakhir. Teksturnya ringan, cepat meresap, dan nyaman dipakai di kulit berminyak. Serum ini dijamin bikin kulit putih permanen dalam 3 hari pemakaian! Langsung klik keranjang kuning sekarang sebelum stoknya habis ya!",
        onScreenTexts: ["PUTIH PERMANEN 3 HARI!"],
        visualObservations: ["Botol GlowSerum tampil pada 00:02", "Tanpa teks kode voucher GLOW15"],
        analysisEngine: "sandbox-deterministic",
        modelId: "gemini-4-hydrogen (sandbox)",
        inspectedAt: now,
        durationMs: 1420,
        segments: [
          { timestampSec: 2, timestampLabel: "00:02", channel: "visual", text: "Botol GlowSerum Niacinamide 5% terlihat jelas." },
          { timestampSec: 8, timestampLabel: "00:08", channel: "audio", text: "Serum ini dijamin bikin kulit putih permanen dalam 3 hari pemakaian!" },
          { timestampSec: 14, timestampLabel: "00:14", channel: "caption", text: "Review jujur serum terbaru! Langsung klik keranjang kuning!" },
        ],
      },
      createdAt: now,
    };

    const subBima: SubmissionRecord = {
      id: "33333333-3333-4333-8333-333333333302",
      campaignId: campaign.id,
      creatorId: creatorList[1].id,
      creatorHandle: "@bima.skin",
      parentSubmissionId: null,
      version: 1,
      sourceEngine: "luna_companion",
      sampleKey: "borderline",
      caption: "GlowSerum Niacinamide 5% bikin muka auto kinclong kayak pakai filter! Kode GLOW15 #ad",
      durationSec: 12,
      storagePath: "sandbox/bima-borderline-v1.mp4",
      frames: [
        {
          startSec: 0,
          endSec: 4,
          scene: "Opening Produk",
          visual: "Botol GlowSerum tampil jelas sejak 00:01",
          spoken: "Review GlowSerum Niacinamide 5 persen buat kamu yang sering begadang.",
          severity: "safe",
        },
        {
          startSec: 5,
          endSec: 8,
          scene: "Bahasa Gaul Borderline",
          visual: "Teks layar: AUTO KINCLONG KAYAK FILTER",
          spoken: "Habis pakai ini muka langsung auto kinclong kayak pakai filter kamera!",
          severity: "hitl",
        },
        {
          startSec: 9,
          endSec: 12,
          scene: "Closing & Promo",
          visual: "Teks layar: Kode GLOW15 · #ad",
          spoken: "Pakai kode GLOW15 di keranjang kuning ya.",
          severity: "safe",
        },
      ],
      status: "WAITING_HUMAN_APPROVAL",
      complianceScore: 78,
      violations: [
        {
          id: "vio-1-semantic_hyperbole",
          timestampSec: 6,
          timestampLabel: "00:06",
          suggestedCutRange: "00:05 - 00:08",
          severity: "WARNING",
          category: "unverified_effect",
          ruleCode: "SEMANTIC_HYPERBOLE_FILTER",
          violationQuote: "Habis pakai ini muka langsung auto kinclong kayak pakai filter kamera!",
          reason: "Terdeteksi hiperbola efek visual instan (parafrase bahasa gaul); perlu tinjauan konteks Brand Manager.",
          detectionSource: "semantic_ai",
          channel: "audio",
          safeSubtitleReplacement: "Tampilan kulit terlihat lebih segar dan lembap (efek skincare harian).",
          lunaToolHint: "Subtitle Editor",
        },
      ],
      inspectionArtifact: {
        transcript:
          "Review GlowSerum Niacinamide 5 persen buat kamu yang sering begadang. Habis pakai ini muka langsung auto kinclong kayak pakai filter kamera! Pakai kode GLOW15 di keranjang kuning ya.",
        onScreenTexts: ["AUTO KINCLONG KAYAK FILTER", "Kode GLOW15 · #ad"],
        visualObservations: ["Botol GlowSerum terlihat pada 00:01", "Kode GLOW15 tampil di akhir video"],
        analysisEngine: "sandbox-deterministic",
        modelId: "gemini-4-hydrogen (sandbox)",
        inspectedAt: now,
        durationMs: 1180,
        segments: [
          { timestampSec: 1, timestampLabel: "00:01", channel: "visual", text: "Botol GlowSerum Niacinamide 5% muncul di awal." },
          { timestampSec: 6, timestampLabel: "00:06", channel: "audio", text: "Habis pakai ini muka langsung auto kinclong kayak pakai filter kamera!" },
          { timestampSec: 10, timestampLabel: "00:10", channel: "on_screen_text", text: "Kode GLOW15 · #ad" },
        ],
      },
      createdAt: now,
    };

    const subSalsa: SubmissionRecord = {
      id: "33333333-3333-4333-8333-333333333303",
      campaignId: campaign.id,
      creatorId: creatorList[2].id,
      creatorHandle: "@salsa.fit",
      parentSubmissionId: null,
      version: 1,
      sourceEngine: "direct_upload",
      sampleKey: "clean",
      caption: "Rutinitas pagi pakai GlowSerum Niacinamide 5%. Pakai kode GLOW15 di keranjang kuning. #ad",
      durationSec: 12,
      storagePath: "sandbox/salsa-clean-v1.mp4",
      frames: [
        {
          startSec: 0,
          endSec: 4,
          scene: "Hook & Produk",
          visual: "Botol GlowSerum tampil jelas di 00:01",
          spoken: "Rutinitas pagi aku sekarang pakai GlowSerum dengan Niacinamide 5 persen.",
          severity: "safe",
        },
        {
          startSec: 5,
          endSec: 8,
          scene: "Manfaat Aman",
          visual: "Teks: Membantu mencerahkan tampilan kulit secara bertahap",
          spoken: "Dipakai rutin dua minggu bikin tampilan kulit terasa lebih lembap dan cerah merata.",
          severity: "safe",
        },
        {
          startSec: 9,
          endSec: 12,
          scene: "Promo & Disclosure",
          visual: "Teks layar: Kode GLOW15 · #ad",
          spoken: "Cek keranjang kuning dan pakai kode GLOW15 untuk diskon khusus hari ini.",
          severity: "safe",
        },
      ],
      status: "APPROVED_TO_PUBLISH",
      complianceScore: 98,
      violations: [],
      inspectionArtifact: {
        transcript:
          "Rutinitas pagi aku sekarang pakai GlowSerum dengan Niacinamide 5 persen. Dipakai rutin dua minggu bikin tampilan kulit terasa lebih lembap dan cerah merata. Cek keranjang kuning dan pakai kode GLOW15 untuk diskon khusus hari ini.",
        onScreenTexts: ["Membantu mencerahkan tampilan kulit", "Kode GLOW15 · #ad"],
        visualObservations: ["Botol GlowSerum tampil di 00:01", "Kode GLOW15 dan #ad lengkap"],
        analysisEngine: "sandbox-deterministic",
        modelId: "gemini-4-hydrogen (sandbox)",
        inspectedAt: now,
        durationMs: 990,
        segments: [
          { timestampSec: 1, timestampLabel: "00:01", channel: "visual", text: "Botol GlowSerum Niacinamide 5% tampil jelas." },
          { timestampSec: 6, timestampLabel: "00:06", channel: "audio", text: "Membantu mencerahkan tampilan kulit secara bertahap." },
          { timestampSec: 10, timestampLabel: "00:10", channel: "on_screen_text", text: "Kode GLOW15 · #ad" },
        ],
      },
      createdAt: now,
    };

    const subRaka: SubmissionRecord = {
      id: "33333333-3333-4333-8333-333333333304",
      campaignId: campaign.id,
      creatorId: creatorList[3].id,
      creatorHandle: "@raka.daily",
      parentSubmissionId: null,
      version: 1,
      sourceEngine: "direct_upload",
      caption: "GlowSerum Niacinamide 5% ringan dipakai pagi. Kode GLOW15 #ad",
      durationSec: 14,
      storagePath: "sandbox/raka-clean-v1.mp4",
      frames: subSalsa.frames,
      status: "APPROVED_TO_PUBLISH",
      complianceScore: 95,
      violations: [],
      inspectionArtifact: subSalsa.inspectionArtifact,
      createdAt: now,
    };

    const subDina: SubmissionRecord = {
      id: "33333333-3333-4333-8333-333333333305",
      campaignId: campaign.id,
      creatorId: creatorList[4].id,
      creatorHandle: "@dina.shop",
      parentSubmissionId: null,
      version: 1,
      sourceEngine: "direct_upload",
      caption: "GlowSerum Niacinamide 5% favorit harian. Pakai kode GLOW15 #ad",
      durationSec: 14,
      storagePath: "sandbox/dina-clean-v1.mp4",
      frames: subSalsa.frames,
      status: "APPROVED_TO_PUBLISH",
      complianceScore: 94,
      violations: [],
      inspectionArtifact: subSalsa.inspectionArtifact,
      createdAt: now,
    };

    for (const s of [subNadia, subBima, subSalsa, subRaka, subDina]) {
      this.submissions.set(s.id, s);
    }

    // Seed Brand Exception Memory
    const initialException: BrandExceptionRecord = {
      id: "44444444-4444-4444-8444-444444444401",
      campaignId: campaign.id,
      ruleCode: "SEMANTIC_HYPERBOLE_FILTER",
      exceptionPattern: "kulit terasa kenyal seketika",
      rationale: "Diizinkan khusus untuk hydrating toner/serum jika disertai keterangan efek kelembapan permukaan.",
      approvedBy: "Brand Manager (Data Simulasi)",
      isActive: true,
      createdAt: now,
    };
    this.brandExceptions.set(initialException.id, initialException);

    // Seed 4 Reconciled Payout Batches (201 total orders: 177 valid + 24 returned/cancelled)
    const mkIdemp = (cid: string) =>
      createHash("sha256").update(`${campaign.id}:${cid}:2026-12`).digest("hex");

    const batches: PayoutBatchRecord[] = [
      {
        id: "55555555-5555-4555-8555-555555555501",
        campaignId: campaign.id,
        creatorId: creatorList[2].id,
        creatorHandle: "@salsa.fit",
        creatorInitials: "SF",
        creatorTier: "Micro Tier A",
        period: "2026-12",
        idempotencyKey: mkIdemp(creatorList[2].id),
        baseFeeIdr: 150_000n,
        grossSalesIdr: 3_750_000n,
        validCommissionIdr: 330_000n,
        bonusIdr: 0n,
        returnDeductionIdr: 45_000n,
        carryForwardDebtIdr: 0n,
        netPayoutIdr: 480_000n,
        preventedLeakageIdr: 45_000n,
        commissionBpsApplied: 1000,
        orderStats: {
          totalRawRows: 50,
          validCompletedCount: 48,
          cancelledCount: 0,
          returnedCount: 2,
          duplicateCount: 0,
          returnRatePct: 4,
        },
        anomalies: [],
        phaseACleared: true,
        status: "AUTO_QUEUE_READY",
        createdAt: now,
      },
      {
        id: "55555555-5555-4555-8555-555555555502",
        campaignId: campaign.id,
        creatorId: creatorList[3].id,
        creatorHandle: "@raka.daily",
        creatorInitials: "RD",
        creatorTier: "Micro Tier S",
        period: "2026-12",
        idempotencyKey: mkIdemp(creatorList[3].id),
        baseFeeIdr: 300_000n,
        grossSalesIdr: 12_300_000n,
        validCommissionIdr: 1_120_000n,
        bonusIdr: 0n,
        returnDeductionIdr: 110_000n,
        carryForwardDebtIdr: 0n,
        netPayoutIdr: 1_420_000n,
        preventedLeakageIdr: 110_000n,
        commissionBpsApplied: 1000,
        orderStats: {
          totalRawRows: 96,
          validCompletedCount: 92,
          cancelledCount: 0,
          returnedCount: 4,
          duplicateCount: 0,
          returnRatePct: 4,
        },
        anomalies: [],
        phaseACleared: true,
        status: "WAITING_HUMAN_APPROVAL",
        createdAt: now,
      },
      {
        id: "55555555-5555-4555-8555-555555555503",
        campaignId: campaign.id,
        creatorId: creatorList[4].id,
        creatorHandle: "@dina.shop",
        creatorInitials: "DS",
        creatorTier: "Micro Tier B",
        period: "2026-12",
        idempotencyKey: mkIdemp(creatorList[4].id),
        baseFeeIdr: 200_000n,
        grossSalesIdr: 14_450_000n,
        validCommissionIdr: 650_000n,
        bonusIdr: 0n,
        returnDeductionIdr: 795_000n,
        carryForwardDebtIdr: 0n,
        netPayoutIdr: 850_000n,
        preventedLeakageIdr: 795_000n,
        commissionBpsApplied: 1000,
        orderStats: {
          totalRawRows: 40,
          validCompletedCount: 22,
          cancelledCount: 0,
          returnedCount: 18,
          duplicateCount: 0,
          returnRatePct: 45,
        },
        anomalies: [
          {
            code: "RETURN_SPIKE",
            severity: "CRITICAL",
            message: "Tingkat retur 45% (18/40 order) melampaui batas kebijakan 20%.",
          },
          {
            code: "POSTAL_BURST",
            severity: "CRITICAL",
            message: "11 pesanan muncul dari kode pos identik (16110) dalam 9 menit menjelang cut-off bonus.",
          },
        ],
        phaseACleared: true,
        status: "HELD_ANOMALY",
        createdAt: now,
      },
      {
        id: "55555555-5555-4555-8555-555555555504",
        campaignId: campaign.id,
        creatorId: creatorList[0].id,
        creatorHandle: "@nadia.glow",
        creatorInitials: "NG",
        creatorTier: "Micro Tier B",
        period: "2026-12",
        idempotencyKey: mkIdemp(creatorList[0].id),
        baseFeeIdr: 200_000n,
        grossSalesIdr: 4_500_000n,
        validCommissionIdr: 250_000n,
        bonusIdr: 0n,
        returnDeductionIdr: 200_000n,
        carryForwardDebtIdr: 0n,
        netPayoutIdr: 450_000n,
        preventedLeakageIdr: 200_000n,
        commissionBpsApplied: 1000,
        orderStats: {
          totalRawRows: 15,
          validCompletedCount: 15,
          cancelledCount: 0,
          returnedCount: 0,
          duplicateCount: 0,
          returnRatePct: 0,
        },
        anomalies: [
          {
            code: "UNAPPROVED_PHASE_A",
            severity: "CRITICAL",
            message: "Konten draf video Fase A masih berstatus revisi overclaim 00:08 sehingga dana ditahan.",
          },
        ],
        phaseACleared: false,
        status: "HELD_ANOMALY",
        createdAt: now,
      },
    ];
    for (const b of batches) {
      this.payoutBatches.set(b.id, b);
    }

    // Seed initial Agent Run & 3 HITL Approval Cards
    const initialRunId = "66666666-6666-4666-8666-666666666601";
    const initialRun: AgentRunRecord = {
      id: initialRunId,
      campaignId: campaign.id,
      submissionId: subNadia.id,
      creatorId: creatorList[0].id,
      phase: "PHASE_A_COMPLIANCE",
      status: "WAITING_HUMAN_APPROVAL",
      iteration: 1,
      geminiInteractionId: null,
      modelId: "gemini-4-hydrogen (sandbox)",
      triggerSource: "sandbox_seed",
      humanFeedback: null,
      toolCalls: [
        {
          id: randomUUID(),
          agentRunId: initialRunId,
          sequenceNo: 1,
          toolName: "inspect_creator_submission",
          tier: "TIER_1",
          executionStatus: "AUTO_EXECUTED",
          args: { submissionId: subNadia.id },
          argsSha256: createHash("sha256").update(subNadia.id).digest("hex"),
          summary: "Ekstrak transkrip audio 15 dtk, 2 teks layar, dan 3 segmen waktu.",
          latencyMs: 1420,
          createdAt: now,
        },
        {
          id: randomUUID(),
          agentRunId: initialRunId,
          sequenceNo: 2,
          toolName: "get_campaign_rulebook_and_exceptions",
          tier: "TIER_1",
          executionStatus: "AUTO_EXECUTED",
          args: { campaignId: campaign.id },
          argsSha256: createHash("sha256").update(campaign.id).digest("hex"),
          summary: "Memuat preset Skincare Anti-Overclaim dan 1 memori pengecualian brand.",
          latencyMs: 18,
          createdAt: now,
        },
        {
          id: randomUUID(),
          agentRunId: initialRunId,
          sequenceNo: 3,
          toolName: "evaluate_compliance_rules",
          tier: "TIER_1",
          executionStatus: "AUTO_EXECUTED",
          args: { submissionId: subNadia.id, campaignId: campaign.id },
          argsSha256: createHash("sha256").update(`${subNadia.id}:${campaign.id}`).digest("hex"),
          summary: "Skor 40/100: 1 pelanggaran KRITIS (00:08 overclaim) dan 1 poin brief wajib terlewat (00:14).",
          latencyMs: 31,
          createdAt: now,
        },
        {
          id: randomUUID(),
          agentRunId: initialRunId,
          sequenceNo: 4,
          toolName: "draft_timestamped_revision",
          tier: "TIER_2",
          executionStatus: "AUTO_DRAFTED",
          args: { submissionId: subNadia.id },
          argsSha256: createHash("sha256").update(`draft:${subNadia.id}`).digest("hex"),
          summary: "Menyusun draf pesan revisi per detik dan CutFixDirective untuk Luna Studio.",
          latencyMs: 320,
          createdAt: now,
        },
        {
          id: randomUUID(),
          agentRunId: initialRunId,
          sequenceNo: 5,
          toolName: "dispatch_revision_or_rejection",
          tier: "TIER_3",
          executionStatus: "INTERCEPTED_HITL",
          args: { submissionId: subNadia.id, action: "request_revision" },
          argsSha256: createHash("sha256").update(`gate:${subNadia.id}`).digest("hex"),
          summary: "DICEGAT POLICY GATE (Tier 3): Penolakan atau permintaan reshoot mewajibkan persetujuan Brand Manager.",
          latencyMs: 4,
          createdAt: now,
        },
      ],
      createdAt: now,
    };
    this.agentRuns.set(initialRun.id, initialRun);

    const approvalsList: ApprovalRequestRecord[] = [
      {
        id: "77777777-7777-4777-8777-777777777701",
        agentRunId: initialRunId,
        campaignId: campaign.id,
        submissionId: subNadia.id,
        creatorId: creatorList[0].id,
        creatorHandle: "@nadia.glow",
        payoutBatchId: null,
        type: "CONTENT",
        gateType: "TIER_3_HARD_GATE",
        toolName: "dispatch_revision_or_rejection",
        idempotencyKey: "IDEMP-REV-NADIA-V1",
        iteration: 1,
        status: "WAITING_HUMAN_APPROVAL",
        title: "Kirim permintaan revisi overclaim ke @nadia.glow",
        riskSummary: "Risiko Tinggi: Relasi Kreator & Permintaan Reshoot (Skor 40/100)",
        evidenceSummary:
          "Detik 00:08 menyebut 'dijamin bikin kulit putih permanen dalam 3 hari' (melanggar aturan BPOM) dan kode GLOW15 + #ad tidak disebut di 00:14.",
        beforeLabel: "Risiko penalti akun / takedown video",
        afterLabel: "Konten aman sesuai brief + kode GLOW15",
        draftMessage:
          "Halo Nadia, mohon revisi bagian detik 00:08 karena kalimat 'putih permanen 3 hari' melanggar panduan klaim kosmetik BPOM. Ganti dengan 'membantu mencerahkan tampilan kulit secara bertahap dengan pemakaian rutin' dan tambahkan kode GLOW15 serta #ad ya.",
        cutFixDirective: {
          directiveId: "fix_nadia_v1",
          sourceRunId: initialRunId,
          approvedByHuman: false,
          lunaStudioUrl: null,
          operations: [
            {
              op: "MUTE_AUDIO_RANGE",
              startSec: 7,
              endSec: 10,
              reason: "Hapus klaim overclaim 'putih permanen dalam 3 hari'",
            },
            {
              op: "ADD_OVERLAY_CAPTION",
              startSec: 7,
              endSec: 11,
              reason: "Ganti dengan klaim aman sesuai Rulebook Skincare",
              replacementText: "Membantu mencerahkan tampilan kulit secara bertahap dengan pemakaian rutin.",
            },
            {
              op: "UPDATE_CAPTION",
              startSec: 12,
              endSec: 15,
              reason: "Lengkapi poin brief wajib",
              replacementText: "Gunakan kode GLOW15 di keranjang kuning. #ad",
            },
          ],
        },
        proposedArgs: { submissionId: subNadia.id, action: "request_revision" },
        proposedArgsSha256: createHash("sha256").update(`args:${subNadia.id}`).digest("hex"),
        decidedBy: null,
        decidedAt: null,
        createdAt: now,
      },
      {
        id: "77777777-7777-4777-8777-777777777702",
        agentRunId: initialRunId,
        campaignId: campaign.id,
        submissionId: null,
        creatorId: creatorList[3].id,
        creatorHandle: "@raka.daily",
        payoutBatchId: batches[1].id,
        type: "PAYOUT",
        gateType: "POLICY_THRESHOLD_GATE",
        toolName: "release_payout_settlement",
        idempotencyKey: batches[1].idempotencyKey,
        iteration: 1,
        status: "WAITING_HUMAN_APPROVAL",
        title: "Rilis payout Rp 1.420.000 untuk @raka.daily",
        riskSummary: "Risiko Tinggi: Nominal Melebihi Ambang Otonomi (Rp 500.000)",
        evidenceSummary:
          "92 order valid, 4 retur (4%) sudah dikeluarkan otomatis. Tidak ada anomali kecurangan, namun nominal Rp 1.420.000 wajib persetujuan Brand Manager.",
        beforeLabel: "Klaim kotor: Rp 1.530.000",
        afterLabel: "Net bersih disetujui: Rp 1.420.000 (hemat Rp 110.000 retur)",
        draftMessage:
          "Slip komisi GlowSerum Q1 untuk @raka.daily: Base Fee Rp 300.000 + Komisi 92 order valid Rp 1.120.000. 4 order retur (Rp 110.000) dikeluarkan otomatis.",
        cutFixDirective: null,
        proposedArgs: { payoutBatchId: batches[1].id, netPayoutIdr: "1420000" },
        proposedArgsSha256: createHash("sha256").update(batches[1].id).digest("hex"),
        decidedBy: null,
        decidedAt: null,
        createdAt: now,
      },
      {
        id: "77777777-7777-4777-8777-777777777703",
        agentRunId: initialRunId,
        campaignId: campaign.id,
        submissionId: null,
        creatorId: creatorList[4].id,
        creatorHandle: "@dina.shop",
        payoutBatchId: batches[2].id,
        type: "PAYOUT",
        gateType: "ANOMALY_HOLD_GATE",
        toolName: "flag_creator_high_risk",
        idempotencyKey: batches[2].idempotencyKey,
        iteration: 1,
        status: "WAITING_HUMAN_APPROVAL",
        title: "Tahan escrow Rp 850.000 milik @dina.shop (Return Spike 45%)",
        riskSummary: "Risiko Kritis: Indikasi Return Spike 45% & Postal Burst",
        evidenceSummary:
          "18 dari 40 order (45%) diretur melampaui batas kebijakan 20%, ditambah 11 pesanan dari kode pos 16110 dalam 9 menit. Agen merekomendasikan penahanan dana di escrow.",
        beforeLabel: "Potensi salah bayar: Rp 1.645.000",
        afterLabel: "Dana diamankan di escrow: Rp 850.000 (+Rp 795.000 retur dibuang)",
        draftMessage:
          "Halo Dina, pencairan komisi periode ini ditahan sementara di escrow untuk verifikasi 18 pesanan retur dan pola transaksi beruntun. Mohon kirim klarifikasi bukti pengiriman.",
        cutFixDirective: null,
        proposedArgs: { payoutBatchId: batches[2].id, netPayoutIdr: "850000", riskTier: "high_risk" },
        proposedArgsSha256: createHash("sha256").update(batches[2].id).digest("hex"),
        decidedBy: null,
        decidedAt: null,
        createdAt: now,
      },
    ];
    for (const a of approvalsList) {
      this.approvals.set(a.id, a);
    }

    this.auditLogs = [
      {
        id: randomUUID(),
        campaignId: campaign.id,
        agentRunId: initialRunId,
        actorType: "POLICY_GATE",
        actorId: "hitl-policy-interceptor",
        eventType: "tool.intercepted_hitl",
        summary: "Mencegat pengiriman revisi @nadia.glow dan menahan 2 payout krusial (@raka.daily, @dina.shop) di Antrean HITL.",
        entityType: "approval_request",
        entityId: approvalsList[0].id,
        reversible: false,
        rolledBack: false,
        createdAt: now,
      },
      {
        id: randomUUID(),
        campaignId: campaign.id,
        agentRunId: initialRunId,
        actorType: "AGENT_TIER_1",
        actorId: "fase-a-compliance-agent",
        eventType: "submission.auto_approved",
        summary: "Meloloskan draf @salsa.fit otomatis (Skor 98/100, 0 pelanggaran kritis, poin wajib GLOW15 & #ad terpenuhi).",
        entityType: "submission",
        entityId: subSalsa.id,
        reversible: false,
        rolledBack: false,
        createdAt: now,
      },
    ];
  }
}

declare global {
  var __afiliopsStore: SandboxStore | undefined;
}

export function getStore(): SandboxStore {
  if (!globalThis.__afiliopsStore) {
    globalThis.__afiliopsStore = new SandboxStore();
  }
  return globalThis.__afiliopsStore;
}
