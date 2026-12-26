"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  addGroupMembersAction,
  deleteMessageAction,
  leaveGroupAction,
  loadOlderMessagesAction,
  removeGroupMemberAction,
  reportMessageAction,
  sendMessageAction,
} from "@/app/actions/community";
import {
  CheckIcon,
  ChevronLeftIcon,
  CloseIcon,
  CommunityIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import { fmt } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import type {
  BatchmateProfile,
  CommunityGroupSummary,
  CommunityMessage,
} from "@/types/nirman";

interface CommunityChatViewProps {
  group: CommunityGroupSummary;
  userId: string;
  initialMembers: BatchmateProfile[];
  availableBatchmates: BatchmateProfile[];
  initialMessages: CommunityMessage[];
  initialHasMore?: boolean;
}

function Avatar({
  url,
  initials,
  name,
}: {
  url: string | null;
  initials: string;
  name: string;
}) {
  return (
    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream border border-line overflow-hidden">
      {url ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={url} alt={name} className="h-full w-full object-cover" />
      ) : (
        <span className="font-serif text-[11px] font-bold text-mud">
          {initials}
        </span>
      )}
    </span>
  );
}

export function CommunityChatView({
  group,
  userId,
  initialMembers,
  availableBatchmates,
  initialMessages,
  initialHasMore = false,
}: CommunityChatViewProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [isPending, startTransition] = useTransition();

  const [messages, setMessages] = useState<CommunityMessage[]>(initialMessages);
  const [hasMoreOlder, setHasMoreOlder] = useState(initialHasMore);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [showMembers, setShowMembers] = useState(false);
  const [addIds, setAddIds] = useState<string[]>([]);

  const [reportTarget, setReportTarget] = useState<CommunityMessage | null>(null);
  const [reportReason, setReportReason] = useState("");

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const memberMapRef = useRef<Map<string, BatchmateProfile>>(new Map());
  const isNearBottomRef = useRef(true);
  const shouldForceScrollRef = useRef(false);
  const hasScrolledInitialRef = useRef(false);

  const [hasNewMessage, setHasNewMessage] = useState(false);

  async function handleLoadOlder() {
    if (loadingOlder || !hasMoreOlder || messages.length === 0) return;
    const el = listRef.current;
    const prevScrollHeight = el?.scrollHeight ?? 0;
    const oldest = messages[0];

    setLoadingOlder(true);
    setFeedback(null);
    try {
      const res = await loadOlderMessagesAction({
        groupId: group.id,
        beforeCreatedAt: oldest.createdAt,
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? t.community.errorSendMessage });
        return;
      }
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const older = res.messages.filter((m) => !seen.has(m.id));
        return [...older, ...prev];
      });
      setHasMoreOlder(res.hasMore);
      requestAnimationFrame(() => {
        if (el) {
          el.scrollTop = el.scrollHeight - prevScrollHeight;
        }
      });
    } finally {
      setLoadingOlder(false);
    }
  }

  function checkIsNearBottom(): boolean {
    const el = listRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  function scrollToBottom(behavior: ScrollBehavior = "smooth") {
    bottomRef.current?.scrollIntoView({ behavior, block: "end" });
    isNearBottomRef.current = true;
    setHasNewMessage(false);
  }

  function handleListScroll() {
    const near = checkIsNearBottom();
    isNearBottomRef.current = near;
    if (near) {
      setHasNewMessage(false);
    }
  }

  const memberMap = useMemo(() => {
    const map = new Map<string, BatchmateProfile>();
    for (const m of initialMembers) {
      map.set(m.userId, m);
    }
    return map;
  }, [initialMembers]);

  useEffect(() => {
    memberMapRef.current = memberMap;
  }, [memberMap]);

  // Real-time subscription using Supabase Realtime (RLS enforces group membership!)
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function subscribe() {
      // Ensure Realtime has the signed-in user's JWT before subscribing so RLS allows events
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (cancelled) return;

      if (session?.access_token) {
        supabase.realtime.setAuth(session.access_token);
      }

      channel = supabase
        .channel(`community-group-${group.id}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "community_messages",
            filter: `group_id=eq.${group.id}`,
          },
          (payload) => {
            const row = payload.new as {
              id: string;
              group_id: string;
              sender_id: string;
              content: string;
              created_at: string;
            };
            const sender = memberMapRef.current.get(row.sender_id);
            const isOwnMsg = row.sender_id === userId;
            setMessages((prev) => {
              if (prev.some((m) => m.id === row.id)) return prev;
              if (isOwnMsg || isNearBottomRef.current) {
                shouldForceScrollRef.current = true;
              } else {
                setHasNewMessage(true);
              }
              return [
                ...prev,
                {
                  id: row.id,
                  groupId: row.group_id,
                  senderId: row.sender_id,
                  senderName: sender?.fullName ?? "Nirman Youth",
                  senderAvatarUrl: sender?.avatarUrl ?? null,
                  senderInitials: sender?.initials ?? "NY",
                  content: row.content,
                  createdAt: row.created_at,
                  isOwn: isOwnMsg,
                },
              ];
            });
          }
        )
        // Note: DELETE events may contain only the primary key (`id`) under default
        // REPLICA IDENTITY, so do NOT filter DELETE by `group_id`.
        .on(
          "postgres_changes",
          {
            event: "DELETE",
            schema: "public",
            table: "community_messages",
          },
          (payload) => {
            const oldRow = payload.old as { id?: string };
            if (!oldRow?.id) return;
            setMessages((prev) => prev.filter((m) => m.id !== oldRow.id));
          }
        )
        .subscribe();
    }

    subscribe();

    // Keep Realtime auth token synced if the session refreshes while chat is open
    const {
      data: { subscription: authSub },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (nextSession?.access_token) {
        supabase.realtime.setAuth(nextSession.access_token);
      }
    });

    return () => {
      cancelled = true;
      authSub.unsubscribe();
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [group.id, userId]);

  // Open at the latest message immediately on mount
  useEffect(() => {
    if (!hasScrolledInitialRef.current) {
      hasScrolledInitialRef.current = true;
      bottomRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
      isNearBottomRef.current = true;
    }
  }, []);

  // Scroll smoothly only when requested (own send or incoming while near bottom)
  useEffect(() => {
    if (shouldForceScrollRef.current) {
      shouldForceScrollRef.current = false;
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      isNearBottomRef.current = true;
    }
  }, [messages.length]);

  // Keep the latest message visible when the mobile keyboard opens/resizes viewport
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    function handleResize() {
      if (isNearBottomRef.current) {
        bottomRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
      }
    }
    vv.addEventListener("resize", handleResize);
    return () => vv.removeEventListener("resize", handleResize);
  }, []);

  function handleSend(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const content = draft.trim();
    if (!content) return;
    setFeedback(null);
    setDraft("");
    shouldForceScrollRef.current = true;
    scrollToBottom("smooth");

    startTransition(async () => {
      const res = await sendMessageAction({
        groupId: group.id,
        content,
      });
      if (!res.ok) {
        setDraft(content);
        setFeedback({ type: "err", text: res.error ?? t.community.errorSendMessage });
      }
    });
  }

  function handleDelete(messageId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteMessageAction(messageId);
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: res.error ?? t.community.errorDeleteMessage,
        });
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    });
  }

  function handleReportSubmit() {
    if (!reportTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await reportMessageAction({
        messageId: reportTarget.id,
        groupName: group.name,
        messageContent: reportTarget.content,
        senderName: reportTarget.senderName,
        reason: reportReason,
      });
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: res.error ?? t.community.errorReportMessage,
        });
        return;
      }
      setReportTarget(null);
      setReportReason("");
      setFeedback({ type: "ok", text: t.community.reportedSuccess });
    });
  }

  function handleAddMembers() {
    if (addIds.length === 0) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await addGroupMembersAction({
        groupId: group.id,
        memberIds: addIds,
      });
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: res.error ?? t.community.errorUpdateMembers,
        });
        return;
      }
      setAddIds([]);
      setShowMembers(false);
      router.refresh();
    });
  }

  function handleRemoveMember(targetUserId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await removeGroupMemberAction({
        groupId: group.id,
        userId: targetUserId,
      });
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: res.error ?? t.community.errorUpdateMembers,
        });
        return;
      }
      router.refresh();
    });
  }

  function handleLeaveGroup() {
    setFeedback(null);
    startTransition(async () => {
      const res = await leaveGroupAction(group.id);
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: res.error ?? t.community.errorLeaveGroup,
        });
        return;
      }
      router.push("/community");
    });
  }

  return (
    <div className="flex flex-col h-dvh overflow-hidden">
      {/* Group header bar */}
      <div className="shrink-0 z-20 flex items-center justify-between gap-2 px-4 py-2.5 bg-card border-b border-line">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/community"
            aria-label={t.common.goBack}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream border border-line text-mud"
          >
            <ChevronLeftIcon className="h-4.5 w-4.5" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-serif text-sm font-bold text-mud truncate">
              {group.name}
            </h1>
            <p className="text-[10.5px] text-ink-muted">
              {group.memberCount === 1
                ? t.community.memberSingular
                : fmt(t.community.membersCount, { count: group.memberCount })}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowMembers(true)}
          className="tap-scale inline-flex items-center gap-1 rounded-full bg-leaf-pale border border-leaf-light px-3 py-1 text-[11px] font-bold text-leaf-dark cursor-pointer"
        >
          <CommunityIcon className="h-3.5 w-3.5" />
          {t.community.membersBtn}
        </button>
      </div>

      {feedback && (
        <div
          className={`shrink-0 mx-4 mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
            feedback.type === "ok"
              ? "bg-leaf-pale border-leaf-light text-leaf-dark"
              : "bg-pending-soft border-pending/40 text-pending"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Messages area wrapper with floating "New message" pill */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={listRef}
          onScroll={handleListScroll}
          className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3"
        >
        {hasMoreOlder && (
          <div className="flex justify-center pb-1">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={handleLoadOlder}
              className="tap-scale rounded-full bg-card border border-line px-3.5 py-1 text-[11px] font-bold text-mud hover:border-leaf-light disabled:opacity-60 cursor-pointer"
            >
              {loadingOlder ? t.community.loadingOlder : t.community.loadOlder}
            </button>
          </div>
        )}
        {messages.length === 0 ? (
          <p className="py-12 text-center text-xs text-ink-muted">
            {t.community.noMessages}
          </p>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-end gap-2 ${
                msg.isOwn ? "justify-end" : "justify-start"
              }`}
            >
              {!msg.isOwn && (
                <Avatar
                  url={msg.senderAvatarUrl}
                  initials={msg.senderInitials}
                  name={msg.senderName}
                />
              )}

              <div
                className={`max-w-[76%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                  msg.isOwn
                    ? "bg-leaf text-cream rounded-br-sm"
                    : "bg-card border border-line text-ink rounded-bl-sm"
                }`}
              >
                {!msg.isOwn && (
                  <p className="text-[10.5px] font-bold text-mud-soft mb-0.5">
                    {msg.senderName}
                  </p>
                )}
                <p className="text-sm leading-snug whitespace-pre-wrap break-words">
                  {msg.content}
                </p>
                <div className="mt-1 flex items-center justify-end gap-2 text-[10px]">
                  {msg.isOwn ? (
                    <button
                      type="button"
                      onClick={() => handleDelete(msg.id)}
                      className="inline-flex items-center gap-0.5 text-leaf-pale hover:text-white cursor-pointer"
                    >
                      <TrashIcon className="h-3 w-3" />
                      {t.common.delete}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReportTarget(msg);
                        setReportReason("");
                      }}
                      className="text-pending font-semibold hover:underline cursor-pointer"
                    >
                      {t.community.reportMsg}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
        </div>

        {hasNewMessage && (
          <button
            type="button"
            onClick={() => scrollToBottom("smooth")}
            className="tap-scale absolute bottom-3 left-1/2 -translate-x-1/2 z-20 rounded-full bg-leaf text-cream px-3.5 py-1.5 text-xs font-bold shadow-md border border-card cursor-pointer"
          >
            {t.community.newMessageBtn}
          </button>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="shrink-0 z-30 w-full bg-card/95 backdrop-blur-md border-t border-line px-3 py-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] flex items-center gap-2"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={() => {
            if (isNearBottomRef.current) {
              setTimeout(() => scrollToBottom("auto"), 120);
            }
          }}
          placeholder={t.community.messagePlaceholder}
          maxLength={1000}
          className="flex-1 rounded-full bg-cream border border-line px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
        />
        <button
          type="submit"
          disabled={isPending || !draft.trim()}
          className="tap-scale rounded-full bg-leaf hover:bg-leaf-dark px-4 py-2.5 text-xs font-bold text-cream disabled:opacity-50 cursor-pointer"
        >
          {t.community.sendBtn}
        </button>
      </form>

      {/* Members Drawer */}
      {showMembers && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setShowMembers(false)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-8 md:pb-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-mud">
                {t.community.membersSheetTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowMembers(false)}
                aria-label={t.common.close}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {initialMembers.map((member) => {
                const isCreatorRow = member.userId === group.createdBy;
                const canRemove =
                  group.isCreator && member.userId !== userId;
                return (
                  <div
                    key={member.userId}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-cream border border-line p-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        url={member.avatarUrl}
                        initials={member.initials}
                        name={member.fullName}
                      />
                      <span className="text-sm font-semibold text-mud truncate">
                        {member.fullName}
                      </span>
                      {isCreatorRow && (
                        <span className="rounded-full bg-cream-dark px-2 py-0.5 text-[9.5px] font-bold text-mud-soft shrink-0">
                          {t.community.creatorBadge}
                        </span>
                      )}
                    </div>
                    {canRemove && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleRemoveMember(member.userId)}
                        className="rounded-xl bg-card border border-line px-2.5 py-1 text-[11px] font-bold text-pending cursor-pointer"
                      >
                        {t.community.removeMember}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {availableBatchmates.length > 0 && (
              <div className="pt-2 border-t border-line/70 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-mud-soft">
                  {t.community.addMembersBtn}
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {availableBatchmates.map((person) => {
                    const checked = addIds.includes(person.userId);
                    return (
                      <button
                        key={person.userId}
                        type="button"
                        onClick={() =>
                          setAddIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== person.userId)
                              : [...prev, person.userId]
                          )
                        }
                        className={`w-full flex items-center justify-between rounded-2xl border p-2.5 text-left cursor-pointer ${
                          checked
                            ? "bg-leaf-pale border-leaf"
                            : "bg-cream border-line"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            url={person.avatarUrl}
                            initials={person.initials}
                            name={person.fullName}
                          />
                          <span className="text-sm font-semibold text-mud truncate">
                            {person.fullName}
                          </span>
                        </div>
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                            checked
                              ? "bg-leaf border-leaf text-cream"
                              : "border-line bg-card"
                          }`}
                        >
                          {checked && <CheckIcon className="h-3.5 w-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={isPending || addIds.length === 0}
                  onClick={handleAddMembers}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-2xl bg-leaf py-2.5 text-xs font-bold text-cream disabled:opacity-50 cursor-pointer"
                >
                  <PlusIcon className="h-4 w-4" />
                  {t.community.addMembersBtn}
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={isPending}
              onClick={handleLeaveGroup}
              className="w-full rounded-2xl bg-pending-soft border border-pending/40 py-2.5 text-xs font-bold text-pending cursor-pointer"
            >
              {t.community.leaveGroupBtn}
            </button>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setReportTarget(null)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-md rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-8 md:pb-6 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-mud">
                {t.community.reportTitle}
              </h3>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                aria-label={t.common.close}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              {t.community.reportHint}
            </p>
            <textarea
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder={t.community.reportReasonPlaceholder}
              className="w-full rounded-2xl bg-cream border border-line p-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
            />
            <button
              type="button"
              disabled={isPending}
              onClick={handleReportSubmit}
              className="w-full rounded-2xl bg-pending py-3 text-sm font-bold text-cream disabled:opacity-60 cursor-pointer"
            >
              {t.community.submitReport}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
