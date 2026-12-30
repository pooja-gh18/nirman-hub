import { Suspense } from "react";
import { NirmanLoader } from "@/components/NirmanLoader";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CommunityChatView } from "@/components/CommunityChatView";
import { CommunityListView } from "@/components/CommunityListView";
import { getCurrentProfileResult } from "@/lib/auth";
import { getCommunityOverview, getGroupChatData } from "@/lib/community";

async function GroupChatContent({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;
  const [profileRes, data, overview] = await Promise.all([
    getCurrentProfileResult(),
    getGroupChatData(groupId),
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
  if (!data.group) {
    redirect("/community");
  }

  return (
    <AppShell showHeader={false} hideBottomNav={true} language={data.language} fullBleed={true}>
      <div className="lg:grid lg:grid-cols-[340px_minmax(0,1fr)] h-dvh overflow-hidden">
        <aside className="hidden lg:block h-dvh overflow-y-auto border-r border-line bg-cream/60">
          <CommunityListView
            groups={overview.groups}
            batchmates={overview.batchmates}
            activeGroupId={data.group.id}
            compact={true}
          />
        </aside>

        <div className="min-w-0 h-dvh overflow-hidden">
          <CommunityChatView
            group={data.group}
            userId={data.userId}
            initialMembers={data.members}
            availableBatchmates={data.availableBatchmates}
            initialMessages={data.messages}
            initialHasMore={data.hasMoreMessages}
          />
        </div>
      </div>
    </AppShell>
  );
}

export default function GroupChatPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  return (
    <Suspense fallback={<NirmanLoader fullScreen />}>
      <GroupChatContent params={params} />
    </Suspense>
  );
}
