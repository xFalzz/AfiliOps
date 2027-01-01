const RAW_DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URL?.trim() || "http://localhost:3000";

function normalizeBaseUrl(raw: string): string {
  const withoutTrailingSlash = raw.replace(/\/+$/, "");
  if (
    withoutTrailingSlash.startsWith("http://") ||
    withoutTrailingSlash.startsWith("https://")
  ) {
    return withoutTrailingSlash;
  }
  return "http://localhost:3000";
}

export const DASHBOARD_URL = normalizeBaseUrl(RAW_DASHBOARD_URL);
export const DASHBOARD_LOGIN_URL = `${DASHBOARD_URL}/login`;
export const DASHBOARD_REGISTER_URL = `${DASHBOARD_URL}/register`;

export function buildDashboardRegisterUrl(intent?: "business" | "creator"): string {
  if (!intent) return DASHBOARD_REGISTER_URL;
  return `${DASHBOARD_REGISTER_URL}?intent=${intent}`;
}
