"use client";

import { useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export type RealtimeStatus = "SUBSCRIBED" | "CONNECTING" | "DISCONNECTED" | "UNCONFIGURED";

const BRAND_SCOPED_TABLES = [
  "campaigns",
  "creators",
  "submissions",
  "agent_runs",
  "approval_requests",
  "brand_exceptions",
  "payout_batches",
  "audit_logs",
  "brand_memberships",
  "brand_invites",
  "campaign_applications",
] as const;

const GLOBAL_TABLES = ["user_profiles", "brands"] as const;

export function useSupabaseRealtime(params: {
  readonly enabled: boolean;
  readonly brandId?: string | null;
  readonly onDatabaseChange: () => void;
}): {
  readonly status: RealtimeStatus;
  readonly lastEventAt: string | null;
} {
  const [status, setStatus] = useState<RealtimeStatus>("CONNECTING");
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const callbackRef = useRef(params.onDatabaseChange);

  useEffect(() => {
    callbackRef.current = params.onDatabaseChange;
  }, [params.onDatabaseChange]);

  useEffect(() => {
    if (!params.enabled) return;

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      const t = window.setTimeout(() => setStatus("UNCONFIGURED"), 0);
      return () => window.clearTimeout(t);
    }

    let debounceTimer: number | null = null;
    const scheduleRefresh = () => {
      setLastEventAt(new Date().toISOString());
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        callbackRef.current();
      }, 280);
    };

    const channelName = params.brandId
      ? `afiliops-brand-${params.brandId}`
      : "afiliops-postgres-realtime";
    const channel = supabase.channel(channelName);

    for (const table of BRAND_SCOPED_TABLES) {
      if (params.brandId) {
        channel.on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table,
            filter: `brand_id=eq.${params.brandId}`,
          },
          scheduleRefresh,
        );
      } else {
        channel.on(
          "postgres_changes",
          { event: "*", schema: "public", table },
          scheduleRefresh,
        );
      }
    }

    for (const table of GLOBAL_TABLES) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        scheduleRefresh,
      );
    }

    channel.subscribe((state) => {
      if (state === "SUBSCRIBED") {
        setStatus("SUBSCRIBED");
      } else if (state === "CLOSED" || state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
        setStatus("DISCONNECTED");
      } else {
        setStatus("CONNECTING");
      }
    });

    return () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      void supabase.removeChannel(channel);
    };
  }, [params.enabled, params.brandId]);

  return { status, lastEventAt };
}
