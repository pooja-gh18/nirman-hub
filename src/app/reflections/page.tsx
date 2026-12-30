import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { MyReflectionsView } from "@/components/MyReflectionsView";
import { NirmanLoader } from "@/components/NirmanLoader";
import { getCurrentProfileResult } from "@/lib/auth";
import { getMyReflectionsData } from "@/lib/reflections";

async function MyReflectionsContent() {
  const [profileRes, data] = await Promise.all([
    getCurrentProfileResult(),
    getMyReflectionsData(),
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
    <AppShell showHeader={false} language={data.language}>
      <MyReflectionsView items={data.items} />
    </AppShell>
  );
}

export default function ReflectionsPage() {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <MyReflectionsContent />
    </Suspense>
  );
}
