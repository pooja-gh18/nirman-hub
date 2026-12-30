"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { getOlderGroupMessages } from "@/lib/community";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { CommunityMessage } from "@/types/nirman";

export interface CommunityActionResult {
  ok: boolean;
  error?: string;
  groupId?: string;
}

export interface LoadOlderMessagesResult {
  ok: boolean;
  messages: CommunityMessage[];
  hasMore: boolean;
  error?: string;
}

export async function createGroupAction(input: {
  name: string;
  memberIds: string[];
}): Promise<CommunityActionResult> {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 60) {
    return { ok: false, error: "Please enter a group name (2–60 characters)." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated || profileRes.profile.role !== "youth") {
    return { ok: false, error: "Only youths can create groups." };
  }
  if (!profileRes.profile.batchId) {
    return { ok: false, error: "No batch assigned to your profile." };
  }

  const supabase = await createClient();
  const userId = profileRes.profile.id;

  const { data: group, error: groupErr } = await supabase
    .from("community_groups")
    .insert({
      batch_id: profileRes.profile.batchId,
      name,
      created_by: userId,
    })
    .select("id")
    .single();

  if (groupErr || !group) {
    if (groupErr?.message?.includes("RATE_LIMIT_GROUPS")) {
      return {
        ok: false,
        error: "You can create up to 5 groups per day. Please try again tomorrow.",
      };
    }
    return { ok: false, error: "Could not create group." };
  }

  // Always add creator first so is_group_member() is true
  const { error: creatorErr } = await supabase
    .from("community_group_members")
    .insert({ group_id: group.id, user_id: userId });

  if (creatorErr) {
    return { ok: false, error: "Could not finish creating group." };
  }

  const uniqueOthers = Array.from(
    new Set(input.memberIds.filter((id) => id && id !== userId))
  );
  if (uniqueOthers.length > 0) {
    await supabase.from("community_group_members").insert(
      uniqueOthers.map((uid) => ({
        group_id: group.id,
        user_id: uid,
      }))
    );
  }

  revalidatePath("/community");
  return { ok: true, groupId: group.id };
}

export async function addGroupMembersAction(input: {
  groupId: string;
  memberIds: string[];
}): Promise<CommunityActionResult> {
  if (!input.groupId || input.memberIds.length === 0) {
    return { ok: false, error: "Pick at least one batchmate." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const supabase = await createClient();
  const uniqueIds = Array.from(new Set(input.memberIds.filter(Boolean)));
  const { error } = await supabase.from("community_group_members").insert(
    uniqueIds.map((uid) => ({
      group_id: input.groupId,
      user_id: uid,
    }))
  );

  if (error) {
    return { ok: false, error: "Could not add selected members." };
  }

  revalidatePath(`/community/${input.groupId}`);
  revalidatePath("/community");
  return { ok: true };
}

export async function removeGroupMemberAction(input: {
  groupId: string;
  userId: string;
}): Promise<CommunityActionResult> {
  if (!input.groupId || !input.userId) {
    return { ok: false, error: "Missing group or user." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("community_group_members")
    .delete()
    .eq("group_id", input.groupId)
    .eq("user_id", input.userId);

  if (error) {
    return { ok: false, error: "Could not remove member." };
  }

  revalidatePath(`/community/${input.groupId}`);
  revalidatePath("/community");
  return { ok: true };
}

export async function leaveGroupAction(
  groupId: string
): Promise<CommunityActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, error: "Please sign in first." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("community_group_members")
    .delete()
    .eq("group_id", groupId)
    .eq("user_id", profileRes.profile.id);

  if (error) {
    return { ok: false, error: "Could not leave group." };
  }

  revalidatePath("/community");
  return { ok: true };
}

export async function sendMessageAction(input: {
  groupId: string;
  content: string;
}): Promise<CommunityActionResult> {
  const content = input.content.trim();
  if (!content || content.length > 1000) {
    return { ok: false, error: "Message must be between 1 and 1000 characters." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, error: "Please sign in first." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("community_messages").insert({
    group_id: input.groupId,
    sender_id: profileRes.profile.id,
    content,
  });

  if (error) {
    if (error.message?.includes("RATE_LIMIT_MESSAGES")) {
      return {
        ok: false,
        error: "You are sending messages too quickly. Please wait a minute and try again.",
      };
    }
    return { ok: false, error: "Could not send message." };
  }

  return { ok: true };
}

export async function editMessageAction(input: {
  messageId: string;
  content: string;
}): Promise<CommunityActionResult> {
  const content = input.content.trim();
  if (!content || content.length > 1000) {
    return { ok: false, error: "Message must be between 1 and 1000 characters." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, error: "Please sign in first." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("community_messages")
    .update({ content })
    .eq("id", input.messageId)
    .eq("sender_id", profileRes.profile.id);

  if (error) {
    return { ok: false, error: "Could not edit message." };
  }

  return { ok: true };
}

export async function deleteMessageAction(
  messageId: string
): Promise<CommunityActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("community_messages")
    .delete()
    .eq("id", messageId);

  if (error) {
    return { ok: false, error: "Could not delete message." };
  }

  return { ok: true };
}

export async function reportMessageAction(input: {
  messageId: string;
  groupName: string;
  messageContent: string;
  senderName: string;
  reason: string;
}): Promise<CommunityActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, error: "Please sign in first." };
  }

  const supabase = await createClient();
  // Snapshot fields are filled authoritatively by the DB trigger `trg_fill_report_snapshot`
  const { error } = await supabase.from("community_message_reports").insert({
    message_id: input.messageId,
    group_name_snapshot: "",
    message_content_snapshot: "",
    sender_name_snapshot: "",
    reporter_id: profileRes.profile.id,
    reason: input.reason.trim().slice(0, 300) || "Inappropriate message",
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: true };
    }
    if (error.message?.includes("RATE_LIMIT_REPORTS")) {
      return {
        ok: false,
        error: "You have submitted several reports recently. Please wait a bit before reporting again.",
      };
    }
    return { ok: false, error: "Could not submit report." };
  }

  revalidatePath("/admin");
  return { ok: true };
}

export async function adminResolveReportAction(input: {
  reportId: string;
  action: "remove" | "dismiss";
}): Promise<CommunityActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated || profileRes.profile.role !== "admin") {
    return { ok: false, error: "Admin access required." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_resolve_report", {
    p_report_id: input.reportId,
    p_action: input.action,
  });

  if (error) {
    return { ok: false, error: "Could not update report." };
  }

  revalidatePath("/admin");
  return { ok: true };
}

export async function loadOlderMessagesAction(input: {
  groupId: string;
  beforeCreatedAt: string;
}): Promise<LoadOlderMessagesResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, messages: [], hasMore: false, error: "Supabase is not configured." };
  }
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, messages: [], hasMore: false, error: "Please sign in first." };
  }

  const page = await getOlderGroupMessages({
    groupId: input.groupId,
    beforeCreatedAt: input.beforeCreatedAt,
    userId: profileRes.profile.id,
  });

  return { ok: true, messages: page.messages, hasMore: page.hasMore };
}
