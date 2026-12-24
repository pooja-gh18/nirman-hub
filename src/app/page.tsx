import { AppShell } from "@/components/AppShell";
import { HomeView } from "@/components/HomeView";
import {
  DUMMY_ACTIVITIES,
  DUMMY_PROFILE,
  getDummyHomeStats,
} from "@/lib/dummy-data";

export default function HomePage() {
  const stats = getDummyHomeStats(DUMMY_ACTIVITIES);
  const nextActivity =
    DUMMY_ACTIVITIES.find((item) => item.status === "pending") ?? null;

  return (
    <AppShell showHeader={false}>
      <HomeView
        profile={DUMMY_PROFILE}
        stats={stats}
        nextActivity={nextActivity}
      />
    </AppShell>
  );
}
