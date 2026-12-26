import { AfiliOpsDashboardApp } from "@/components/AfiliOpsDashboardApp";
import { getInitialDashboardBootstrap } from "@/lib/bootstrap";
import { parseAppRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const [initialData, params] = await Promise.all([
    getInitialDashboardBootstrap(),
    searchParams,
  ]);
  const initialRole = parseAppRole(params.role, "creator");
  return <AfiliOpsDashboardApp initialData={initialData} initialRole={initialRole} />;
}
