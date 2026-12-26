import { Suspense } from "react";
import { NirmanLoader } from "@/components/NirmanLoader";
import { redirect } from "next/navigation";
import { SignupView } from "@/components/SignupView";
import { hasPublicLogo } from "@/lib/assets";
import { getCurrentProfileResult, getPublicBatches } from "@/lib/auth";
import { getDeviceLanguage } from "@/lib/i18n/server";

async function SignupContent({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const [params, profileRes, batches, deviceLang] = await Promise.all([
    searchParams,
    getCurrentProfileResult(),
    getPublicBatches(),
    getDeviceLanguage(),
  ]);

  // Admins always go straight to /admin
  if (profileRes.configured && profileRes.authenticated && profileRes.profile.role === "admin") {
    redirect("/admin");
  }

  // Existing users go straight to Home without overwriting their details
  if (profileRes.configured && profileRes.authenticated && profileRes.setupCompleted) {
    redirect("/");
  }

  const isAuthenticatedNewUser =
    profileRes.configured && profileRes.authenticated && !profileRes.setupCompleted;

  return (
    <SignupView
      batches={batches}
      initialLanguage={
        isAuthenticatedNewUser ? profileRes.profile.language : deviceLang
      }
      isAuthenticatedNewUser={isAuthenticatedNewUser}
      showNewAccountNotice={
        isAuthenticatedNewUser && params.reason === "new_account"
      }
      userName={isAuthenticatedNewUser ? profileRes.profile.name : undefined}
      supabaseConfigured={profileRes.configured}
      hasLogoImage={hasPublicLogo()}
    />
  );
}

export default function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <SignupContent searchParams={searchParams} />
    </Suspense>
  );
}
