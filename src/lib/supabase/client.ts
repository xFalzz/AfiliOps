"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

export function getPublicSupabaseConfig(): {
  readonly url: string | null;
  readonly anonKey: string | null;
  readonly isConfigured: boolean;
} {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    null;
  return {
    url,
    anonKey,
    isConfigured: Boolean(url && anonKey),
  };
}

export function createSupabaseBrowserClient(): SupabaseClient | null {
  const cfg = getPublicSupabaseConfig();
  if (!cfg.isConfigured || !cfg.url || !cfg.anonKey) {
    return null;
  }
  if (!browserClient) {
    browserClient = createBrowserClient(cfg.url, cfg.anonKey);
  }
  return browserClient;
}
