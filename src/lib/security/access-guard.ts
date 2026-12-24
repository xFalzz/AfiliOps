import { timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getAppMode, getRateLimitPerMin, type EnvSource } from '@/lib/env';
import { ApiError } from '@/lib/errors';

export interface RateLimiter {
  check(
    key: string,
    limitPerMin: number,
  ): Promise<{ readonly allowed: boolean; readonly remaining: number }>;
}

class SandboxWindowRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  async check(key: string, limitPerMin: number) {
    const now = Date.now();
    const existing = this.windows.get(key);
    if (!existing || existing.resetAt <= now) {
      this.windows.set(key, { count: 1, resetAt: now + 60_000 });
      return { allowed: true, remaining: Math.max(0, limitPerMin - 1) };
    }
    if (existing.count >= limitPerMin) {
      return { allowed: false, remaining: 0 };
    }
    const nextCount = existing.count + 1;
    this.windows.set(key, { count: nextCount, resetAt: existing.resetAt });
    return { allowed: true, remaining: Math.max(0, limitPerMin - nextCount) };
  }

  clear(): void {
    this.windows.clear();
  }
}

const defaultLimiter = new SandboxWindowRateLimiter();

function safeCompareSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export interface VerifiedPrincipal {
  readonly actorId: string;
  readonly mode: 'sandbox' | 'production';
}

export function assertAuthorizedRequest(
  request: NextRequest,
  fallbackSandboxActor = 'sandbox-operator',
  env: EnvSource = process.env,
): VerifiedPrincipal {
  const mode = getAppMode(env);
  if (mode === 'sandbox') {
    const headerActor = request.headers.get('x-actor-id')?.trim();
    return {
      actorId: headerActor && headerActor.length > 0 ? headerActor : fallbackSandboxActor,
      mode,
    };
  }

  const expectedKey = env.AFILIOPS_API_KEY?.trim();
  if (!expectedKey) {
    throw new ApiError(
      503,
      'auth_not_configured',
      'AFILIOPS_API_KEY wajib dikonfigurasi pada mode production.',
    );
  }

  const authHeader = request.headers.get('authorization')?.trim() ?? '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const apiKeyHeader = request.headers.get('x-api-key')?.trim() ?? '';
  const candidate = bearer || apiKeyHeader;

  if (!candidate || !safeCompareSecret(candidate, expectedKey)) {
    throw new ApiError(401, 'unauthorized', 'Autentikasi API diperlukan.');
  }

  const principal = request.headers.get('x-authenticated-actor')?.trim() || 'verified-operator';
  return { actorId: principal, mode };
}

export async function enforceRateLimit(
  request: NextRequest,
  scope: string,
  limiter: RateLimiter = defaultLimiter,
  env: EnvSource = process.env,
): Promise<void> {
  const mode = getAppMode(env);
  if (mode !== 'production' && env.NODE_ENV === 'test' && env.ENFORCE_TEST_RATE_LIMIT !== '1') {
    return;
  }
  const limit = getRateLimitPerMin(env);
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip')?.trim() ||
    'local';
  const result = await limiter.check(`${scope}:${ip}`, limit);
  if (!result.allowed) {
    throw new ApiError(
      429,
      'rate_limit_exceeded',
      'Batas permintaan terlampaui. Coba lagi dalam 60 detik.',
    );
  }
}

export function resetSandboxRateLimiterForTests(): void {
  defaultLimiter.clear();
}
