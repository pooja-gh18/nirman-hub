import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { BatchPhotosPanel } from "@/components/BatchPhotosPanel";
import { getYouthPhotosData } from "@/lib/photos";

async function PhotosContent() {
  const data = await getYouthPhotosData();

  if (data.configured && !data.authenticated) {
    redirect("/login");
  }
  if (data.configured && data.authenticated && data.isAdmin) {
    redirect("/admin");
  }
  if (data.configured && data.authenticated && !data.setupCompleted) {
    redirect("/setup");
  }

  return (
    <BatchPhotosPanel
      batchId={data.batchId}
      batchName={data.batchName}
      userId={data.userId}
      workshop1Date={data.workshop1Date}
      canUploadAndView={data.canUploadAndView}
      photos={data.photos}
    />
  );
}

export default function PhotosPage() {
  return (
    <AppShell title="Photo Memories" subtitle="Batch gallery">
      <Suspense fallback={<div className="p-6 text-sm text-ink-muted">Loading...</div>}>
        <PhotosContent />
      </Suspense>
    </AppShell>
  );
}
