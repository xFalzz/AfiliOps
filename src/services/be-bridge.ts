import { getCompanionEnv, type EnvSource } from "@/lib/env";
import { parseSafeLoopbackHttpUrl } from "@/lib/security";

export interface CompanionStatusResponse {
  readonly available: boolean;
  readonly mode: "local-companion" | "cloud-sandbox";
  readonly engineName: string;
  readonly studioUrl: string | null;
  readonly beEngineConnected: boolean;
  readonly capabilities: readonly string[];
  readonly message: string;
}

export async function checkLocalEngineStatus(
  env: EnvSource = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<CompanionStatusResponse> {
  const cfg = getCompanionEnv(env);
  const isProdBlocked =
    env.NODE_ENV === "production" && env.LUNA_ALLOW_PROD_COMPANION !== "1";
  const safeLunaUrl =
    cfg.isCloudBlocked || isProdBlocked
      ? null
      : parseSafeLoopbackHttpUrl(cfg.lunaUrl);
  const safeBeUrl = parseSafeLoopbackHttpUrl(cfg.beEngineUrl);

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
  if (safeBeUrl) {
    try {
      const res = await fetchFn(`${safeBeUrl}/api/health`, {
        method: "GET",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      await res.body?.cancel().catch(() => undefined);
      beConnected = res.ok;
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
      capabilities: ["ai-clipper", "video-studio", "subtitle-editor", "manual-trimmer"],
      message:
        "Luna Local Studio aktif di mesin lokal dan siap menerima panduan revisi video.",
    };
  }

  return {
    available: false,
    mode: "cloud-sandbox",
    engineName: "Luna Local Studio",
    studioUrl: null,
    beEngineConnected: beConnected,
    capabilities: [],
    message:
      "Mode Cloud aktif. Anda dapat langsung mengunggah video MP4/WebM di browser atau menyalakan Luna Local Studio di 127.0.0.1:8000 untuk penyuntingan video lokal.",
  };
}
