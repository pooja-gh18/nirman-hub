import { Suspense } from "react";
import { NirmanLoader } from "@/components/NirmanLoader";
import { LoginView } from "@/components/LoginView";
import { hasPublicLogo } from "@/lib/assets";
import { getDeviceLanguage } from "@/lib/i18n/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [params, language] = await Promise.all([
    searchParams,
    getDeviceLanguage(),
  ]);
  return (
    <LoginView
      supabaseConfigured={isSupabaseConfigured()}
      errorCode={params.error ?? null}
      hasLogoImage={hasPublicLogo()}
      language={language}
    />
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
