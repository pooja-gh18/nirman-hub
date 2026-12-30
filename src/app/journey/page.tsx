import { Suspense } from "react";
import { NirmanLoader } from "@/components/NirmanLoader";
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
  if (
    data.configured &&
    data.authenticated &&
    data.profile.approvalStatus !== "approved"
  ) {
    redirect("/pending");
  }

  return (
    <AppShell pageKey="journey" language={data.profile.language} fullBleed={true}>
      <JourneyView
        months={data.journeyMonths}
        preworkshopSummary={data.preworkshopSummary}
        letter={data.letter}
        todayIST={data.todayIST}
      />
    </AppShell>
  );
}

export default function JourneyPage() {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <JourneyContent />
    </Suspense>
  );
}
