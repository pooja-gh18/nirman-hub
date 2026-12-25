import { Suspense } from "react";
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

  return (
    <CalendarView
      activities={data.activities}
      resources={data.resources}
      todayIST={data.todayIST}
      phase={data.phase}
      workshop1Date={data.batch?.workshop1Date ?? null}
    />
  );
}

export default function CalendarPage() {
  return (
    <AppShell title="Calendar" subtitle="Your monthly action plan">
      <Suspense fallback={<div className="p-6 text-sm text-ink-muted">Loading...</div>}>
        <CalendarContent />
      </Suspense>
    </AppShell>
  );
}
