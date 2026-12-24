export const MAX_VIDEO_BYTES = 12 * 1024 * 1024; // 12 MB
export const MAX_CSV_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_CAPTION_LENGTH = 2200;

export const LUNA_ENGINE_NAME = 'Luna Local Studio' as const;
export const LUNA_DEFAULT_TIMEOUT_MS = 800;
export const LUNA_MIN_TIMEOUT_MS = 100;
export const LUNA_MAX_TIMEOUT_MS = 5000;

export const LUNA_CAPABILITIES = [
  'ai-clipper',
  'video-studio',
  'subtitle-editor',
  'manual-trimmer',
] as const;

export const LUNA_FALLBACK_MESSAGE =
  'Local Engine tidak terdeteksi. Gunakan upload langsung atau 3 sampel video bawaan.' as const;

export const ALLOWED_MP4_BRANDS: ReadonlySet<string> = new Set([
  'isom',
  'iso2',
  'iso3',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'mp4v',
  'M4V ',
  'dash',
  'cmfc',
  'cmfs',
]);

export const DEFAULT_STORAGE_BUCKET = 'submissions';
export const DEFAULT_AUTO_APPROVE_SCORE = 85;
export const DEFAULT_MAX_AUTO_QUEUE_PAYOUT_IDR = 500_000;
export const DEFAULT_RETURN_SPIKE_THRESHOLD_BPS = 2500;
export const DEFAULT_POSTAL_BURST_THRESHOLD = 5;
