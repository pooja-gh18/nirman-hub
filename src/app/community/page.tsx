import { Suspense } from "react";
import { NirmanLoader } from "@/components/NirmanLoader";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CommunityListView } from "@/components/CommunityListView";
import { CommunityIcon } from "@/components/Icons";
import { getCurrentProfileResult } from "@/lib/auth";
import { getCommunityOverview } from "@/lib/community";
import { getTranslations } from "@/lib/i18n";

async function CommunityContent() {
  const [profileRes, data] = await Promise.all([
    getCurrentProfileResult(),
    getCommunityOverview(),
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

  const t = getTranslations(data.language);

  return (
    <AppShell pageKey="community" backHref="/" language={data.language} fullBleed={true}>
      <div className="lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:min-h-[calc(100dvh-61px)]">
        <div className="lg:border-r lg:border-line lg:overflow-y-auto">
          <CommunityListView
            groups={data.groups}
            batchmates={data.batchmates}
            compact={false}
          />
        </div>

        <div className="hidden lg:flex flex-col items-center justify-center p-10 text-center text-ink-muted">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-3xl bg-leaf-pale text-leaf-dark mb-4">
            <CommunityIcon className="h-8 w-8" />
          </span>
          <p className="font-serif text-lg font-bold text-mud">
            {t.community.heading}
          </p>
          <p className="mt-1 text-sm max-w-sm">
            {t.community.body}
          </p>
        </div>
      </div>
    </AppShell>
  );
}

export default function CommunityPage() {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <CommunityContent />
    </Suspense>
  );
}
