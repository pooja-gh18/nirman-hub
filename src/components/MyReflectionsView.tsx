"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeftIcon } from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import { formatLongDate, toDateKeyIST } from "@/lib/dates";
import type { MyReflectionItem } from "@/types/nirman";

type ReflectionFilter = "all" | "activity" | "meeting";

interface MyReflectionsViewProps {
  items: MyReflectionItem[];
}

export function MyReflectionsView({ items }: MyReflectionsViewProps) {
  const { t } = useLanguage();
  const [filter, setFilter] = useState<ReflectionFilter>("all");

  const filtered = useMemo(() => {
    if (filter === "all") return items;
    if (filter === "activity") {
      return items.filter(
        (item) => item.kind === "activity" || item.kind === "custom"
      );
    }
    return items.filter((item) => item.kind === filter);
  }, [items, filter]);

  const filters: { key: ReflectionFilter; label: string }[] = [
    { key: "all", label: t.reflections.filterAll },
    { key: "activity", label: t.reflections.filterActivities },
    { key: "meeting", label: t.reflections.filterMeetings },
  ];

  const emptyMessage =
    filter === "activity"
      ? t.reflections.emptyActivities
      : filter === "meeting"
      ? t.reflections.emptyMeetings
      : t.reflections.emptyAll;

  return (
    <div className="px-4 md:px-6 lg:px-8 py-4 lg:py-6 space-y-4 max-w-4xl">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/"
            aria-label={t.reflections.backHome}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card border border-line text-mud hover:bg-cream"
          >
            <ChevronLeftIcon className="h-4.5 w-4.5" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-serif text-xl font-bold text-mud truncate">
              {t.reflections.pageTitle}
            </h1>
            <p className="text-xs text-ink-muted truncate">
              {t.reflections.pageSubtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {filters.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`tap-scale rounded-full px-4 py-1.5 text-xs font-bold border whitespace-nowrap cursor-pointer ${
                active
                  ? "bg-leaf text-cream border-leaf shadow-xs"
                  : "bg-card text-mud border-line hover:border-leaf-light"
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl bg-card border border-dashed border-line p-8 text-center">
          <p className="text-sm font-medium text-mud">{emptyMessage}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:gap-4">
          {filtered.map((item) => {
            const typeBadge =
              item.typeLabel === "meeting"
                ? t.reflections.meetingBadge
                : item.typeLabel === "custom"
                ? t.calendar.myActivityBadge
                : item.sectionName ?? item.typeLabel;
            return (
              <article
                key={item.id}
                className="rounded-3xl bg-card border border-line p-4 space-y-2 shadow-[0_4px_14px_rgba(107,74,50,0.05)]"
              >
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-bold uppercase tracking-wider ${
                      item.kind === "meeting"
                        ? "bg-pending-soft text-pending"
                        : "bg-leaf-pale text-leaf-dark"
                    }`}
                  >
                    {typeBadge}
                  </span>
                  <span className="text-ink-muted shrink-0">
                    {formatLongDate(item.dateKey)}
                  </span>
                </div>

                <h2 className="font-serif text-base font-bold text-mud leading-snug">
                  {item.title}
                </h2>

                {item.question && (
                  <p className="text-xs italic text-mud-soft leading-snug">
                    {t.reflections.questionLabel}: {item.question}
                  </p>
                )}

                <p className="text-sm leading-relaxed text-ink whitespace-pre-wrap">
                  {item.content}
                </p>

                {item.replies && item.replies.length > 0 && (
                  <div className="pt-2 space-y-2">
                    {item.replies.map((reply) => (
                      <div
                        key={reply.id}
                        className="rounded-2xl bg-leaf-pale/75 border border-leaf-light px-3 py-2.5 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="font-bold uppercase tracking-wider text-leaf-dark">
                            {t.reflections.replyFromAdmin}
                          </span>
                          <span className="text-ink-muted">
                            {formatLongDate(toDateKeyIST(reply.createdAt))}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-ink whitespace-pre-wrap">
                          {reply.replyText}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
