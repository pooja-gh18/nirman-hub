import { AppShell } from "@/components/AppShell";
import { ComingSoonView } from "@/components/ComingSoonView";

export default function CommunityPage() {
  return (
    <AppShell title="Community" subtitle="Coming soon" backHref="/">
      <ComingSoonView variant="community" />
    </AppShell>
  );
}
