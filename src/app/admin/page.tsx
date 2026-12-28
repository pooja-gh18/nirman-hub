import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AdminView } from "@/components/AdminView";
import { NirmanLoader } from "@/components/NirmanLoader";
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
  );
}

export default function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string }>;
}) {
  return (
    <AdminShell>
      <Suspense fallback={<NirmanLoader />}>
        <AdminContent searchParams={searchParams} />
      </Suspense>
    </AdminShell>
  );
}
