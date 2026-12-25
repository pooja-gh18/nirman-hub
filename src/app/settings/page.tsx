import { Suspense } from "react";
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

  return (
    <SettingsView
      profile={result.profile}
      avatarUrl={result.avatarUrl}
      bannerUrl={result.bannerUrl}
      supabaseConfigured={result.configured}
    />
  );
}

export default function SettingsPage() {
  return (
    <AppShell title="Settings" subtitle="Account & preferences">
      <Suspense fallback={<div className="p-6 text-sm text-ink-muted">Loading...</div>}>
        <SettingsContent />
      </Suspense>
    </AppShell>
  );
}
