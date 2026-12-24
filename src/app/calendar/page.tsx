import { AppShell } from "@/components/AppShell";
import { CalendarView } from "@/components/CalendarView";
import { DUMMY_ACTIVITIES } from "@/lib/dummy-data";

export default function CalendarPage() {
  return (
    <AppShell title="Calendar" subtitle="Your monthly action plan">
      <CalendarView activities={DUMMY_ACTIVITIES} />
    </AppShell>
  );
}
