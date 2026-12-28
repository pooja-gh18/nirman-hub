import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminResourcesView } from "@/components/AdminResourcesView";
import { AdminShell } from "@/components/AdminShell";
import { NirmanLoader } from "@/components/NirmanLoader";
import { getAdminResourcesData } from "@/lib/admin-resources";

async function AdminResourcesContent() {
  const data = await getAdminResourcesData();

  if (data.configured && !data.authenticated) {
    redirect("/login");
  }
  if (!data.isAdmin) {
    redirect("/");
  }

  return (
    <AdminResourcesView
      sections={data.sections}
      items={data.items}
      loadError={data.loadError ?? null}
    />
  );
}

export default function AdminResourcesPage() {
  return (
    <AdminShell activeTab="resources">
      <Suspense fallback={<NirmanLoader />}>
        <AdminResourcesContent />
      </Suspense>
    </AdminShell>
  );
}
