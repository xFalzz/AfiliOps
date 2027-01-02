import { AuthPageView } from "@/components/AuthPageView";

interface RegisterPageProps {
  readonly searchParams: Promise<{ intent?: string }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const initialIntent =
    params.intent === "creator" || params.intent === "business"
      ? params.intent
      : undefined;
  return <AuthPageView mode="register" initialIntent={initialIntent} />;
}
