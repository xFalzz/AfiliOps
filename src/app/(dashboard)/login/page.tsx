import { AuthPageView } from "@/components/AuthPageView";

export default async function LoginPage(props: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await props.searchParams;
  const initialError =
    sp.error === "auth_callback_failed"
      ? "Verifikasi tautan masuk gagal atau kedaluwarsa. Silakan masuk kembali."
      : null;
  return <AuthPageView mode="login" initialError={initialError} />;
}
