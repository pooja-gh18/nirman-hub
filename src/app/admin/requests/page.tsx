import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminRequestsView } from "@/components/AdminRequestsView";
import { AdminShell } from "@/components/AdminShell";
import { NirmanLoader } from "@/components/NirmanLoader";
import { getAdminApprovalRequestsData } from "@/lib/admin-data";

async function AdminRequestsContent() {
  const data = await getAdminApprovalRequestsData();

  if (data.configured && !data.authenticated) {
    redirect("/login");
  }
  if (data.configured && data.authenticated && !data.isAdmin) {
    redirect("/");
  }

  const pendingCount = data.requests.filter(
    (r) => r.approvalStatus === "pending"
  ).length;

  return (
    <AdminShell activeTab="requests" pendingCount={pendingCount}>
      <AdminRequestsView requests={data.requests} />
    </AdminShell>
  );
}

export default function AdminRequestsPage() {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <AdminRequestsContent />
    </Suspense>
  );
}
