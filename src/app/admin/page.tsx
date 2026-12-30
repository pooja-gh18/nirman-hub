import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminView } from "@/components/AdminView";
import { NirmanLoader } from "@/components/NirmanLoader";
import { getAdminDashboardData, getAdminPendingRequestsCount } from "@/lib/admin-data";

async function AdminContent({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string }>;
}) {
  const params = await searchParams;
  const [data, pendingCount] = await Promise.all([
    getAdminDashboardData(params.batch ?? null),
    getAdminPendingRequestsCount(),
  ]);

  if (data.configured && !data.authenticated) {
    redirect("/login");
  }
  if (!data.isAdmin) {
    redirect("/");
  }

  return (
    <AdminShell pendingCount={pendingCount}>
      <AdminView
        sections={data.sections}
        batches={data.batches}
        selectedBatchId={data.selectedBatchId}
        preworkshopItems={data.preworkshopItems}
        youthProgress={data.youthProgress}
        monthlyMeetings={data.monthlyMeetings}
        batchPhotos={data.batchPhotos}
        reportedMessages={data.reportedMessages}
        adminUserId={data.adminUserId}
        todayIST={data.todayIST}
        resources={data.resources}
      />
    </AdminShell>
  );
}

export default function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string }>;
}) {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <AdminContent searchParams={searchParams} />
    </Suspense>
  );
}
