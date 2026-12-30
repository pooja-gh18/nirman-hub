import { Suspense } from "react";
import { NirmanLoader } from "@/components/NirmanLoader";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { HomeView } from "@/components/HomeView";
import { hasPublicLogo } from "@/lib/assets";
import { getUserJourneyData } from "@/lib/journey-data";
import { getUserNotificationsData } from "@/lib/notifications";

async function HomeContent() {
  const [data, notifData] = await Promise.all([
    getUserJourneyData(),
    getUserNotificationsData(),
  ]);

  if (data.configured && !data.authenticated) {
    redirect("/login");
  }
  if (data.configured && data.authenticated && data.profile.role === "admin") {
    redirect("/admin");
  }
  if (data.configured && data.authenticated && !data.setupCompleted) {
    redirect("/setup");
  }
  if (
    data.configured &&
    data.authenticated &&
    data.profile.approvalStatus !== "approved"
  ) {
    redirect("/pending");
  }

  const nextActivity =
    data.activities.find((item) => item.status === "pending") ?? null;

  return (
    <AppShell showHeader={false} language={data.profile.language}>
      <HomeView
        profile={data.profile}
        avatarUrl={data.avatarUrl}
        bannerUrl={data.bannerUrl}
        stats={data.stats}
        nextActivity={nextActivity}
        isDemoData={!data.configured}
        phase={data.phase}
        letter={data.letter}
        hasLogoImage={hasPublicLogo()}
        unreadNotificationsCount={notifData.unreadCount}
      />
    </AppShell>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <HomeContent />
    </Suspense>
  );
}
