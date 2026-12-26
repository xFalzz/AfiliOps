import { AfiliOpsDashboardApp } from "@/components/AfiliOpsDashboardApp";
import { getInitialDashboardBootstrap } from "@/lib/bootstrap";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const initialData = await getInitialDashboardBootstrap();
  return <AfiliOpsDashboardApp initialData={initialData} />;
}
