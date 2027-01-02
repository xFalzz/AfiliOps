import { describe, expect, it } from "vitest";
import { checkLocalEngineStatus } from "@/services/be-bridge";

describe("BE-Local-Engine & Luna Companion Bridge", () => {
  it("detects healthy Luna Local Studio on loopback and exposes expected capabilities", async () => {
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "http://127.0.0.1:8000") {
        return new Response("OK", { status: 200 });
      }
      if (url === "http://127.0.0.1:3001/api/health") {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const status = await checkLocalEngineStatus(
      {
        NODE_ENV: "development",
        LUNA_LOCAL_URL: "http://127.0.0.1:8000",
        BE_ENGINE_URL: "http://127.0.0.1:3001",
        LUNA_HEALTH_TIMEOUT_MS: "600",
      },
      fakeFetch,
    );

    expect(status.available).toBe(true);
    expect(status.mode).toBe("local-companion");
    expect(status.studioUrl).toBe("http://127.0.0.1:8000");
    expect(status.beEngineConnected).toBe(true);
    expect(status.capabilities).toContain("video-studio");
    expect(status.capabilities).toContain("manual-trimmer");
  });

  it("falls back cleanly to cloud-sandbox without stale dummy copy when Luna is offline", async () => {
    const offlineFetch: typeof fetch = async () => {
      throw new Error("ECONNREFUSED");
    };

    const status = await checkLocalEngineStatus(
      {
        NODE_ENV: "development",
        LUNA_LOCAL_URL: "http://127.0.0.1:8000",
      },
      offlineFetch,
    );

    expect(status.available).toBe(false);
    expect(status.mode).toBe("cloud-sandbox");
    expect(status.studioUrl).toBeNull();
    expect(status.message).not.toMatch(/3 sampel/i);
  });

  it("blocks outbound loopback probing when running on Vercel or production without override", async () => {
    let called = false;
    const spyFetch: typeof fetch = async () => {
      called = true;
      return new Response("OK", { status: 200 });
    };

    const vercelStatus = await checkLocalEngineStatus(
      {
        VERCEL: "1",
        LUNA_LOCAL_URL: "http://127.0.0.1:8000",
      },
      spyFetch,
    );
    expect(vercelStatus.available).toBe(false);
    expect(called).toBe(false);

    const prodStatus = await checkLocalEngineStatus(
      {
        NODE_ENV: "production",
        LUNA_LOCAL_URL: "http://127.0.0.1:8000",
      },
      spyFetch,
    );
    expect(prodStatus.available).toBe(false);
    expect(called).toBe(false);
  });

  it("rejects non-loopback URLs to prevent SSRF", async () => {
    let called = false;
    const spyFetch: typeof fetch = async () => {
      called = true;
      return new Response("OK", { status: 200 });
    };

    const status = await checkLocalEngineStatus(
      {
        NODE_ENV: "development",
        LUNA_LOCAL_URL: "http://169.254.169.254/latest/meta-data",
        BE_ENGINE_URL: "https://example.com",
      },
      spyFetch,
    );

    expect(status.available).toBe(false);
    expect(status.beEngineConnected).toBe(false);
    expect(called).toBe(false);
  });
});
