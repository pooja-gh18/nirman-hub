import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ComingSoonView } from "@/components/ComingSoonView";
import { getCurrentProfileResult } from "@/lib/auth";

async function PhotosContent() {
  const result = await getCurrentProfileResult();

  if (result.configured && !result.authenticated) {
    redirect("/login");
  }
  if (result.configured && result.authenticated && result.profile.role === "admin") {
    redirect("/admin");
  }
  if (result.configured && result.authenticated && !result.setupCompleted) {
    redirect("/setup");
  }

  return <ComingSoonView variant="photos" />;
}

export default function PhotosPage() {
  return (
    <AppShell title="Photo Memories" subtitle="Coming soon">
      <Suspense fallback={<div className="p-6 text-sm text-ink-muted">Loading...</div>}>
        <PhotosContent />
      </Suspense>
    </AppShell>
  );
}
