const RAW_DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URL?.trim() || "";

function normalizeBaseUrl(raw: string): string {
  if (!raw) return "";
  const withoutTrailingSlash = raw.replace(/\/+$/, "");
  if (
    withoutTrailingSlash.startsWith("http://") ||
    withoutTrailingSlash.startsWith("https://")
  ) {
    return withoutTrailingSlash;
  }
  return "";
}

// Empty base defaults to same-origin relative routes; set NEXT_PUBLIC_DASHBOARD_URL for split hosting.
export const DASHBOARD_URL = normalizeBaseUrl(RAW_DASHBOARD_URL);
export const DASHBOARD_LOGIN_URL = DASHBOARD_URL ? `${DASHBOARD_URL}/login` : "/login";
export const DASHBOARD_REGISTER_URL = DASHBOARD_URL ? `${DASHBOARD_URL}/register` : "/register";

export function buildDashboardRegisterUrl(intent?: "business" | "creator"): string {
  if (!intent) return DASHBOARD_REGISTER_URL;
  return `${DASHBOARD_REGISTER_URL}?intent=${intent}`;
}
