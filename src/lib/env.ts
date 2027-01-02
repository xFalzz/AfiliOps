export interface EnvSource {
  readonly [key: string]: string | undefined;
}

export interface AiEnvConfig {
  readonly provider: "gemini" | "sandbox";
  readonly apiKey: string | null;
  readonly model: string;
  readonly liteModel: string;
}

export interface CompanionEnvConfig {
  readonly isCloudBlocked: boolean;
  readonly lunaUrl: string | null;
  readonly beEngineUrl: string | null;
  readonly timeoutMs: number;
}

export interface PythonEngineEnvConfig {
  readonly url: string | null;
  readonly apiKey: string | null;
  readonly timeoutMs: number;
  readonly isDefaultLoopback: boolean;
}

export interface SupabasePublicEnvConfig {
  readonly url: string | null;
  readonly anonKey: string | null;
  readonly isConfigured: boolean;
}

const DEPRECATED_MODEL_PREFIXES = ["gemini-2.5", "gemini-2.0", "gemini-1.5", "gemini-1.0"];

function sanitizeModelName(raw: string | undefined, fallback: string): string {
  const val = raw?.trim();
  if (!val) return fallback;
  if (DEPRECATED_MODEL_PREFIXES.some((prefix) => val.toLowerCase().startsWith(prefix))) {
    return fallback;
  }
  return val;
}

export function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return fallback;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function getAiEnv(env: EnvSource = process.env): AiEnvConfig {
  const apiKey = env.GEMINI_API_KEY?.trim() || null;
  const requested = env.AI_PROVIDER?.trim().toLowerCase() ?? "auto";
  const provider: "gemini" | "sandbox" =
    requested === "sandbox" ? "sandbox" : apiKey ? "gemini" : "sandbox";

  return {
    provider,
    apiKey,
    model: sanitizeModelName(env.GEMINI_MODEL, "gemini-4-hydrogen"),
    liteModel: sanitizeModelName(env.GEMINI_LITE_MODEL, "gemini-3.5-flash-lite"),
  };
}

export function getDatabaseUrl(env: EnvSource = process.env): string | null {
  const value = env.DATABASE_URL?.trim();
  return value && value.length > 0 ? value : null;
}

export function getSupabasePublicEnv(env: EnvSource = process.env): SupabasePublicEnvConfig {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
  const anonKey =
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    null;
  return {
    url,
    anonKey,
    isConfigured: Boolean(url && anonKey),
  };
}

export function getSupabaseServiceRoleKey(env: EnvSource = process.env): string | null {
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function getRateLimitPerMin(env: EnvSource = process.env): number {
  return parsePositiveInt(env.RATE_LIMIT_PER_MIN, 45, 5, 1000);
}

export function getCompanionEnv(env: EnvSource = process.env): CompanionEnvConfig {
  const isCloudRuntime =
    env.VERCEL === "1" || env.NETLIFY === "true" || Boolean(env.DEPLOY_ID?.trim());
  const timeoutMs = parsePositiveInt(env.LUNA_HEALTH_TIMEOUT_MS, 800, 200, 5000);
  return {
    isCloudBlocked: isCloudRuntime,
    lunaUrl: isCloudRuntime ? null : env.LUNA_LOCAL_URL?.trim() || null,
    beEngineUrl: env.BE_ENGINE_URL?.trim() || null,
    timeoutMs,
  };
}

export function getPythonEngineEnv(env: EnvSource = process.env): PythonEngineEnvConfig {
  const isCloudRuntime =
    env.VERCEL === "1" || env.NETLIFY === "true" || Boolean(env.DEPLOY_ID?.trim());
  const explicit = env.AFILIOPS_PY_ENGINE_URL?.trim() || null;
  const fallbackLocal = isCloudRuntime ? null : "http://127.0.0.1:8001";
  const timeoutMs = parsePositiveInt(env.AFILIOPS_PY_TIMEOUT_MS, 2500, 300, 15000);

  return {
    url: explicit ?? fallbackLocal,
    apiKey: env.AFILIOPS_PY_ENGINE_KEY?.trim() || null,
    timeoutMs,
    isDefaultLoopback: !explicit && Boolean(fallbackLocal),
  };
}
