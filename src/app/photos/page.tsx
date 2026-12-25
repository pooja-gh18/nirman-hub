import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { BatchPhotosPanel } from "@/components/BatchPhotosPanel";
import { getCurrentProfileResult } from "@/lib/auth";
import { getYouthPhotosData } from "@/lib/photos";

async function PhotosContent() {
  const [data, profileRes] = await Promise.all([
    getYouthPhotosData(),
    getCurrentProfileResult(),
  ]);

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
    <AppShell pageKey="photos" language={profileRes.profile.language}>
      <BatchPhotosPanel
        batchId={data.batchId}
        batchName={data.batchName}
        userId={data.userId}
        workshop1Date={data.workshop1Date}
        canUploadAndView={data.canUploadAndView}
        photos={data.photos}
      />
    </AppShell>
  );
}

export default function PhotosPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-cream-dark" />}>
      <PhotosContent />
    </Suspense>
  );
}
