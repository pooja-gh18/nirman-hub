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
    <JourneyView
      months={data.journeyMonths}
      preworkshopSummary={data.preworkshopSummary}
      letter={data.letter}
    />
  );
}

export default function JourneyPage() {
  return (
    <AppShell
      title="Your Journey"
      subtitle="Pre-workshop → 1.0 → 12 Months → 2.0"
    >
      <Suspense fallback={<div className="p-6 text-sm text-ink-muted">Loading...</div>}>
        <JourneyContent />
      </Suspense>
    </AppShell>
  );
}
