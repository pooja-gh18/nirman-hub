import { AppShell } from "@/components/AppShell";
import { JourneyView } from "@/components/JourneyView";
import {
  DUMMY_JOURNEY_MONTHS,
  DUMMY_PREWORKSHOP_SUMMARY,
} from "@/lib/dummy-data";

export default function JourneyPage() {
  return (
    <AppShell
      title="Your Journey"
      subtitle="Pre-workshop → 1.0 → 12 Months → 2.0"
    >
      <JourneyView
        months={DUMMY_JOURNEY_MONTHS}
        preworkshopSummary={DUMMY_PREWORKSHOP_SUMMARY}
      />
    </AppShell>
  );
}
