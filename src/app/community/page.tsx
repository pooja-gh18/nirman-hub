import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ComingSoonView } from "@/components/ComingSoonView";
import { getCurrentProfileResult } from "@/lib/auth";

async function CommunityContent() {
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

  return (
    <AppShell pageKey="community" backHref="/" language={result.profile.language}>
      <ComingSoonView />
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
