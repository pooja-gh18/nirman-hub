import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminResourcesView } from "@/components/AdminResourcesView";
import { AdminShell } from "@/components/AdminShell";
import { NirmanLoader } from "@/components/NirmanLoader";
import { getAdminPendingRequestsCount } from "@/lib/admin-data";
import { getAdminResourcesData } from "@/lib/admin-resources";

async function AdminResourcesContent() {
  const [data, pendingCount] = await Promise.all([
    getAdminResourcesData(),
    getAdminPendingRequestsCount(),
  ]);

  if (data.configured && !data.authenticated) {
    redirect("/login");
  }
  if (!data.isAdmin) {
    redirect("/");
  }

  return (
    <AdminShell activeTab="resources" pendingCount={pendingCount}>
      <AdminResourcesView
        sections={data.sections}
        items={data.items}
        loadError={data.loadError ?? null}
      />
    </AdminShell>
  );
}

export default function AdminResourcesPage() {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <AdminResourcesContent />
    </Suspense>
  );
}
