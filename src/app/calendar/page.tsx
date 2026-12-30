import { Suspense } from "react";
import { NirmanLoader } from "@/components/NirmanLoader";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CalendarView } from "@/components/CalendarView";
import { getUserJourneyData } from "@/lib/journey-data";

async function CalendarContent() {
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
    <AppShell pageKey="calendar" language={data.profile.language}>
      <CalendarView
        activities={data.activities}
        resources={data.resources}
        sections={data.sections}
        todayIST={data.todayIST}
        phase={data.phase}
        workshop1Date={data.batch?.workshop1Date ?? null}
      />
    </AppShell>
  );
}

export default function CalendarPage() {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <CalendarContent />
    </Suspense>
  );
}
