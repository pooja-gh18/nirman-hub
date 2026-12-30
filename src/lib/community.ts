import { cache } from "react";
import { io } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type {
  AdminReportedMessage,
  BatchmateProfile,
  CommunityGroupSummary,
  CommunityMessage,
  LanguageCode,
} from "@/types/nirman";

export const COMMUNITY_MESSAGES_PAGE_SIZE = 40;

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NY";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const resolveBatchmatesWithAvatars = cache(
  async (): Promise<BatchmateProfile[]> => {
    const supabase = await createClient();
    const { data: rows } = await supabase.rpc("get_batchmates");
    const list = (rows ?? []) as {
      user_id: string;
      full_name: string;
      avatar_url: string | null;
      avatar_path: string | null;
      purpose?: string | null;
    }[];

    const customPaths = list
      .map((r) => r.avatar_path)
      .filter((p): p is string => Boolean(p));

    const signedMap = new Map<string, string>();
    if (customPaths.length > 0) {
      const { data: signed } = await supabase.storage
        .from("profile-media")
        .createSignedUrls(customPaths, 3600);
      for (const s of signed ?? []) {
        if (s.path && s.signedUrl) {
          signedMap.set(s.path, s.signedUrl);
        }
      }
    }

    return list.map((r) => ({
      userId: r.user_id,
      fullName: r.full_name || "Nirman Youth",
      avatarUrl: (r.avatar_path && signedMap.get(r.avatar_path)) || r.avatar_url || null,
      initials: makeInitials(r.full_name || "NY"),
      purpose: r.purpose?.trim() || null,
    }));
  }
);

export interface CommunityOverviewData {
  configured: boolean;
  authenticated: boolean;
  setupCompleted: boolean;
  isAdmin: boolean;
  language: LanguageCode;
  userId: string;
  batchmates: BatchmateProfile[];
  groups: CommunityGroupSummary[];
}

export async function getCommunityOverview(): Promise<CommunityOverviewData> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      authenticated: false,
      setupCompleted: true,
      isAdmin: false,
      language: "en",
      userId: "",
      batchmates: [],
      groups: [],
    };
  }

  await io();
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return {
      configured: true,
      authenticated: false,
      setupCompleted: false,
      isAdmin: false,
      language: "en",
      userId: "",
      batchmates: [],
      groups: [],
    };
  }

  if (profileRes.profile.role === "admin") {
    return {
      configured: true,
      authenticated: true,
      setupCompleted: true,
      isAdmin: true,
      language: profileRes.profile.language,
      userId: profileRes.profile.id,
      batchmates: [],
      groups: [],
    };
  }

  const supabase = await createClient();
  const userId = profileRes.profile.id;

  const [batchmates, groupsRes, membersRes] = await Promise.all([
    resolveBatchmatesWithAvatars(),
    supabase
      .from("community_groups")
      .select("id, name, batch_id, created_by, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("community_group_members").select("group_id, user_id"),
  ]);

  const memberCountByGroup = new Map<string, number>();
  for (const m of membersRes.data ?? []) {
    memberCountByGroup.set(m.group_id, (memberCountByGroup.get(m.group_id) ?? 0) + 1);
  }

  const groups: CommunityGroupSummary[] = (groupsRes.data ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    batchId: g.batch_id,
    createdBy: g.created_by,
    isCreator: g.created_by === userId,
    memberCount: memberCountByGroup.get(g.id) ?? 1,
    createdAt: g.created_at,
  }));

  return {
    configured: true,
    authenticated: true,
    setupCompleted: profileRes.setupCompleted,
    isAdmin: false,
    language: profileRes.profile.language,
    userId,
    batchmates: batchmates.filter((b) => b.userId !== userId),
    groups,
  };
}

export interface GroupChatData {
  configured: boolean;
  authenticated: boolean;
  setupCompleted: boolean;
  isAdmin: boolean;
  language: LanguageCode;
  userId: string;
  group: CommunityGroupSummary | null;
  members: BatchmateProfile[];
  availableBatchmates: BatchmateProfile[];
  messages: CommunityMessage[];
  hasMoreMessages: boolean;
}

export async function getOlderGroupMessages(params: {
  groupId: string;
  beforeCreatedAt: string;
  userId: string;
  limit?: number;
}): Promise<{ messages: CommunityMessage[]; hasMore: boolean }> {
  if (!isSupabaseConfigured() || !params.groupId || !params.beforeCreatedAt) {
    return { messages: [], hasMore: false };
  }
  const limit = params.limit ?? COMMUNITY_MESSAGES_PAGE_SIZE;
  const supabase = await createClient();

  const [messagesRes, allBatchmates] = await Promise.all([
    supabase
      .from("community_messages")
      .select("id, group_id, sender_id, content, created_at, edited_at")
      .eq("group_id", params.groupId)
      .lt("created_at", params.beforeCreatedAt)
      .order("created_at", { ascending: false })
      .limit(limit + 1),
    resolveBatchmatesWithAvatars(),
  ]);

  const rawRows = messagesRes.data ?? [];
  const hasMore = rawRows.length > limit;
  const pageRows = (hasMore ? rawRows.slice(0, limit) : rawRows).reverse();

  const batchmateMap = new Map<string, BatchmateProfile>();
  for (const b of allBatchmates) {
    batchmateMap.set(b.userId, b);
  }

  const messages: CommunityMessage[] = pageRows.map((msg) => {
    const sender = batchmateMap.get(msg.sender_id);
    return {
      id: msg.id,
      groupId: msg.group_id,
      senderId: msg.sender_id,
      senderName: sender?.fullName ?? "Nirman Youth",
      senderAvatarUrl: sender?.avatarUrl ?? null,
      senderInitials: sender?.initials ?? "NY",
      content: msg.content,
      createdAt: msg.created_at,
      editedAt: msg.edited_at ?? null,
      isOwn: msg.sender_id === params.userId,
    };
  });

  return { messages, hasMore };
}

export async function getGroupChatData(groupId: string): Promise<GroupChatData> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      authenticated: false,
      setupCompleted: true,
      isAdmin: false,
      language: "en",
      userId: "",
      group: null,
      members: [],
      availableBatchmates: [],
      messages: [],
      hasMoreMessages: false,
    };
  }

  await io();
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return {
      configured: true,
      authenticated: false,
      setupCompleted: false,
      isAdmin: false,
      language: "en",
      userId: "",
      group: null,
      members: [],
      availableBatchmates: [],
      messages: [],
      hasMoreMessages: false,
    };
  }

  if (profileRes.profile.role === "admin") {
    return {
      configured: true,
      authenticated: true,
      setupCompleted: true,
      isAdmin: true,
      language: profileRes.profile.language,
      userId: profileRes.profile.id,
      group: null,
      members: [],
      availableBatchmates: [],
      messages: [],
      hasMoreMessages: false,
    };
  }

  const supabase = await createClient();
  const userId = profileRes.profile.id;

  const [groupRes, membersRes, messagesRes, allBatchmates] = await Promise.all([
    supabase
      .from("community_groups")
      .select("id, name, batch_id, created_by, created_at")
      .eq("id", groupId)
      .maybeSingle(),
    supabase
      .from("community_group_members")
      .select("user_id")
      .eq("group_id", groupId),
    supabase
      .from("community_messages")
      .select("id, group_id, sender_id, content, created_at, edited_at")
      .eq("group_id", groupId)
      .order("created_at", { ascending: false })
      .limit(COMMUNITY_MESSAGES_PAGE_SIZE + 1),
    resolveBatchmatesWithAvatars(),
  ]);

  if (!groupRes.data) {
    return {
      configured: true,
      authenticated: true,
      setupCompleted: profileRes.setupCompleted,
      isAdmin: false,
      language: profileRes.profile.language,
      userId,
      group: null,
      members: [],
      availableBatchmates: [],
      messages: [],
      hasMoreMessages: false,
    };
  }

  const batchmateMap = new Map<string, BatchmateProfile>();
  for (const b of allBatchmates) {
    batchmateMap.set(b.userId, b);
  }

  const memberIds = new Set((membersRes.data ?? []).map((m) => m.user_id));
  if (!memberIds.has(userId)) {
    return {
      configured: true,
      authenticated: true,
      setupCompleted: profileRes.setupCompleted,
      isAdmin: false,
      language: profileRes.profile.language,
      userId,
      group: null,
      members: [],
      availableBatchmates: [],
      messages: [],
      hasMoreMessages: false,
    };
  }

  const members: BatchmateProfile[] = [];
  for (const mid of memberIds) {
    const found = batchmateMap.get(mid);
    if (found) {
      members.push(found);
    } else if (mid === userId) {
      members.push({
        userId,
        fullName: profileRes.profile.name,
        avatarUrl: profileRes.avatarUrl,
        initials: profileRes.profile.avatarInitials,
        purpose: profileRes.profile.purpose ?? null,
      });
    }
  }

  const availableBatchmates = allBatchmates.filter((b) => !memberIds.has(b.userId));

  const rawRows = messagesRes.data ?? [];
  const hasMoreMessages = rawRows.length > COMMUNITY_MESSAGES_PAGE_SIZE;
  const pageRows = (
    hasMoreMessages ? rawRows.slice(0, COMMUNITY_MESSAGES_PAGE_SIZE) : rawRows
  ).reverse();

  const messages: CommunityMessage[] = pageRows.map((msg) => {
    const sender = batchmateMap.get(msg.sender_id);
    return {
      id: msg.id,
      groupId: msg.group_id,
      senderId: msg.sender_id,
      senderName: sender?.fullName ?? "Nirman Youth",
      senderAvatarUrl: sender?.avatarUrl ?? null,
      senderInitials: sender?.initials ?? "NY",
      content: msg.content,
      createdAt: msg.created_at,
      editedAt: msg.edited_at ?? null,
      isOwn: msg.sender_id === userId,
    };
  });

  return {
    configured: true,
    authenticated: true,
    setupCompleted: profileRes.setupCompleted,
    isAdmin: false,
    language: profileRes.profile.language,
    userId,
    group: {
      id: groupRes.data.id,
      name: groupRes.data.name,
      batchId: groupRes.data.batch_id,
      createdBy: groupRes.data.created_by,
      isCreator: groupRes.data.created_by === userId,
      memberCount: members.length,
      createdAt: groupRes.data.created_at,
    },
    members,
    availableBatchmates,
    messages,
    hasMoreMessages,
  };
}

export async function getAdminReportedMessages(): Promise<AdminReportedMessage[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_get_reported_messages");

  return (
    (data ?? []) as {
      report_id: string;
      message_id: string | null;
      group_name: string;
      message_content: string;
      sender_name: string;
      reporter_name: string;
      reason: string;
      status: string;
      reported_at: string;
    }[]
  ).map((r) => ({
    reportId: r.report_id,
    messageId: r.message_id,
    groupName: r.group_name,
    messageContent: r.message_content,
    senderName: r.sender_name,
    reporterName: r.reporter_name,
    reason: r.reason,
    status: r.status,
    reportedAt: r.reported_at,
  }));
}
