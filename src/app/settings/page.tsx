import { AppShell } from "@/components/AppShell";
import { SettingsView } from "@/components/SettingsView";
import { DUMMY_PROFILE } from "@/lib/dummy-data";

export default function SettingsPage() {
  return (
    <AppShell title="Settings" subtitle="Account & preferences">
      <SettingsView profile={DUMMY_PROFILE} />
    </AppShell>
  );
}
