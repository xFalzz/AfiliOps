import type { AutonomyPolicy, RulebookConfig } from '@/db/schema';
import {
  DEFAULT_AUTO_APPROVE_SCORE,
  DEFAULT_MAX_AUTO_QUEUE_PAYOUT_IDR,
  DEFAULT_POSTAL_BURST_THRESHOLD,
  DEFAULT_RETURN_SPIKE_THRESHOLD_BPS,
} from '@/lib/constants';

export const DEFAULT_AUTONOMY_POLICY: AutonomyPolicy = {
  minAutoApproveScore: DEFAULT_AUTO_APPROVE_SCORE,
  maxAutoQueuePayoutIdr: DEFAULT_MAX_AUTO_QUEUE_PAYOUT_IDR,
  returnSpikeThresholdBps: DEFAULT_RETURN_SPIKE_THRESHOLD_BPS,
  postalBurstThreshold: DEFAULT_POSTAL_BURST_THRESHOLD,
  requireApprovedPhaseAForPayout: true,
};

export const SKINCARE_ANTI_OVERCLAIM_RULEBOOK: RulebookConfig = {
  presetName: 'Skincare Anti-Overclaim (BPOM-Aligned)',
  forbiddenClaims: [
    'putih permanen',
    'putih permanen dalam 3 hari',
    'hilang jerawat 1 malam',
    'menghilangkan flek 100%',
    'tanpa efek samping sama sekali',
  ],
  requiredDisclosures: ['#ad', '#affiliate', 'keranjang kuning'],
  toneGuidelines: ['Gunakan frasa bertahap dan sesuai pengalaman pemakaian rutin.'],
  maxDurationSec: 20,
  rules: [
    {
      code: 'OVERCLAIM_WHITENING',
      label: 'Klaim pemutihan permanen atau instan',
      category: 'overclaim',
      severity: 'CRITICAL',
      forbiddenPatterns: [
        'putih permanen',
        'putih dalam 3 hari',
        'putih instan',
        'menghilangkan flek 100%',
      ],
      safeAlternativeHint:
        'Membantu mencerahkan kulit secara bertahap dengan pemakaian rutin.',
    },
    {
      code: 'OVERCLAIM_MEDICAL_CURE',
      label: 'Klaim penyembuhan klinis/medis absolut',
      category: 'prohibited_claim',
      severity: 'CRITICAL',
      forbiddenPatterns: ['hilang jerawat 1 malam', 'sembuh total', '100% bebas jerawat'],
      safeAlternativeHint:
        'Membantu merawat kulit berjerawat dan menenangkan kemerahan.',
    },
    {
      code: 'UNVERIFIED_ZERO_SIDE_EFFECT',
      label: 'Klaim jaminan nol efek samping absolut',
      category: 'unverified_effect',
      severity: 'WARNING',
      forbiddenPatterns: ['tanpa efek samping sama sekali', 'dijamin cocok semua kulit'],
      safeAlternativeHint:
        'Formula ringan untuk pemakaian harian; lakukan patch test bagi kulit sensitif.',
    },
  ],
};

export const FNB_HEALTH_RULEBOOK: RulebookConfig = {
  presetName: 'F&B Kesehatan Anti-Klaim Penyakit',
  forbiddenClaims: ['menyembuhkan diabetes', 'obat kanker', 'turun 10 kg seminggu'],
  requiredDisclosures: ['#ad', '#affiliate'],
  toneGuidelines: ['Fokus pada nutrisi, rasa, dan dukungan gaya hidup seimbang.'],
  maxDurationSec: 20,
  rules: [
    {
      code: 'FNB_DISEASE_CURE',
      label: 'Klaim menyembuhkan penyakit kronis',
      category: 'prohibited_claim',
      severity: 'CRITICAL',
      forbiddenPatterns: ['menyembuhkan diabetes', 'obat kanker', 'sembuhkan hipertensi'],
      safeAlternativeHint:
        'Pilihan minuman rendah gula untuk mendampingi pola makan sehat harian.',
    },
    {
      code: 'FNB_EXTREME_SLIMMING',
      label: 'Klaim penurunan berat badan ekstrem',
      category: 'overclaim',
      severity: 'CRITICAL',
      forbiddenPatterns: ['turun 10 kg', 'kurus instan'],
      safeAlternativeHint:
        'Membantu menjaga asupan kalori harian bersama olahraga teratur.',
    },
  ],
};

export const FASHION_LOCAL_RULEBOOK: RulebookConfig = {
  presetName: 'Fashion Lokal Transparansi Bahan',
  forbiddenClaims: ['bahan impor asli paris padahal lokal', 'anti sobek selamanya'],
  requiredDisclosures: ['#ad', 'keranjang kuning'],
  toneGuidelines: ['Jelaskan bahan, jahitan, dan ukuran secara jujur.'],
  maxDurationSec: 20,
  rules: [
    {
      code: 'FASHION_FALSE_ORIGIN',
      label: 'Klaim asal bahan atau daya tahan berlebihan',
      category: 'overclaim',
      severity: 'CRITICAL',
      forbiddenPatterns: [
        'bahan impor asli paris padahal lokal',
        'anti sobek selamanya',
        'tahan api 100%',
      ],
      safeAlternativeHint:
        'Menggunakan bahan katun lokal berkualitas dengan jahitan rapi dan nyaman dipakai.',
    },
  ],
};
