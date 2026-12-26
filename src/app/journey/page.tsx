import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { JourneyView } from "@/components/JourneyView";
import { getUserJourneyData } from "@/lib/journey-data";

async function JourneyContent() {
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

  return (
    <AppShell pageKey="journey" language={data.profile.language} fullBleed={true}>
      <JourneyView
        months={data.journeyMonths}
        preworkshopSummary={data.preworkshopSummary}
        letter={data.letter}
      />
    </AppShell>
  );
}

export default function JourneyPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-cream-dark" />}>
      <JourneyContent />
    </Suspense>
  );
}
