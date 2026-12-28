import { AuthPageView } from "@/components/AuthPageView";
import { isAppRole } from "@/lib/roles";

export default async function LoginPage(props: {
  searchParams: Promise<{ error?: string; role?: string }>;
}) {
  const sp = await props.searchParams;
  const initialRole = isAppRole(sp.role) ? sp.role : "owner";
  const initialError =
    sp.error === "auth_callback_failed"
      ? "Verifikasi tautan masuk gagal atau kedaluwarsa. Silakan masuk kembali."
      : null;
  return <AuthPageView mode="login" initialRole={initialRole} initialError={initialError} />;
}
