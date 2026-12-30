import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { NirmanLoader } from "@/components/NirmanLoader";
import { NotificationsView } from "@/components/NotificationsView";
import { getCurrentProfileResult } from "@/lib/auth";
import { getUserNotificationsData } from "@/lib/notifications";
import { isSupabaseConfigured } from "@/lib/supabase/config";

async function NotificationsContent() {
  const configured = isSupabaseConfigured();
  const [profileRes, notifData] = await Promise.all([
    getCurrentProfileResult(),
    getUserNotificationsData(50),
  ]);

  if (configured && !profileRes.authenticated) {
    redirect("/login");
  }
  if (configured && profileRes.authenticated && profileRes.profile.role === "admin") {
    redirect("/admin");
  }
  if (configured && profileRes.authenticated && !profileRes.setupCompleted) {
    redirect("/setup");
  }
  if (
    configured &&
    profileRes.authenticated &&
    profileRes.profile.approvalStatus !== "approved"
  ) {
    redirect("/pending");
  }

  return (
    <AppShell
      pageKey="notifications"
      backHref="/"
      language={profileRes.profile.language}
    >
      <NotificationsView
        items={notifData.items}
        loadError={notifData.error ?? null}
        isDemoData={!configured}
      />
    </AppShell>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <NotificationsContent />
    </Suspense>
  );
}
