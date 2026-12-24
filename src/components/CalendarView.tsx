"use client";

import { useMemo, useState } from "react";
import {
  ArticleIcon,
  BookIcon,
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  MovieIcon,
} from "@/components/Icons";
import {
  buildMonthGrid,
  formatMonthYear,
  formatShortDate,
  TODAY_KEY_DEFAULT,
} from "@/lib/calendar";
import type { ActivityItem, ResourceType } from "@/types/nirman";

interface CalendarViewProps {
  activities: ActivityItem[];
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function ResourceIcon({ type }: { type: ResourceType }) {
  if (type === "book") return <BookIcon className="h-4.5 w-4.5" />;
  if (type === "movie") return <MovieIcon className="h-4.5 w-4.5" />;
  return <ArticleIcon className="h-4.5 w-4.5" />;
}

export function CalendarView({ activities }: CalendarViewProps) {
  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(11); // December (0-indexed)
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [activeItem, setActiveItem] = useState<ActivityItem | null>(null);

  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const activitiesByDate = useMemo(() => {
    const map = new Map<string, ActivityItem[]>();
    for (const item of activities) {
      if (!item.scheduledDate) continue;
      const existing = map.get(item.scheduledDate) ?? [];
      existing.push(item);
      map.set(item.scheduledDate, existing);
    }
    return map;
  }, [activities]);

  const visibleActivities = useMemo(() => {
    if (selectedDate) {
      return activities.filter((item) => item.scheduledDate === selectedDate);
    }
    return activities;
  }, [activities, selectedDate]);

  function handlePrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
    setSelectedDate(null);
  }

  function handleNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
    setSelectedDate(null);
  }

  const completedCount = activities.filter((a) => a.status === "completed").length;
  const pendingCount = activities.filter((a) => a.status === "pending").length;

  return (
    <div className="px-4 py-4 space-y-5">
      {/* Status Summary Pills */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg font-bold text-mud">
            Action plan of month
          </h2>
          <p className="text-xs text-ink-muted">
            Tap a date below to filter, or a card to preview.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1 rounded-full bg-leaf-pale px-2 py-0.5 text-[11px] font-bold text-leaf-dark">
            <CheckIcon className="h-3 w-3" />
            {completedCount}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-pending-soft px-2 py-0.5 text-[11px] font-bold text-pending">
            <span className="h-1.5 w-1.5 rounded-full bg-pending" />
            {pendingCount}
          </span>
        </div>
      </div>

      {/* Filter indicator when a calendar date is selected */}
      {selectedDate && (
        <div className="flex items-center justify-between rounded-xl bg-leaf-pale border border-leaf-light px-3 py-2 text-xs text-leaf-dark">
          <span className="font-semibold">
            Showing activities for {formatShortDate(selectedDate)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedDate(null)}
            className="font-bold underline cursor-pointer"
          >
            Show all
          </button>
        </div>
      )}

      {/* Activity Cards List */}
      <div className="space-y-2.5">
        {visibleActivities.length === 0 ? (
          <div className="rounded-2xl bg-card border border-dashed border-line p-5 text-center">
            <p className="text-sm font-medium text-mud">
              No activities scheduled on this date.
            </p>
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="mt-2 text-xs font-bold text-leaf underline cursor-pointer"
            >
              View full action plan
            </button>
          </div>
        ) : (
          visibleActivities.map((item) => {
            const isCompleted = item.status === "completed";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveItem(item)}
                className={`tap-scale w-full text-left rounded-2xl border p-3.5 flex items-center gap-3 transition-colors cursor-pointer ${
                  isCompleted
                    ? "bg-card border-leaf-light/90"
                    : "bg-card border-pending/35"
                }`}
              >
                {/* Resource Type Icon */}
                <span
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    isCompleted
                      ? "bg-leaf-pale text-leaf-dark"
                      : "bg-pending-soft text-pending"
                  }`}
                >
                  <ResourceIcon type={item.type} />
                </span>

                {/* Title & Date Badge */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-mud-soft">
                      {item.type}
                    </span>
                    {item.phase === "preworkshop" && (
                      <span className="rounded-full bg-cream-dark px-1.5 py-0.2 text-[9.5px] font-semibold text-mud">
                        Pre-workshop
                      </span>
                    )}
                  </div>
                  <p className="font-serif text-[14.5px] font-semibold text-mud truncate mt-0.5">
                    {item.title}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    {item.scheduledDate ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                          isCompleted
                            ? "bg-leaf-pale text-leaf-dark"
                            : "bg-pending-soft text-pending"
                        }`}
                      >
                        <CalendarIcon className="h-3 w-3" />
                        {formatShortDate(item.scheduledDate)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-pending bg-pending-soft/60 px-2.5 py-0.5 text-[10.5px] font-bold text-pending">
                        Schedule
                      </span>
                    )}
                    <span
                      className={`text-[10.5px] font-semibold ${
                        isCompleted ? "text-leaf" : "text-pending"
                      }`}
                    >
                      {isCompleted ? "Completed" : "Pending"}
                    </span>
                  </div>
                </div>

                {/* Status Checkbox / Circle: Completed green with tick, Pending orange */}
                <span
                  aria-label={isCompleted ? "Completed" : "Pending"}
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                    isCompleted
                      ? "bg-leaf border-leaf text-cream"
                      : "bg-pending-soft border-pending text-pending"
                  }`}
                >
                  {isCompleted ? (
                    <CheckIcon className="h-4 w-4" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-pending" />
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Month Grid Card */}
      <section className="rounded-3xl bg-card border border-line shadow-[0_6px_22px_rgba(107,74,50,0.06)] p-4">
        {/* Month Navigation Header */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Previous month"
            className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-full bg-cream border border-line text-mud hover:bg-leaf-pale cursor-pointer"
          >
            <ChevronLeftIcon className="h-4.5 w-4.5" />
          </button>

          <span className="rounded-full bg-cream border border-line px-4 py-1.5 font-serif text-[15px] font-bold text-mud">
            {formatMonthYear(viewYear, viewMonth)}
          </span>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Next month"
            className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-full bg-cream border border-line text-mud hover:bg-leaf-pale cursor-pointer"
          >
            <ChevronRightIcon className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Weekday labels */}
        <div className="grid grid-cols-7 gap-1 mb-1.5">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="text-center text-[10.5px] font-bold uppercase tracking-wider text-mud-soft py-1"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Date cells */}
        <div className="grid grid-cols-7 gap-1">
          {cells.map((cell) => {
            const dayItems = activitiesByDate.get(cell.dateKey) ?? [];
            const hasCompleted = dayItems.some((a) => a.status === "completed");
            const hasPending = dayItems.some((a) => a.status === "pending");
            const isToday = cell.dateKey === TODAY_KEY_DEFAULT;
            const isSelected = cell.dateKey === selectedDate;

            let circleStyle = "text-ink hover:bg-cream";
            if (!cell.inCurrentMonth) {
              circleStyle = "text-ink-muted/40";
            } else if (isSelected) {
              circleStyle = "bg-mud text-cream font-bold shadow-xs";
            } else if (hasCompleted && !hasPending) {
              circleStyle = "bg-leaf-pale text-leaf-dark font-bold ring-1 ring-leaf/30";
            } else if (hasPending) {
              circleStyle = "bg-pending-soft text-pending font-bold ring-1 ring-pending/40";
            } else if (isToday) {
              circleStyle = "ring-2 ring-mud text-mud font-bold";
            }

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() =>
                  setSelectedDate((prev) =>
                    prev === cell.dateKey ? null : cell.dateKey
                  )
                }
                className={`tap-scale relative aspect-square rounded-2xl flex flex-col items-center justify-center text-xs transition-colors cursor-pointer ${circleStyle}`}
              >
                <span>{cell.day}</span>
                {dayItems.length > 0 && (
                  <span className="mt-0.5 flex items-center gap-0.5">
                    {hasCompleted && (
                      <span
                        title="Completed"
                        className="inline-flex h-3 w-3 items-center justify-center rounded-full bg-leaf text-cream"
                      >
                        <CheckIcon className="h-2 w-2" />
                      </span>
                    )}
                    {hasPending && (
                      <span
                        title="Pending"
                        className="h-2 w-2 rounded-full bg-pending"
                      />
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-4 pt-3 border-t border-line/70 flex items-center justify-center gap-5 text-[11px] font-medium text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-leaf text-cream">
              <CheckIcon className="h-2.5 w-2.5" />
            </span>
            Completed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-pending" />
            Pending
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full ring-2 ring-mud" />
            Today
          </span>
        </div>
      </section>

      {/* Bottom-sheet preview modal */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveItem(null)}
        >
          <div
            className="w-full max-w-[430px] rounded-t-3xl bg-card border-t border-line p-5 pb-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    activeItem.status === "completed"
                      ? "bg-leaf-pale text-leaf-dark"
                      : "bg-pending-soft text-pending"
                  }`}
                >
                  {activeItem.status === "completed" ? (
                    <>
                      <CheckIcon className="h-3 w-3" /> Completed • +{activeItem.points} pts
                    </>
                  ) : (
                    <>Pending • {activeItem.scheduledDate ? formatShortDate(activeItem.scheduledDate) : "Unscheduled"}</>
                  )}
                </span>
                <h3 className="mt-2 font-serif text-lg font-bold text-mud">
                  {activeItem.title}
                </h3>
                <p className="text-xs text-ink-muted capitalize mt-0.5">
                  {activeItem.type} • {activeItem.phase === "preworkshop" ? "Pre-workshop" : "12-Month Plan"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                aria-label="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {activeItem.status === "completed" && activeItem.reflection ? (
              <div className="mt-4 rounded-2xl bg-cream border border-line p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-leaf-dark">
                  Saved Reflection ({formatShortDate(activeItem.reflection.submittedAt)})
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink">
                  {activeItem.reflection.note}
                </p>
              </div>
            ) : (
              <div className="mt-4 rounded-2xl bg-pending-soft/70 border border-pending/30 p-3.5">
                <p className="text-xs font-semibold text-mud">
                  How completion works (Stage 3)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  To mark this activity completed and earn 10 points, you will write a short reflection saved securely in Supabase and linked to your Journey flag.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setActiveItem(null)}
              className="mt-4 w-full rounded-2xl bg-leaf py-3 text-sm font-bold text-cream cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
