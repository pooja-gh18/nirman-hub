import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CommunityListView } from "@/components/CommunityListView";
import { getCommunityOverview } from "@/lib/community";

async function CommunityContent() {
  const data = await getCommunityOverview();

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
    <AppShell pageKey="community" backHref="/" language={data.language}>
      <CommunityListView groups={data.groups} batchmates={data.batchmates} />
    </AppShell>
  );
}

export default function CommunityPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-cream-dark" />}>
      <CommunityContent />
    </Suspense>
  );
}
