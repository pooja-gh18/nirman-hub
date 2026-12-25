import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminView } from "@/components/AdminView";
import { AppShell } from "@/components/AppShell";
import { getAdminDashboardData } from "@/lib/admin-data";

async function AdminContent({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string }>;
}) {
  const params = await searchParams;
  const data = await getAdminDashboardData(params.batch ?? null);

  if (data.configured && !data.authenticated) {
    redirect("/login");
  }
  if (!data.isAdmin) {
    redirect("/");
  }

  return (
    <AdminView
      batches={data.batches}
      selectedBatchId={data.selectedBatchId}
      preworkshopItems={data.preworkshopItems}
      youthProgress={data.youthProgress}
      resources={data.resources}
    />
  );
}

export default function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string }>;
}) {
  return (
    <AppShell
      title="Admin"
      subtitle="Batches, pre-workshop & progress"
      backHref="/settings"
    >
      <Suspense fallback={<div className="p-6 text-sm text-ink-muted">Loading...</div>}>
        <AdminContent searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}
