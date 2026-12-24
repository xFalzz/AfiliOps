import { describe, expect, it, vi } from 'vitest';
import {
  checkLocalEngineStatus,
  resolveLocalEngineConfig,
} from '@/services/local-engine.service';
import { GET } from '@/app/api/local-engine/status/route';

describe('Luna Companion Mode — Local Engine Status (Task 1 & Task 5)', () => {
  it('returns cloud-sandbox fallback when VERCEL=1 without calling fetch', async () => {
    const fetchMock = vi.fn();

    const result = await checkLocalEngineStatus(
      {
        VERCEL: '1',
        LUNA_LOCAL_URL: 'http://127.0.0.1:8000',
        LUNA_HEALTH_TIMEOUT_MS: '800',
      },
      fetchMock,
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result).toEqual({
      available: false,
      mode: 'cloud-sandbox',
      engineName: 'Luna Local Studio',
      studioUrl: null,
      message:
        'Local Engine tidak terdeteksi. Gunakan upload langsung atau 3 sampel video bawaan.',
    });
  });

  it('returns cloud-sandbox fallback when LUNA_LOCAL_URL is missing or blank', async () => {
    const fetchMock = vi.fn();

    const result = await checkLocalEngineStatus({ LUNA_LOCAL_URL: '   ' }, fetchMock);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.available).toBe(false);
    expect(result.mode).toBe('cloud-sandbox');
    expect(result.studioUrl).toBeNull();
  });

  it('blocks SSRF non-loopback or non-http URLs without calling fetch', async () => {
    const fetchMock = vi.fn();

    const metadataAttempt = await checkLocalEngineStatus(
      { LUNA_LOCAL_URL: 'http://169.254.169.254/latest/meta-data' },
      fetchMock,
    );
    const fileSchemeAttempt = await checkLocalEngineStatus(
      { LUNA_LOCAL_URL: 'file:///etc/passwd' },
      fetchMock,
    );
    const credAttempt = await checkLocalEngineStatus(
      { LUNA_LOCAL_URL: 'http://user:pass@127.0.0.1:8000' },
      fetchMock,
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(metadataAttempt.available).toBe(false);
    expect(fileSchemeAttempt.available).toBe(false);
    expect(credAttempt.available).toBe(false);
  });

  it('returns local-companion status with capabilities when local Luna responds 200 OK', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));

    const result = await checkLocalEngineStatus(
      {
        LUNA_LOCAL_URL: 'http://127.0.0.1:8000/',
        LUNA_HEALTH_TIMEOUT_MS: '800',
      },
      fetchMock,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      available: true,
      mode: 'local-companion',
      engineName: 'Luna Local Studio',
      studioUrl: 'http://127.0.0.1:8000',
      capabilities: ['ai-clipper', 'video-studio', 'subtitle-editor', 'manual-trimmer'],
    });
  });

  it('falls back to cloud-sandbox on timeout or connection refused', async () => {
    const timeoutFetch = vi.fn().mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));

    const result = await checkLocalEngineStatus(
      { LUNA_LOCAL_URL: 'http://localhost:8000', LUNA_HEALTH_TIMEOUT_MS: '500' },
      timeoutFetch,
    );

    expect(result.available).toBe(false);
    expect(result.mode).toBe('cloud-sandbox');
    expect(result.studioUrl).toBeNull();
  });

  it('falls back to cloud-sandbox when local Luna returns HTTP 503', async () => {
    const errorFetch = vi.fn().mockResolvedValue(new Response('unavailable', { status: 503 }));

    const result = await checkLocalEngineStatus(
      { LUNA_LOCAL_URL: 'http://127.0.0.1:8000' },
      errorFetch,
    );

    expect(result.available).toBe(false);
    expect(result.mode).toBe('cloud-sandbox');
  });

  it('clamps timeout safely and resolves null studioUrl on VERCEL=1', () => {
    const vercelCfg = resolveLocalEngineConfig({
      VERCEL: '1',
      LUNA_LOCAL_URL: 'http://127.0.0.1:8000',
    });
    expect(vercelCfg.studioUrl).toBeNull();

    const invalidTimeoutCfg = resolveLocalEngineConfig({
      LUNA_LOCAL_URL: 'http://127.0.0.1:8000',
      LUNA_HEALTH_TIMEOUT_MS: 'not-a-number',
    });
    expect(invalidTimeoutCfg.timeoutMs).toBe(800);
    expect(invalidTimeoutCfg.studioUrl).toBe('http://127.0.0.1:8000');
  });

  it('GET /api/local-engine/status returns 200 with Cache-Control no-store on VERCEL=1', async () => {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    try {
      const response = await GET();
      const body = (await response.json()) as { available: boolean; mode: string };

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toContain('no-store');
      expect(body.available).toBe(false);
      expect(body.mode).toBe('cloud-sandbox');
    } finally {
      if (prevVercel === undefined) {
        delete process.env.VERCEL;
      } else {
        process.env.VERCEL = prevVercel;
      }
    }
  });
});
