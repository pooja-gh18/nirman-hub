import { Suspense } from "react";
import { SetupView } from "@/components/SetupView";
import { getBatches, getCurrentProfileResult } from "@/lib/auth";
import { redirect } from "next/navigation";

async function SetupContent() {
  const [{ configured, authenticated, profile }, batches] = await Promise.all([
    getCurrentProfileResult(),
    getBatches(),
  ]);

  if (configured && !authenticated) {
    redirect("/login");
  }

  return (
    <SetupView
      batches={batches}
      initialPhone={profile.phone || "+91 "}
      initialBatchId={profile.batchId || batches[0]?.id}
      initialLanguage={profile.language}
      userName={authenticated ? profile.name : undefined}
      supabaseConfigured={configured}
    />
  );
}

export default function SetupPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-cream-dark" />}>
      <SetupContent />
    </Suspense>
  );
}
