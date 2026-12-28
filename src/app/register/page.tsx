import { AuthPageView } from "@/components/AuthPageView";
import { isAppRole } from "@/lib/roles";

export default async function RegisterPage(props: {
  searchParams: Promise<{ role?: string }>;
}) {
  const sp = await props.searchParams;
  const initialRole = isAppRole(sp.role) ? sp.role : "kreator";
  return <AuthPageView mode="register" initialRole={initialRole} />;
}
