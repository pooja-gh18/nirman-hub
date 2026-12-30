import { Suspense } from "react";
import { NirmanLoader } from "@/components/NirmanLoader";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { SettingsView } from "@/components/SettingsView";
import { getCurrentProfileResult } from "@/lib/auth";

async function SettingsContent() {
  const result = await getCurrentProfileResult();

  if (result.configured && !result.authenticated) {
    redirect("/login");
  }
  if (result.configured && result.authenticated && result.profile.role === "admin") {
    redirect("/admin");
  }
  if (result.configured && result.authenticated && !result.setupCompleted) {
    redirect("/setup");
  }
  if (
    result.configured &&
    result.authenticated &&
    result.profile.approvalStatus !== "approved"
  ) {
    redirect("/pending");
  }

  return (
    <AppShell pageKey="settings" language={result.profile.language}>
      <SettingsView
        profile={result.profile}
        avatarUrl={result.avatarUrl}
        bannerUrl={result.bannerUrl}
        supabaseConfigured={result.configured}
      />
    </AppShell>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <SettingsContent />
    </Suspense>
  );
}
