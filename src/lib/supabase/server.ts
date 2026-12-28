import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getOrSyncUserProfile } from "@/db/rbac-repository";
import { getSupabasePublicEnv } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import { ROLE_META, type AppRole } from "@/lib/roles";

export const ROLE_PORTAL_COOKIE = "afiliops_role_portal";

export interface AuthenticatedActor {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: AppRole;
  readonly creatorHandle: string | null;
}

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const cfg = getSupabasePublicEnv();
  if (!cfg.isConfigured || !cfg.url || !cfg.anonKey) {
    return null;
  }

  const cookieStore = await cookies();
  return createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies during render; proxy.ts handles refresh.
        }
      },
    },
  });
}

async function resolveVerifiedActor(user: User): Promise<AuthenticatedActor> {
  const metaName =
    typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name.trim()
      : typeof user.user_metadata?.name === "string" && user.user_metadata.name.trim()
        ? user.user_metadata.name.trim()
        : null;
  const email = user.email ?? "user@afiliops";
  const fallbackName = metaName ?? email.split("@")[0] ?? email;
  const metaHandle =
    typeof user.user_metadata?.creator_handle === "string"
      ? user.user_metadata.creator_handle
      : null;

  const profile = await getOrSyncUserProfile({
    id: user.id,
    email,
    fallbackName,
    metadataRole: user.user_metadata?.role,
    metadataHandle: metaHandle,
  });

  return {
    id: profile.id,
    email: profile.email,
    displayName: profile.fullName,
    role: profile.role,
    creatorHandle: profile.creatorHandle,
  };
}

export async function getAuthenticatedActor(): Promise<{
  readonly actor: AuthenticatedActor | null;
  readonly supabaseConfigured: boolean;
  readonly supabase: SupabaseClient | null;
}> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { actor: null, supabaseConfigured: false, supabase: null };
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { actor: null, supabaseConfigured: true, supabase };
  }
  const actor = await resolveVerifiedActor(data.user);
  return {
    actor,
    supabaseConfigured: true,
    supabase,
  };
}

export async function requireAuthenticatedActor(): Promise<{
  readonly actor: AuthenticatedActor;
  readonly supabase: SupabaseClient;
}> {
  const res = await getAuthenticatedActor();
  if (!res.supabaseConfigured || !res.supabase) {
    throw new ApiError(
      503,
      "AUTH_SERVICE_UNAVAILABLE",
      "Layanan autentikasi belum tersedia. Periksa konfigurasi server.",
    );
  }
  if (!res.actor) {
    throw new ApiError(
      401,
      "UNAUTHORIZED",
      "Sesi masuk tidak ditemukan atau telah berakhir. Silakan masuk kembali.",
    );
  }
  return { actor: res.actor, supabase: res.supabase };
}

export async function requireAuthenticatedRole(
  allowedRoles: readonly AppRole[],
): Promise<{
  readonly actor: AuthenticatedActor;
  readonly supabase: SupabaseClient;
}> {
  const ctx = await requireAuthenticatedActor();
  if (!allowedRoles.includes(ctx.actor.role)) {
    const allowedLabels = allowedRoles.map((r) => ROLE_META[r].label).join(" / ");
    throw new ApiError(
      403,
      "FORBIDDEN_ROLE",
      `Akses ditolak. Fitur ini khusus untuk peran ${allowedLabels} (akun Anda: ${ROLE_META[ctx.actor.role].label}).`,
    );
  }
  return ctx;
}
