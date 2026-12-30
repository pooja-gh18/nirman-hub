import { Suspense } from "react";
import { NirmanLoader } from "@/components/NirmanLoader";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { BatchPhotosPanel } from "@/components/BatchPhotosPanel";
import { getCurrentProfileResult } from "@/lib/auth";
import { getYouthPhotosData } from "@/lib/photos";

async function PhotosContent() {
  const [profileRes, data] = await Promise.all([
    getCurrentProfileResult(),
    getYouthPhotosData(),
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
  if (
    data.configured &&
    data.authenticated &&
    profileRes.profile.approvalStatus !== "approved"
  ) {
    redirect("/pending");
  }

  return (
    <AppShell pageKey="photos" language={data.language}>
      <BatchPhotosPanel
        batchId={data.batchId}
        batchName={data.batchName}
        userId={data.userId}
        workshop1Date={data.workshop1Date}
        canUploadAndView={data.canUploadAndView}
        photos={data.photos}
        initialHasMore={data.hasMore}
        initialMyPhotoCount={data.myPhotoCount}
      />
    </AppShell>
  );
}

export default function PhotosPage() {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <PhotosContent />
    </Suspense>
  );
}
