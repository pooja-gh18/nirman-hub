import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOutAction } from "@/app/actions/auth";
import { ClockIcon, LockIcon, LogoutIcon } from "@/components/Icons";
import { NirmanLoader } from "@/components/NirmanLoader";
import { NirmanLogo } from "@/components/NirmanLogo";
import { hasPublicLogo } from "@/lib/assets";
import { getCurrentProfileResult } from "@/lib/auth";
import { getTranslations } from "@/lib/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/config";

async function PendingContent() {
  const configured = isSupabaseConfigured();
  const profileRes = await getCurrentProfileResult();

  if (configured && !profileRes.authenticated) {
    redirect("/login");
  }
  if (configured && profileRes.authenticated && profileRes.profile.role === "admin") {
    redirect("/admin");
  }
  if (configured && profileRes.authenticated && !profileRes.setupCompleted) {
    redirect("/signup");
  }
  if (
    configured &&
    profileRes.authenticated &&
    profileRes.profile.approvalStatus === "approved"
  ) {
    redirect("/");
  }

  const isRejected = profileRes.profile.approvalStatus === "rejected";
  const t = getTranslations(profileRes.profile.language);

  return (
    <div className="min-h-dvh w-full bg-cream-dark flex items-center justify-center px-5 py-10">
      <div className="nirman-surface w-full max-w-md rounded-3xl border border-line bg-card p-7 shadow-[0_10px_30px_rgba(107,74,50,0.1)] text-center space-y-5">
        <div className="flex justify-center">
          <NirmanLogo hasLogoImage={hasPublicLogo()} variant="plain" size="lg" />
        </div>

        <div className="flex justify-center">
          <span
            className={`inline-flex h-14 w-14 items-center justify-center rounded-full border ${
              isRejected
                ? "bg-pending-soft border-pending/40 text-pending"
                : "bg-leaf-pale border-leaf-light text-leaf-dark"
            }`}
          >
            {isRejected ? (
              <LockIcon className="h-7 w-7" />
            ) : (
              <ClockIcon className="h-7 w-7" />
            )}
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="font-serif text-2xl font-bold text-mud">
            {isRejected ? t.approval.rejectedTitle : t.approval.pendingTitle}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            {isRejected ? t.approval.rejectedBody : t.approval.pendingBody}
          </p>
        </div>

        <form action={signOutAction} className="pt-2">
          <button
            type="submit"
            className="tap-scale w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-leaf hover:bg-leaf-dark px-4 py-3.5 text-sm font-bold text-cream cursor-pointer"
          >
            <LogoutIcon className="h-4.5 w-4.5" />
            {t.common.logout}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function PendingPage() {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <PendingContent />
    </Suspense>
  );
}
