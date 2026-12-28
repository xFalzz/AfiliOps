import type {
  ApprovalRequestRecord,
  AuditLogRecord,
  CutFixOperation,
  PayoutAnomaly,
  PayoutStatus,
  SubmissionStatus,
  ToolCallTraceEntry,
  ToolName,
} from "@/db/types";

/**
 * Plain-Indonesian labels for non-technical Brand Managers.
 * Ensures zero internal enum codes, DB jargon, or engineering acronyms appear in the UI.
 */

export function labelPlatform(platform: string): string {
  switch (platform) {
    case "tiktok_shop":
      return "TikTok Shop";
    case "shopee_video":
      return "Shopee Video";
    case "instagram_reels":
      return "Instagram Reels";
    case "youtube_shorts":
      return "YouTube Shorts";
    case "facebook":
      return "Facebook";
    case "x_twitter":
      return "X (Twitter)";
    default:
      return platform;
  }
}

export function labelRuleCode(code: string): string {
  switch (code) {
    case "BPOM_OVERCLAIM_PERMANENT":
      return "Klaim Hasil Instan / Permanen";
    case "BPOM_MEDICAL_CLAIM":
      return "Klaim Medis / Penyakit";
    case "SEMANTIC_HYPERBOLE_FILTER":
      return "Hiperbola & Bahasa Gaul";
    case "MANDATORY_PROMO_AND_AD":
      return "Kode Promo Wajib";
    case "MANDATORY_DISCLOSURE_AD":
      return "Keterangan Iklan (#ad)";
    case "FNB_DISEASE_CURE_CLAIM":
      return "Klaim Penyembuhan Penyakit";
    case "FNB_EXTREME_SLIMMING":
      return "Klaim Pelangsingan Ekstrem";
    case "FASHION_MISLEADING_MATERIAL":
      return "Klaim Bahan Menyesatkan";
    case "ANY":
      return "Semua Aturan Produk";
    default:
      return "Aturan Kepatuhan";
  }
}

export function labelDetectionSource(source: string): string {
  switch (source) {
    case "deterministic_rulebook":
      return "Pemeriksaan Aturan";
    case "semantic_ai":
      return "Analisis Konteks Kalimat";
    case "mandatory_checklist":
      return "Kelengkapan Brief";
    default:
      return "Pemeriksaan Konten";
  }
}

export function labelSeverity(severity: string): string {
  switch (severity) {
    case "CRITICAL":
      return "Wajib Diperbaiki";
    case "WARNING":
      return "Perlu Ditinjau";
    default:
      return "Saran";
  }
}

export function labelSubmissionStatus(status: SubmissionStatus | string): {
  readonly label: string;
  readonly cls: string;
} {
  switch (status) {
    case "APPROVED_TO_PUBLISH":
      return { label: "Siap Tayang", cls: "status-safe" };
    case "OVERRIDDEN_APPROVED":
      return { label: "Disetujui Khusus", cls: "status-safe" };
    case "REVISION_REQUESTED":
      return { label: "Menunggu Revisi Kreator", cls: "status-hitl" };
    case "WAITING_HUMAN_APPROVAL":
      return { label: "Perlu Persetujuan", cls: "status-crit" };
    default:
      return { label: "Belum Diperiksa", cls: "" };
  }
}

export function labelPayoutStatus(status: PayoutStatus | "NONE" | string): {
  readonly label: string;
  readonly cls: string;
} {
  switch (status) {
    case "AUTO_QUEUE_READY":
      return { label: "Siap Dibayar", cls: "status-safe" };
    case "SETTLED":
      return { label: "Sudah Dibayar", cls: "status-safe" };
    case "WAITING_HUMAN_APPROVAL":
      return { label: "Perlu Persetujuan", cls: "status-hitl" };
    case "HELD_ANOMALY":
      return { label: "Dana Ditahan", cls: "status-crit" };
    default:
      return { label: "Belum Dihitung", cls: "" };
  }
}

export function labelAnomalyCode(code: PayoutAnomaly["code"] | string): string {
  switch (code) {
    case "RETURN_SPIKE":
      return "Tingkat Retur Tinggi";
    case "POSTAL_BURST":
      return "Pola Alamat Mencurigakan";
    case "UNAPPROVED_PHASE_A":
      return "Video Belum Disetujui";
    case "DUPLICATE_ORDERS":
      return "Pesanan Ganda";
    default:
      return "Perlu Pemeriksaan";
  }
}

export function labelGateType(
  gateType: ApprovalRequestRecord["gateType"],
  type: ApprovalRequestRecord["type"],
): string {
  if (type === "CONTENT") return "Revisi Video Kreator";
  if (gateType === "ANOMALY_HOLD_GATE") return "Perlindungan Dana";
  return "Persetujuan Pencairan";
}

export function labelApprovalStatus(status: ApprovalRequestRecord["status"]): {
  readonly label: string;
  readonly cls: string;
} {
  switch (status) {
    case "APPROVED":
      return { label: "Disetujui", cls: "status-safe" };
    case "OVERRIDDEN":
      return { label: "Diizinkan Khusus", cls: "status-safe" };
    case "ROLLED_BACK":
      return { label: "Dibatalkan", cls: "status-crit" };
    default:
      return { label: "Menunggu Keputusan", cls: "status-hitl" };
  }
}

export function labelCheckStep(toolName: ToolName): string {
  switch (toolName) {
    case "inspect_creator_submission":
      return "Membaca isi video & caption";
    case "get_campaign_rulebook_and_exceptions":
      return "Memuat panduan produk & pengecualian";
    case "evaluate_compliance_rules":
      return "Menilai kepatuhan konten";
    case "get_creator_performance_history":
      return "Mengecek riwayat kreator";
    case "draft_timestamped_revision":
      return "Menyusun saran perbaikan";
    case "dispatch_revision_or_rejection":
      return "Menyiapkan permintaan persetujuan Anda";
    case "parse_and_clean_affiliate_csv":
      return "Memilah pesanan selesai, batal & retur";
    case "detect_payout_anomalies":
      return "Memeriksa transaksi mencurigakan";
    case "calculate_deterministic_payouts":
      return "Menghitung total komisi bersih";
    case "flag_creator_high_risk":
      return "Menahan dana sementara untuk tinjauan";
    case "release_payout_settlement":
      return "Mengajukan pencairan komisi";
    default:
      return "Langkah pemeriksaan";
  }
}

export function labelCheckStepStatus(
  status: ToolCallTraceEntry["executionStatus"],
): { readonly label: string; readonly cls: string } {
  switch (status) {
    case "INTERCEPTED_HITL":
      return { label: "Menunggu Anda", cls: "status-hitl" };
    case "AUTO_DRAFTED":
      return { label: "Saran Siap", cls: "status-safe" };
    default:
      return { label: "Selesai", cls: "status-safe" };
  }
}

export function labelEditOperation(op: CutFixOperation["op"]): string {
  switch (op) {
    case "MUTE_AUDIO_RANGE":
      return "Bisukan Suara";
    case "TRIM_CLIP_RANGE":
      return "Potong Klip";
    case "ADD_OVERLAY_CAPTION":
      return "Tambahkan Teks Layar";
    case "UPDATE_CAPTION":
      return "Perbarui Caption";
  }
}

export function labelActorType(actorType: AuditLogRecord["actorType"]): {
  readonly label: string;
  readonly cls: string;
} {
  switch (actorType) {
    case "HUMAN_HITL":
      return { label: "Keputusan Anda", cls: "status-safe" };
    case "POLICY_GATE":
      return { label: "Pengaman Otomatis", cls: "status-hitl" };
    case "ROLLBACK":
      return { label: "Pembatalan", cls: "status-crit" };
    default:
      return { label: "Pemeriksaan Sistem", cls: "" };
  }
}

export function labelEventType(eventType: string): string {
  switch (eventType) {
    case "campaign.created":
      return "Kampanye Dibuat";
    case "policy.updated":
      return "Aturan Diperbarui";
    case "submission.auto_approved":
      return "Video Lolos Otomatis";
    case "tool.intercepted_hitl":
      return "Menunggu Persetujuan";
    case "approval.approved":
      return "Persetujuan Diberikan";
    case "approval.overridden_with_exception":
      return "Diizinkan dengan Pengecualian";
    case "agent.replanned_from_feedback":
      return "Saran Revisi Diperbarui";
    case "exception.added":
      return "Pengecualian Ditambahkan";
    case "exception.revoked":
      return "Pengecualian Dicabut";
    case "payout.reconciled":
      return "Laporan Komisi Dihitung";
    case "audit.rolled_back":
      return "Aksi Dibatalkan";
    default:
      return "Aktivitas Workspace";
  }
}
