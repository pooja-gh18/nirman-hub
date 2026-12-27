import { cookies } from "next/headers";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { NirmanLoader } from "@/components/NirmanLoader";
import { SignupView } from "@/components/SignupView";
import { hasPublicLogo } from "@/lib/assets";
import { getCurrentProfileResult, getPublicBatches } from "@/lib/auth";
import { getDeviceLanguage } from "@/lib/i18n/server";
import {
  PENDING_SIGNUP_COOKIE,
  parsePendingSignup,
} from "@/lib/signup-cookie";

async function SignupContent({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; error?: string }>;
}) {
  const [params, profileRes, batches, deviceLang, cookieStore] = await Promise.all([
    searchParams,
    getCurrentProfileResult(),
    getPublicBatches(),
    getDeviceLanguage(),
    cookies(),
  ]);

  // Admins always go straight to /admin
  if (profileRes.configured && profileRes.authenticated && profileRes.profile.role === "admin") {
    redirect("/admin");
  }

  // Existing users go straight to Home without overwriting their details
  if (profileRes.configured && profileRes.authenticated && profileRes.setupCompleted) {
    redirect("/");
  }

  const pending = parsePendingSignup(
    cookieStore.get(PENDING_SIGNUP_COOKIE)?.value
  );

  const isAuthenticatedNewUser =
    profileRes.configured && profileRes.authenticated && !profileRes.setupCompleted;

  return (
    <SignupView
      batches={batches}
      initialLanguage={
        pending?.language ??
        (isAuthenticatedNewUser ? profileRes.profile.language : deviceLang)
      }
      initialPending={pending}
      initialErrorCode={params.error ?? null}
      isAuthenticatedNewUser={isAuthenticatedNewUser}
      showNewAccountNotice={
        isAuthenticatedNewUser && params.reason === "new_account"
      }
      supabaseConfigured={profileRes.configured}
      hasLogoImage={hasPublicLogo()}
    />
  );
}

export default function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; error?: string }>;
}) {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <SignupContent searchParams={searchParams} />
    </Suspense>
  );
}
