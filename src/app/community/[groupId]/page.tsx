import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CommunityChatView } from "@/components/CommunityChatView";
import { getGroupChatData } from "@/lib/community";

async function GroupChatContent({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;
  const data = await getGroupChatData(groupId);

  if (data.configured && !data.authenticated) {
    redirect("/login");
  }
  if (data.configured && data.authenticated && data.isAdmin) {
    redirect("/admin");
  }
  if (data.configured && data.authenticated && !data.setupCompleted) {
    redirect("/setup");
  }
  if (!data.group) {
    redirect("/community");
  }

  return (
    <AppShell showHeader={false} hideBottomNav={true} language={data.language}>
      <CommunityChatView
        group={data.group}
        userId={data.userId}
        initialMembers={data.members}
        availableBatchmates={data.availableBatchmates}
        initialMessages={data.messages}
      />
    </AppShell>
  );
}

export default function GroupChatPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-cream-dark" />}>
      <GroupChatContent params={params} />
    </Suspense>
  );
}
