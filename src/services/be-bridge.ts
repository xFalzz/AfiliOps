import { getCompanionEnv, type EnvSource } from "@/lib/env";
import { parseSafeLoopbackHttpUrl } from "@/lib/security";
import type { CutFixDirective } from "@/db/types";

export interface CompanionStatusResponse {
  readonly available: boolean;
  readonly mode: "local-companion" | "be-connected" | "cloud-sandbox";
  readonly engineName: string;
  readonly studioUrl: string | null;
  readonly beEngineConnected: boolean;
  readonly beEngineUrl: string | null;
  readonly beEngineVersion: string | null;
  readonly capabilities: readonly string[];
  readonly message: string;
}

export interface BeSyncSnapshot {
  readonly connected: boolean;
  readonly targetUrl: string | null;
  readonly remoteCampaignsCount: number;
  readonly remoteSubmissionsCount: number;
  readonly syncedAt: string;
  readonly message: string;
}

export interface LocalDispatchResult {
  readonly status: "dispatched_local" | "queued_handoff";
  readonly targetEngine: string;
  readonly endpointUrl: string | null;
  readonly httpStatus: number | null;
  readonly dispatchedAt: string;
  readonly message: string;
  readonly directive: CutFixDirective;
}

export async function checkLocalEngineStatus(
  env: EnvSource = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<CompanionStatusResponse> {
  const cfg = getCompanionEnv(env);
  const safeLunaUrl = cfg.isCloudBlocked ? null : parseSafeLoopbackHttpUrl(cfg.lunaUrl);
  // Allow explicit BE_ENGINE_URL or default loopback probe on port 3001 when running locally
  const rawBeCandidate = cfg.beEngineUrl || (cfg.isCloudBlocked ? null : "http://127.0.0.1:3001");
  const safeBeUrl = parseSafeLoopbackHttpUrl(rawBeCandidate);

  let lunaAvailable = false;
  if (safeLunaUrl) {
    try {
      const res = await fetchFn(safeLunaUrl, {
        method: "GET",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      await res.body?.cancel().catch(() => undefined);
      lunaAvailable = res.ok;
    } catch {
      lunaAvailable = false;
    }
  }

  let beConnected = false;
  let beVersion: string | null = null;
  if (safeBeUrl) {
    try {
      const res = await fetchFn(`${safeBeUrl}/api/health`, {
        method: "GET",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      if (res.ok) {
        beConnected = true;
        const json = (await res.json().catch(() => null)) as { service?: string; version?: string } | null;
        beVersion = json?.version ?? json?.service ?? "BE-Local-Engine";
      } else {
        await res.body?.cancel().catch(() => undefined);
      }
    } catch {
      beConnected = false;
    }
  }

  if (lunaAvailable && safeLunaUrl) {
    return {
      available: true,
      mode: "local-companion",
      engineName: "Luna Local Studio",
      studioUrl: safeLunaUrl,
      beEngineConnected: beConnected,
      beEngineUrl: beConnected ? safeBeUrl : null,
      beEngineVersion: beVersion,
      capabilities: ["ai-clipper", "video-studio", "subtitle-editor", "manual-trimmer"],
      message: beConnected
        ? "Luna Local Studio (:8000) dan BE-Local-Engine tersambung aktif di mesin lokal."
        : "Luna Local Studio (:8000) aktif di mesin lokal dan siap menerima panduan CutFixDirective.",
    };
  }

  if (beConnected && safeBeUrl) {
    return {
      available: true,
      mode: "be-connected",
      engineName: "BE-Local-Engine",
      studioUrl: null,
      beEngineConnected: true,
      beEngineUrl: safeBeUrl,
      beEngineVersion: beVersion,
      capabilities: ["campaign-api", "submission-sync", "revision-guide-bridge"],
      message: `Tersambung langsung ke BE-Local-Engine (${safeBeUrl}). Luna Canvas lokal opsional.`,
    };
  }

  return {
    available: false,
    mode: "cloud-sandbox",
    engineName: "BE-Local-Engine / Luna",
    studioUrl: null,
    beEngineConnected: false,
    beEngineUrl: null,
    beEngineVersion: null,
    capabilities: ["standalone-api", "supabase-pg", "cutfix-handoff-json"],
    message:
      "Mode Mandiri aktif (BE-Local-Engine / Luna lokal tidak terdeteksi pada port lokal). Seluruh fitur tetap berjalan penuh dengan ekspor handoff JSON.",
  };
}

/**
 * Safely pulls read-only campaign/submission telemetry from BE-Local-Engine over loopback.
 */
export async function syncFromBeLocalEngine(
  env: EnvSource = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<BeSyncSnapshot> {
  const status = await checkLocalEngineStatus(env, fetchFn);
  const now = new Date().toISOString();

  if (!status.beEngineConnected || !status.beEngineUrl) {
    return {
      connected: false,
      targetUrl: null,
      remoteCampaignsCount: 0,
      remoteSubmissionsCount: 0,
      syncedAt: now,
      message:
        "BE-Local-Engine tidak aktif di localhost:3001 (atau BE_ENGINE_URL belum mengarah ke server lokal yang berjalan). Jalankan BE-Local-Engine di port 3001 untuk sinkronisasi langsung.",
    };
  }

  try {
    const [campRes, subRes] = await Promise.all([
      fetchFn(`${status.beEngineUrl}/api/campaigns`, {
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      }),
      fetchFn(`${status.beEngineUrl}/api/submissions`, {
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      }).catch(() => null),
    ]);

    const campJson = campRes.ok ? ((await campRes.json().catch(() => ({}))) as { campaigns?: unknown[] }) : {};
    const subJson = subRes && subRes.ok ? ((await subRes.json().catch(() => ({}))) as { submissions?: unknown[] }) : {};
    const remoteCampaignsCount = Array.isArray(campJson.campaigns) ? campJson.campaigns.length : 0;
    const remoteSubmissionsCount = Array.isArray(subJson.submissions) ? subJson.submissions.length : 0;

    return {
      connected: true,
      targetUrl: status.beEngineUrl,
      remoteCampaignsCount,
      remoteSubmissionsCount,
      syncedAt: now,
      message: `Sinkronisasi berhasil dengan BE-Local-Engine (${status.beEngineUrl}): ${remoteCampaignsCount} kampanye & ${remoteSubmissionsCount} pengajuan terdeteksi.`,
    };
  } catch {
    return {
      connected: false,
      targetUrl: status.beEngineUrl,
      remoteCampaignsCount: 0,
      remoteSubmissionsCount: 0,
      syncedAt: now,
      message: "Koneksi ke BE-Local-Engine terputus saat membaca data kampanye.",
    };
  }
}

/**
 * Dispatches CutFixDirective to BE-Local-Engine or Luna Local Studio if reachable,
 * or produces a verified cloud handoff package for manual import into Luna Canvas.
 */
export async function dispatchDirectiveToLocalEngine(params: {
  readonly submissionId: string;
  readonly creatorHandle: string;
  readonly directive: CutFixDirective;
  readonly env?: EnvSource;
  readonly fetchFn?: typeof fetch;
}): Promise<LocalDispatchResult> {
  const fetchFn = params.fetchFn ?? fetch;
  const status = await checkLocalEngineStatus(params.env, fetchFn);
  const now = new Date().toISOString();

  const targetBase = status.beEngineUrl ?? status.studioUrl;
  if (targetBase) {
    const endpointUrl = status.beEngineUrl
      ? `${status.beEngineUrl}/api/submissions/${encodeURIComponent(params.submissionId)}/revision-guide`
      : `${targetBase}/api/directives`;
    try {
      const res = await fetchFn(endpointUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: params.submissionId,
          creatorHandle: params.creatorHandle,
          directive: params.directive,
        }),
        signal: AbortSignal.timeout(1500),
      });
      await res.body?.cancel().catch(() => undefined);
      if (res.ok) {
        return {
          status: "dispatched_local",
          targetEngine: status.engineName,
          endpointUrl,
          httpStatus: res.status,
          dispatchedAt: now,
          message: `Panduan potong CutFixDirective berhasil dikirim langsung ke ${status.engineName} (${endpointUrl}).`,
          directive: params.directive,
        };
      }
    } catch {
      // Fall through gracefully to verified handoff package
    }
  }

  return {
    status: "queued_handoff",
    targetEngine: status.engineName,
    endpointUrl: targetBase,
    httpStatus: null,
    dispatchedAt: now,
    message:
      "BE-Local-Engine / Luna belum aktif di port lokal. Paket CutFixDirective telah dicatat di Audit Log dan siap disalin atau diunduh untuk diimpor ke Luna Studio.",
    directive: params.directive,
  };
}
