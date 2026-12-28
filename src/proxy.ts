import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicEnv } from "@/lib/env";
import {
  getDashboardPathForRole,
  getRoleFromDashboardPath,
  isAppRole,
} from "@/lib/roles";

const PUBLIC_PAGE_PATHS = ["/login", "/register", "/auth/callback"];
const ROLE_PORTAL_COOKIE = "afiliops_role_portal";

function isPublicPage(pathname: string): boolean {
  return PUBLIC_PAGE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const cfg = getSupabasePublicEnv();
  if (!cfg.isConfigured || !cfg.url || !cfg.anonKey) {
    if (!isPublicPage(pathname)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isPublicPage(pathname)) {
    const loginUrl = request.nextUrl.clone();
    const targetRole = getRoleFromDashboardPath(pathname);
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    if (targetRole) {
      loginUrl.searchParams.set("role", targetRole);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (user && (pathname === "/login" || pathname === "/register")) {
    const cookieRole = request.cookies.get(ROLE_PORTAL_COOKIE)?.value;
    const metaRole = user.user_metadata?.role;
    const resolvedRole = isAppRole(cookieRole)
      ? cookieRole
      : isAppRole(metaRole)
        ? metaRole
        : null;
    const dashUrl = request.nextUrl.clone();
    dashUrl.pathname = resolvedRole ? getDashboardPathForRole(resolvedRole) : "/dashboard";
    dashUrl.search = "";
    return NextResponse.redirect(dashUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
