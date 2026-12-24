import {
  LUNA_CAPABILITIES,
  LUNA_ENGINE_NAME,
  LUNA_FALLBACK_MESSAGE,
} from '@/lib/constants';
import { getAppMode, parseClampedTimeoutMs, type EnvSource } from '@/lib/env';
import { parseSafeLoopbackHttpUrl } from '@/lib/security/url-guard';

export interface LocalEngineAvailableResponse {
  readonly available: true;
  readonly mode: 'local-companion';
  readonly engineName: typeof LUNA_ENGINE_NAME;
  readonly studioUrl: string;
  readonly capabilities: readonly (typeof LUNA_CAPABILITIES)[number][];
}

export interface LocalEngineFallbackResponse {
  readonly available: false;
  readonly mode: 'cloud-sandbox';
  readonly engineName: typeof LUNA_ENGINE_NAME;
  readonly studioUrl: null;
  readonly message: typeof LUNA_FALLBACK_MESSAGE;
}

export type LocalEngineStatusResponse =
  | LocalEngineAvailableResponse
  | LocalEngineFallbackResponse;

export interface ResolvedLocalEngineConfig {
  readonly isCloudBlocked: boolean;
  readonly studioUrl: string | null;
  readonly timeoutMs: number;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function buildFallback(): LocalEngineFallbackResponse {
  return {
    available: false,
    mode: 'cloud-sandbox',
    engineName: LUNA_ENGINE_NAME,
    studioUrl: null,
    message: LUNA_FALLBACK_MESSAGE,
  };
}

export function resolveLocalEngineConfig(
  env: EnvSource = process.env,
): ResolvedLocalEngineConfig {
  const isVercel = env.VERCEL === '1';
  const isProdBlocked =
    getAppMode(env) === 'production' && env.LUNA_ALLOW_PROD_COMPANION !== '1';
  const timeoutMs = parseClampedTimeoutMs(env.LUNA_HEALTH_TIMEOUT_MS);

  if (isVercel || isProdBlocked) {
    return { isCloudBlocked: true, studioUrl: null, timeoutMs };
  }

  const safeStudioUrl = parseSafeLoopbackHttpUrl(env.LUNA_LOCAL_URL);
  return {
    isCloudBlocked: false,
    studioUrl: safeStudioUrl,
    timeoutMs,
  };
}

export async function checkLocalEngineStatus(
  env: EnvSource = process.env,
  fetchFn: FetchLike = fetch,
): Promise<LocalEngineStatusResponse> {
  const config = resolveLocalEngineConfig(env);

  if (config.isCloudBlocked || config.studioUrl === null) {
    return buildFallback();
  }

  try {
    const response = await fetchFn(config.studioUrl, {
      method: 'GET',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(config.timeoutMs),
    });

    await response.body?.cancel().catch(() => undefined);

    if (!response.ok) {
      return buildFallback();
    }

    return {
      available: true,
      mode: 'local-companion',
      engineName: LUNA_ENGINE_NAME,
      studioUrl: config.studioUrl,
      capabilities: [...LUNA_CAPABILITIES],
    };
  } catch {
    return buildFallback();
  }
}
