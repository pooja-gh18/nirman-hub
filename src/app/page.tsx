import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { HomeView } from "@/components/HomeView";
import { hasPublicLogo } from "@/lib/assets";
import { getUserJourneyData } from "@/lib/journey-data";

async function HomeContent() {
  const data = await getUserJourneyData();

  if (data.configured && !data.authenticated) {
    redirect("/login");
  }
  if (data.configured && data.authenticated && data.profile.role === "admin") {
    redirect("/admin");
  }
  if (data.configured && data.authenticated && !data.setupCompleted) {
    redirect("/setup");
  }

  const nextActivity =
    data.activities.find((item) => item.status === "pending") ?? null;

  return (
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
    />
  );
}

export default function HomePage() {
  return (
    <AppShell showHeader={false}>
      <Suspense fallback={<div className="p-6 text-sm text-ink-muted">Loading...</div>}>
        <HomeContent />
      </Suspense>
    </AppShell>
  );
}
