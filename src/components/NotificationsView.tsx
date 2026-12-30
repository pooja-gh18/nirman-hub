"use client";

import { useEffect, useState } from "react";
import {
  getReflectionPreviewForNotificationAction,
  markAllNotificationsReadAction,
} from "@/app/actions/notifications";
import { ChevronLeftIcon } from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import { formatLongDate, toDateKeyIST } from "@/lib/dates";
import { fmt } from "@/lib/i18n";
import type {
  NotificationItem,
  ReflectionWithRepliesPreview,
} from "@/types/nirman";

interface NotificationsViewProps {
  items: NotificationItem[];
  loadError?: string | null;
  isDemoData?: boolean;
}

export function NotificationsView({
  items,
  loadError = null,
  isDemoData = false,
}: NotificationsViewProps) {
  const { t } = useLanguage();
  // Keep initial unread IDs highlighted for the duration of this visit
  const [unreadIds] = useState<Set<string>>(
    () => new Set(items.filter((n) => !n.readAt).map((n) => n.id))
  );
  const [activeReplyItem, setActiveReplyItem] =
    useState<NotificationItem | null>(null);
  const [preview, setPreview] = useState<ReflectionWithRepliesPreview | null>(
    null
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Mark all unread items read on opening the page (highlights stay visible during visit)
  useEffect(() => {
    if (isDemoData || unreadIds.size === 0) return;
    void markAllNotificationsReadAction();
  }, [isDemoData, unreadIds.size]);

  async function handleOpenReply(item: NotificationItem) {
    if (
      item.type !== "reflection_reply" ||
      !item.reflectionKind ||
      !item.reflectionId
    ) {
      return;
    }
    setActiveReplyItem(item);
    setPreview(null);
    setPreviewError(null);
    setPreviewLoading(true);
    try {
      const res = await getReflectionPreviewForNotificationAction(
        item.reflectionKind,
        item.reflectionId
      );
      if (!res.ok || !res.preview) {
        setPreviewError(res.error ?? t.notifications.errorPreview);
      } else {
        setPreview(res.preview);
      }
    } catch {
      setPreviewError(t.notifications.errorPreview);
    } finally {
      setPreviewLoading(false);
    }
  }

  if (activeReplyItem) {
    return (
      <div className="px-4 md:px-6 lg:px-8 py-4 lg:py-6 max-w-3xl space-y-4">
        <button
          type="button"
          onClick={() => {
            setActiveReplyItem(null);
            setPreview(null);
            setPreviewError(null);
          }}
          className="tap-scale inline-flex items-center gap-1.5 rounded-full bg-card border border-line px-3.5 py-1.5 text-xs font-bold text-mud hover:bg-leaf-pale cursor-pointer"
        >
          <ChevronLeftIcon className="h-4 w-4" />
          {t.notifications.backToList}
        </button>

        {previewLoading ? (
          <div className="rounded-3xl bg-card border border-line p-8 text-center text-xs text-ink-muted">
            {t.notifications.loadingPreview}
          </div>
        ) : previewError ? (
          <div className="rounded-2xl bg-pending-soft border border-pending/40 px-4 py-3 text-xs font-semibold text-pending">
            {previewError}
          </div>
        ) : preview ? (
          <div className="space-y-3">
            <article className="rounded-3xl bg-card border border-line p-5 space-y-2 shadow-[0_4px_14px_rgba(107,74,50,0.05)]">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold uppercase tracking-wider text-leaf-dark">
                  {t.notifications.yourReflectionLabel}
                </span>
                <span className="text-ink-muted">
                  {formatLongDate(preview.dateKey)}
                </span>
              </div>
              <h2 className="font-serif text-lg font-bold text-mud">
                {preview.title}
              </h2>
              {preview.question && (
                <p className="text-xs italic text-mud-soft">
                  {t.reflections.questionLabel}: {preview.question}
                </p>
              )}
              <p className="text-sm leading-relaxed text-ink whitespace-pre-wrap">
                {preview.content}
              </p>
            </article>

            {preview.replies.map((r) => (
              <div
                key={r.id}
                className="rounded-3xl bg-leaf-pale/85 border border-leaf-light p-5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold uppercase tracking-wider text-leaf-dark">
                    {t.notifications.replyFromAdmin}
                  </span>
                  <span className="text-ink-muted">
                    {formatLongDate(toDateKeyIST(r.createdAt))}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-ink whitespace-pre-wrap">
                  {r.replyText}
                </p>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="px-4 md:px-6 lg:px-8 py-4 lg:py-6 max-w-3xl space-y-3">
      {loadError ? (
        <div
          role="alert"
          className="rounded-3xl bg-pending-soft border border-pending/45 p-5 text-center space-y-1.5"
        >
          <p className="text-sm font-bold text-pending">
            {t.notifications.loadError}
          </p>
          <p className="text-xs text-mud/80 break-words">{loadError}</p>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl bg-card border border-dashed border-line p-10 text-center">
          <p className="text-sm font-medium text-mud">
            {t.notifications.empty}
          </p>
        </div>
      ) : (
        items.map((item) => {
          const isUnread = unreadIds.has(item.id);
          const dateLabel = formatLongDate(toDateKeyIST(item.createdAt));

          if (item.type === "resource_added") {
            const heading =
              item.resourceCount > 1
                ? fmt(t.notifications.newResourcePlural, {
                    count: item.resourceCount,
                  })
                : t.notifications.newResourceSingular;
            const detail =
              item.resourceCount > 1 && item.body
                ? fmt(t.notifications.latestResource, { title: item.body })
                : item.title;

            return (
              <article
                key={item.id}
                className={`rounded-3xl border p-4 space-y-1.5 ${
                  isUnread
                    ? "bg-leaf-pale/75 border-leaf shadow-xs"
                    : "bg-card border-line"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf-pale border border-leaf-light px-2.5 py-0.5 font-bold text-leaf-dark">
                    {isUnread && (
                      <span
                        className="h-2 w-2 rounded-full bg-pending shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {heading}
                  </span>
                  <span className="text-ink-muted shrink-0">{dateLabel}</span>
                </div>
                <p className="font-serif text-sm font-bold text-mud">
                  {detail}
                </p>
              </article>
            );
          }

          if (item.type === "announcement") {
            return (
              <article
                key={item.id}
                className={`rounded-3xl border p-4 space-y-1.5 ${
                  isUnread
                    ? "bg-pending-soft/85 border-pending shadow-xs"
                    : "bg-card border-line"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-pending-soft border border-pending/35 px-2.5 py-0.5 font-bold text-pending">
                    {isUnread && (
                      <span
                        className="h-2 w-2 rounded-full bg-pending shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {t.notifications.announcementLabel}
                  </span>
                  <span className="text-ink-muted shrink-0">{dateLabel}</span>
                </div>
                <h2 className="font-serif text-base font-bold text-mud">
                  {item.title}
                </h2>
                {item.body && (
                  <p className="text-sm leading-relaxed text-ink whitespace-pre-wrap">
                    {item.body}
                  </p>
                )}
              </article>
            );
          }

          if (
            item.type === "meeting_scheduled" ||
            item.type === "meeting_updated" ||
            item.type === "meeting_cancelled"
          ) {
            const isCancelled = item.type === "meeting_cancelled";
            const badgeText = isCancelled
              ? t.notifications.meetingCancelledLabel
              : item.type === "meeting_updated"
              ? t.notifications.meetingUpdatedLabel
              : t.notifications.meetingScheduledLabel;

            const timeLabel = (() => {
              if (!item.meetingTime) return "";
              const [hStr, mStr] = item.meetingTime.slice(0, 5).split(":");
              const h = Number(hStr);
              const m = Number(mStr);
              if (Number.isNaN(h) || Number.isNaN(m)) {
                return `${item.meetingTime} ${t.journey.meetingIst}`;
              }
              const suffix = h >= 12 ? "PM" : "AM";
              const h12 = h % 12 === 0 ? 12 : h % 12;
              return `${h12}:${String(m).padStart(2, "0")} ${suffix} ${t.journey.meetingIst}`;
            })();

            const safeHref = (() => {
              const raw = (item.meetingLink ?? "").trim();
              if (!raw) return null;
              try {
                const parsed = new URL(raw);
                return parsed.protocol === "https:" ? parsed.toString() : null;
              } catch {
                return null;
              }
            })();

            return (
              <article
                key={item.id}
                className={`rounded-3xl border p-4 space-y-2 ${
                  isUnread
                    ? isCancelled
                      ? "bg-pending-soft/85 border-pending shadow-xs"
                      : "bg-leaf-pale/80 border-leaf shadow-xs"
                    : "bg-card border-line"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-bold ${
                      isCancelled
                        ? "bg-pending-soft border-pending/35 text-pending"
                        : "bg-leaf-pale border-leaf-light text-leaf-dark"
                    }`}
                  >
                    {isUnread && (
                      <span
                        className="h-2 w-2 rounded-full bg-pending shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {badgeText}
                  </span>
                  <span className="text-ink-muted shrink-0">{dateLabel}</span>
                </div>
                <h2
                  className={`font-serif text-base font-bold text-mud ${
                    isCancelled ? "line-through" : ""
                  }`}
                >
                  {item.title}
                </h2>
                <p className="text-xs text-ink-muted">
                  {item.meetingDate
                    ? `${formatLongDate(item.meetingDate)}${timeLabel ? ` • ${timeLabel}` : ""}`
                    : t.journey.meetingTba}
                </p>
                {!isCancelled && safeHref && (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tap-scale inline-flex items-center justify-center rounded-xl bg-leaf hover:bg-leaf-dark px-3.5 py-2 text-xs font-bold text-cream"
                  >
                    {t.journey.joinMeeting}
                  </a>
                )}
              </article>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleOpenReply(item)}
              className={`tap-scale w-full text-left rounded-3xl border p-4 space-y-1.5 cursor-pointer ${
                isUnread
                  ? "bg-leaf-pale/80 border-leaf shadow-xs"
                  : "bg-card border-line hover:border-leaf-light"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf-pale border border-leaf-light px-2.5 py-0.5 font-bold text-leaf-dark">
                  {isUnread && (
                    <span
                      className="h-2 w-2 rounded-full bg-pending shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {t.notifications.replyFromAdmin}
                </span>
                <span className="text-ink-muted shrink-0">{dateLabel}</span>
              </div>
              <h2 className="font-serif text-base font-bold text-mud">
                {item.title}
              </h2>
              {item.body && (
                <p className="text-sm leading-relaxed text-ink line-clamp-2">
                  {item.body}
                </p>
              )}
              <p className="text-xs font-bold text-leaf-dark pt-0.5">
                {t.notifications.tapToViewReflection} →
              </p>
            </button>
          );
        })
      )}
    </div>
  );
}
