import { AppShell } from "@/components/AppShell";
import { ComingSoonView } from "@/components/ComingSoonView";

export default function PhotosPage() {
  return (
    <AppShell title="Photo Memories" subtitle="Coming soon">
      <ComingSoonView variant="photos" />
    </AppShell>
  );
}
