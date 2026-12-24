import {
  DEFAULT_STORAGE_BUCKET,
  LUNA_DEFAULT_TIMEOUT_MS,
  LUNA_MAX_TIMEOUT_MS,
  LUNA_MIN_TIMEOUT_MS,
} from './constants';

export interface EnvSource {
  readonly [key: string]: string | undefined;
}

export type AppMode = 'sandbox' | 'production';

export interface StorageEnvConfig {
  readonly supabaseUrl: string | null;
  readonly supabaseServiceRoleKey: string | null;
  readonly bucket: string;
}

export interface AiEnvConfig {
  readonly provider: 'gemini' | 'mock';
  readonly requestedProvider: 'gemini' | 'mock';
  readonly apiKey: string | null;
  readonly model: string;
  readonly fallbackModel: string;
}

export function getAppMode(env: EnvSource = process.env): AppMode {
  const explicit = env.APP_MODE?.trim().toLowerCase();
  if (explicit === 'production') return 'production';
  if (explicit === 'sandbox') return 'sandbox';
  return env.NODE_ENV === 'production' ? 'production' : 'sandbox';
}

export function parseStrictPositiveInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return fallback;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return fallback;
  return parsed;
}

export function parseClampedTimeoutMs(raw: string | undefined): number {
  const parsed = parseStrictPositiveInt(raw, LUNA_DEFAULT_TIMEOUT_MS);
  return Math.min(LUNA_MAX_TIMEOUT_MS, Math.max(LUNA_MIN_TIMEOUT_MS, parsed));
}

export function getRateLimitPerMin(env: EnvSource = process.env): number {
  return Math.min(1000, parseStrictPositiveInt(env.RATE_LIMIT_PER_MIN, 30));
}

export function getDatabaseUrl(env: EnvSource = process.env): string | null {
  const value = env.DATABASE_URL?.trim();
  return value && value.length > 0 ? value : null;
}

export function getStorageEnv(env: EnvSource = process.env): StorageEnvConfig {
  const supabaseUrl = env.SUPABASE_URL?.trim() || null;
  const supabaseServiceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
  const bucket = env.SUPABASE_STORAGE_BUCKET?.trim() || DEFAULT_STORAGE_BUCKET;
  return { supabaseUrl, supabaseServiceRoleKey, bucket };
}

export function getAiEnv(env: EnvSource = process.env): AiEnvConfig {
  const apiKey = env.GEMINI_API_KEY?.trim() || null;
  const requested = env.AI_PROVIDER?.trim().toLowerCase();
  const requestedProvider: 'gemini' | 'mock' = requested === 'gemini' ? 'gemini' : 'mock';
  const provider: 'gemini' | 'mock' =
    requestedProvider === 'gemini' && apiKey !== null ? 'gemini' : 'mock';

  return {
    provider,
    requestedProvider,
    apiKey,
    model: env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
    fallbackModel: env.GEMINI_FALLBACK_MODEL?.trim() || 'gemini-2.5-flash-lite',
  };
}
