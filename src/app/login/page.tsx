import { Suspense } from "react";
import { LoginView } from "@/components/LoginView";
import { hasPublicLogo } from "@/lib/assets";
import { isSupabaseConfigured } from "@/lib/supabase/config";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <LoginView
      supabaseConfigured={isSupabaseConfigured()}
      errorCode={params.error ?? null}
      hasLogoImage={hasPublicLogo()}
    />
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-cream-dark" />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
