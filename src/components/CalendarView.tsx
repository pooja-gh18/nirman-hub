"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  completeCustomActivityAction,
  completeWithReflectionAction,
  deleteCustomActivityAction,
  removePlanItemAction,
  updateCustomActivityAction,
  updatePlanDateAction,
} from "@/app/actions/journey";
import {
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  ExternalLinkIcon,
  LockIcon,
  PlusIcon,
  SparkLeafIcon,
  TrashIcon,
} from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import { PlanMonthPickerModal } from "@/components/PlanMonthPickerModal";
import {
  ResourceSectionIcon,
  getLocalizedSectionName,
} from "@/components/ResourceSectionIcon";
import { buildMonthGrid, formatShortDate } from "@/lib/calendar";
import {
  formatLongDate,
  getOngoingPlanMonth,
  getPlanMonthRange,
} from "@/lib/dates";
import { fmt } from "@/lib/i18n";
import type {
  ActivityItem,
  JourneyPhase,
  ResourceItem,
  ResourceSection,
} from "@/types/nirman";

interface CalendarViewProps {
  activities: ActivityItem[];
  resources: ResourceItem[];
  sections: ResourceSection[];
  todayIST: string;
  phase: JourneyPhase;
  workshop1Date: string | null;
}

export function CalendarView({
  activities,
  resources,
  sections,
  todayIST,
  phase,
  workshop1Date,
}: CalendarViewProps) {
  const router = useRouter();
  const { language, t } = useLanguage();
  const [isPendingAction, startTransition] = useTransition();

  const sectionLabelFor = (item: ActivityItem): string => {
    if (item.isCustom) return t.calendar.myActivityBadge;
    const sec = item.sectionId
      ? sections.find((s) => s.id === item.sectionId)
      : undefined;
    if (sec) return getLocalizedSectionName(sec, language);
    return item.sectionName ?? "Resource";
  };

  const initialYear = Number(todayIST.slice(0, 4)) || 2026;
  const initialMonth = (Number(todayIST.slice(5, 7)) || 12) - 1;

  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonth, setViewMonth] = useState(initialMonth);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [activeItem, setActiveItem] = useState<ActivityItem | null>(null);
  const [reflectionText, setReflectionText] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editDetails, setEditDetails] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);

  const [showPicker, setShowPicker] = useState(false);
  const [showAllMonths, setShowAllMonths] = useState(false);

  const canBuildPlan = phase !== "preworkshop";
  const ongoingMonth = useMemo(
    () => getOngoingPlanMonth(todayIST, workshop1Date),
    [todayIST, workshop1Date]
  );
  const isAfterMonth12 = ongoingMonth === 13;

  const currentMonthKey = `${initialYear}-${String(initialMonth + 1).padStart(2, "0")}`;
  const viewedMonthKey = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}`;
  const isViewingCurrentMonth = viewedMonthKey === currentMonthKey;

  // Link the action plan list, counts, and calendar dots to the viewed calendar month:
  // - Plan items (resources & custom): match by scheduledDate's YYYY-MM, or if unscheduled
  //   by their plan month (counted from the batch's .1 date).
  // - Pre-workshop items: show in their own scheduledDate's YYYY-MM; unfinished ones also
  //   stay visible in the current month (and undated ones show in the current month).
  const viewedMonthActivities = useMemo(() => {
    return activities.filter((a) => {
      if (a.phase === "preworkshop") {
        const ownMonthMatch = a.scheduledDate
          ? a.scheduledDate.slice(0, 7) === viewedMonthKey
          : isViewingCurrentMonth;
        if (ownMonthMatch) return true;
        return a.status === "pending" && isViewingCurrentMonth;
      }

      if (!canBuildPlan) return false;

      if (a.scheduledDate) {
        return a.scheduledDate.slice(0, 7) === viewedMonthKey;
      }

      const range = getPlanMonthRange(workshop1Date, a.monthNumber ?? 1);
      if (range) {
        return range.startDate.slice(0, 7) === viewedMonthKey;
      }
      return false;
    });
  }, [activities, canBuildPlan, isViewingCurrentMonth, viewedMonthKey, workshop1Date]);

  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const activitiesByDate = useMemo(() => {
    const map = new Map<string, ActivityItem[]>();
    for (const item of viewedMonthActivities) {
      if (!item.scheduledDate) continue;
      const existing = map.get(item.scheduledDate) ?? [];
      existing.push(item);
      map.set(item.scheduledDate, existing);
    }
    return map;
  }, [viewedMonthActivities]);

  const visibleActivities = useMemo(() => {
    if (selectedDate) {
      return viewedMonthActivities.filter((item) => item.scheduledDate === selectedDate);
    }
    return viewedMonthActivities;
  }, [viewedMonthActivities, selectedDate]);

  function openActivity(item: ActivityItem) {
    setActiveItem(item);
    setReflectionText(item.reflection?.note ?? "");
    setEditDate(item.scheduledDate ?? "");
    setEditTitle(item.title);
    setEditDetails(item.details ?? "");
    setModalError(null);
  }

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

  function handleGoToday() {
    setViewYear(initialYear);
    setViewMonth(initialMonth);
    setSelectedDate(null);
  }

  function handleSaveReflection() {
    if (!activeItem) return;
    setModalError(null);
    startTransition(async () => {
      if (activeItem.isCustom && activeItem.customActivityId) {
        const res = await completeCustomActivityAction({
          id: activeItem.customActivityId,
          content: reflectionText,
        });
        if (!res.ok) {
          setModalError(res.error ?? t.calendar.errorSaveReflection);
          return;
        }
      } else {
        const res = await completeWithReflectionAction({
          resourceId: activeItem.resourceId,
          planItemId: activeItem.planItemId ?? null,
          preworkshopItemId: activeItem.preworkshopItemId ?? null,
          content: reflectionText,
        });
        if (!res.ok) {
          setModalError(res.error ?? t.calendar.errorSaveReflection);
          return;
        }
      }
      setActiveItem(null);
      router.refresh();
    });
  }

  function handleSaveCustomEdit() {
    if (!activeItem?.isCustom || !activeItem.customActivityId) return;
    setModalError(null);
    startTransition(async () => {
      const res = await updateCustomActivityAction({
        id: activeItem.customActivityId!,
        title: editTitle,
        details: editDetails || null,
        plannedDate: editDate,
      });
      if (!res.ok) {
        setModalError(res.error ?? t.calendar.errorUpdateDate);
        return;
      }
      setActiveItem(null);
      router.refresh();
    });
  }

  function handleRemoveDate() {
    if (!activeItem) return;
    setModalError(null);
    startTransition(async () => {
      if (activeItem.isCustom && activeItem.customActivityId) {
        const res = await updateCustomActivityAction({
          id: activeItem.customActivityId,
          title: editTitle,
          details: editDetails || null,
          plannedDate: null,
        });
        if (!res.ok) {
          setModalError(res.error ?? t.calendar.errorUpdateDate);
          return;
        }
      } else if (activeItem.planItemId) {
        const res = await updatePlanDateAction({
          planItemId: activeItem.planItemId,
          plannedDate: null,
        });
        if (!res.ok) {
          setModalError(res.error ?? t.calendar.errorUpdateDate);
          return;
        }
      } else {
        return;
      }
      setEditDate("");
      setActiveItem(null);
      router.refresh();
    });
  }

  function handleSaveDate() {
    if (!activeItem?.planItemId) return;
    setModalError(null);
    startTransition(async () => {
      const res = await updatePlanDateAction({
        planItemId: activeItem.planItemId!,
        plannedDate: editDate || null,
      });
      if (!res.ok) {
        setModalError(res.error ?? t.calendar.errorUpdateDate);
        return;
      }
      setActiveItem(null);
      router.refresh();
    });
  }

  function handleRemoveItem() {
    if (!activeItem) return;
    setModalError(null);
    startTransition(async () => {
      if (activeItem.isCustom && activeItem.customActivityId) {
        const res = await deleteCustomActivityAction(activeItem.customActivityId);
        if (!res.ok) {
          setModalError(res.error ?? t.calendar.errorRemoveItem);
          return;
        }
      } else if (activeItem.planItemId) {
        const res = await removePlanItemAction(activeItem.planItemId);
        if (!res.ok) {
          setModalError(res.error ?? t.calendar.errorRemoveItem);
          return;
        }
      } else {
        return;
      }
      setActiveItem(null);
      router.refresh();
    });
  }

  const completedCount = viewedMonthActivities.filter((a) => a.status === "completed").length;
  const pendingCount = viewedMonthActivities.filter((a) => a.status === "pending").length;
  const pendingPreCount = viewedMonthActivities.filter(
    (a) => a.phase === "preworkshop" && a.status === "pending"
  ).length;

  return (
    <div className="px-4 md:px-6 lg:px-8 py-4 lg:py-6 space-y-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg font-bold text-mud">
            {fmt(t.calendar.actionPlanMonthTitle, {
              month: t.calendar.months[viewMonth],
              year: viewYear,
            })}
          </h2>
          <p className="text-xs text-ink-muted">
            {phase === "preworkshop"
              ? fmt(t.calendar.preworkshopSub, {
                  date: formatLongDate(workshop1Date),
                })
              : isAfterMonth12 && isViewingCurrentMonth
              ? t.calendar.planFinishedMsg
              : t.calendar.planSub}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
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

      {/* Calendar on top, full plan section below (all screens) */}
      <div className="flex flex-col gap-5 lg:gap-6">
        <div className="order-2 space-y-4 min-w-0">
          {canBuildPlan ? (
            <div className="flex flex-wrap items-center gap-2">
              {!isAfterMonth12 && (
                <button
                  type="button"
                  onClick={() => setShowPicker(true)}
                  className="tap-scale flex-1 sm:flex-none sm:px-5 flex items-center justify-center gap-2 rounded-2xl bg-leaf hover:bg-leaf-dark text-cream py-3 text-sm font-bold shadow-[0_6px_16px_rgba(63,107,53,0.22)] cursor-pointer"
                >
                  <PlusIcon className="h-4.5 w-4.5" />
                  {t.calendar.addResourceBtn}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAllMonths(true)}
                className="tap-scale flex-1 sm:flex-none sm:px-4 flex items-center justify-center gap-1.5 rounded-2xl bg-card border border-line hover:border-leaf-light text-mud py-3 text-sm font-bold cursor-pointer"
              >
                <CalendarIcon className="h-4 w-4 text-leaf" />
                {t.calendar.viewAllMonths}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-pending-soft/80 border border-pending/35 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-mud">
              <LockIcon className="h-4 w-4 text-pending shrink-0" />
              <span>
                {fmt(t.calendar.lockedBanner, {
                  date: formatLongDate(workshop1Date),
                })}
              </span>
            </div>
          )}

          {canBuildPlan && pendingPreCount > 0 && (
            <div className="rounded-2xl bg-pending-soft/65 border border-pending/30 px-3.5 py-2 text-xs font-medium text-mud">
              {fmt(
                pendingPreCount === 1
                  ? t.calendar.unfinishedPreSingular
                  : t.calendar.unfinishedPrePlural,
                { count: pendingPreCount }
              )}
            </div>
          )}

          {selectedDate && (
            <div className="flex items-center justify-between rounded-xl bg-leaf-pale border border-leaf-light px-3 py-2 text-xs text-leaf-dark">
              <span className="font-semibold">
                {fmt(t.calendar.filteringDate, {
                  date: formatShortDate(selectedDate),
                })}
              </span>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="font-bold underline cursor-pointer"
              >
                {t.calendar.showAll}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5 lg:gap-3">
        {visibleActivities.length === 0 ? (
          <div className="rounded-2xl bg-card border border-dashed border-line p-5 text-center">
            <p className="text-sm font-medium text-mud">
              {selectedDate ? t.calendar.emptyDate : t.calendar.emptyMonth}
            </p>
            {selectedDate ? (
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="mt-2 text-xs font-bold text-leaf underline cursor-pointer"
              >
                {t.calendar.viewAllActivities}
              </button>
            ) : canBuildPlan ? (
              <button
                type="button"
                onClick={() => setShowPicker(true)}
                className="mt-2 text-xs font-bold text-leaf underline cursor-pointer"
              >
                {t.calendar.addFirstResource}
              </button>
            ) : null}
          </div>
        ) : (
          visibleActivities.map((item) => {
            const isCompleted = item.status === "completed";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openActivity(item)}
                className={`tap-scale w-full text-left rounded-2xl border p-3.5 flex items-center gap-3 transition-colors cursor-pointer ${
                  isCompleted
                    ? "bg-card border-leaf-light/90"
                    : "bg-card border-pending/35"
                }`}
              >
                  <span
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    isCompleted
                      ? "bg-leaf-pale text-leaf-dark"
                      : "bg-pending-soft text-pending"
                  }`}
                >
                  {item.isCustom ? (
                    <SparkLeafIcon className="h-4.5 w-4.5" />
                  ) : (
                    <ResourceSectionIcon
                      icon={item.sectionIcon}
                      className="h-4.5 w-4.5"
                    />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-mud-soft">
                      {sectionLabelFor(item)}
                    </span>
                    {item.phase === "preworkshop" && (
                      <span className="rounded-full bg-cream-dark px-1.5 py-0.2 text-[9.5px] font-semibold text-mud">
                        {t.calendar.preworkshopBadge}
                      </span>
                    )}
                    {item.monthNumber && item.phase === "plan" && (
                      <span className="rounded-full bg-leaf-pale px-1.5 py-0.2 text-[9.5px] font-semibold text-leaf-dark">
                        {fmt(t.calendar.monthBadge, { n: item.monthNumber })}
                      </span>
                    )}
                  </div>
                  <p className="font-serif text-[14.5px] font-semibold text-mud truncate mt-0.5">
                    {item.title}
                  </p>
                  {item.isCustom && item.details && (
                    <p className="text-[11px] text-ink-muted truncate">
                      {item.details}
                    </p>
                  )}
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
                    ) : !isCompleted ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-pending bg-pending-soft/60 px-2.5 py-0.5 text-[10.5px] font-bold text-pending">
                        {t.calendar.schedule}
                      </span>
                    ) : null}
                    <span
                      className={`text-[10.5px] font-semibold ${
                        isCompleted ? "text-leaf" : "text-pending"
                      }`}
                    >
                      {isCompleted
                        ? item.isCustom
                          ? t.calendar.statusCompleted
                          : t.calendar.statusCompletedPts
                        : t.calendar.statusPending}
                    </span>
                  </div>
                </div>

                <span
                  aria-label={
                    isCompleted
                      ? t.calendar.statusCompleted
                      : t.calendar.statusPending
                  }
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
        </div>

        {/* Month Grid Card (top on all screens, full available width) */}
        <section className="order-1 rounded-3xl bg-card border border-line shadow-[0_6px_22px_rgba(107,74,50,0.06)] p-4">
        <div className="flex items-center justify-between gap-2 mb-4">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label={t.calendar.prevMonth}
            className="tap-scale inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream border border-line text-mud hover:bg-leaf-pale cursor-pointer"
          >
            <ChevronLeftIcon className="h-4.5 w-4.5" />
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <span className="rounded-full bg-cream border border-line px-3.5 py-1.5 font-serif text-[14px] md:text-[15px] font-bold text-mud truncate">
              {t.calendar.months[viewMonth]} {viewYear}
            </span>
            {!isViewingCurrentMonth && (
              <button
                type="button"
                onClick={handleGoToday}
                className="tap-scale rounded-full bg-leaf-pale border border-leaf-light px-2.5 py-1 text-[11px] font-bold text-leaf-dark hover:bg-leaf hover:text-cream whitespace-nowrap cursor-pointer"
              >
                {t.calendar.todayBtn}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label={t.calendar.nextMonth}
            className="tap-scale inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream border border-line text-mud hover:bg-leaf-pale cursor-pointer"
          >
            <ChevronRightIcon className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 mb-1.5">
          {t.calendar.weekdays.map((day) => (
            <div
              key={day}
              className="text-center text-[10.5px] font-bold uppercase tracking-wider text-mud-soft py-1"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {cells.map((cell) => {
            const dayItems = activitiesByDate.get(cell.dateKey) ?? [];
            const hasCompleted = dayItems.some((a) => a.status === "completed");
            const hasPending = dayItems.some((a) => a.status === "pending");
            const isToday = cell.dateKey === todayIST;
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
                        title={t.calendar.legendCompleted}
                        className="inline-flex h-3 w-3 items-center justify-center rounded-full bg-leaf text-cream"
                      >
                        <CheckIcon className="h-2 w-2" />
                      </span>
                    )}
                    {hasPending && (
                      <span
                        title={t.calendar.legendPending}
                        className="h-2 w-2 rounded-full bg-pending"
                      />
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4 pt-3 border-t border-line/70 flex items-center justify-center gap-5 text-[11px] font-medium text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-leaf text-cream">
              <CheckIcon className="h-2.5 w-2.5" />
            </span>
            {t.calendar.legendCompleted}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-pending" />
            {t.calendar.legendPending}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full ring-2 ring-mud" />
            {t.calendar.legendToday}
          </span>
        </div>
      </section>
      </div>

      {/* Activity Detail & Reflection Modal */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPendingAction && setActiveItem(null)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-8 md:pb-6 shadow-2xl space-y-4"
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
                      <CheckIcon className="h-3 w-3" /> {t.calendar.modalCompletedBadge}
                    </>
                  ) : (
                    t.calendar.modalPendingBadge
                  )}
                </span>
                <h3 className="mt-2 font-serif text-lg font-bold text-mud">
                  {activeItem.contentType === "question" &&
                  activeItem.status === "completed" &&
                  activeItem.reflection?.questionSnapshot
                    ? activeItem.reflection.questionSnapshot
                    : activeItem.title}
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  {sectionLabelFor(activeItem)} •{" "}
                  {activeItem.phase === "preworkshop"
                    ? t.calendar.preworkshopBadge
                    : fmt(t.calendar.monthBadge, {
                        n: activeItem.monthNumber ?? 1,
                      })}
                </p>
                {activeItem.isCustom && activeItem.details && (
                  <p className="mt-1 text-xs text-ink-muted">{activeItem.details}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                aria-label={t.common.close}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {activeItem.contentType === "action" && activeItem.instructions && (
              <div className="rounded-2xl bg-cream border border-line p-3.5 space-y-1">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-leaf-dark">
                  {t.calendar.instructionsLabel}
                </p>
                <p className="text-xs leading-relaxed text-ink whitespace-pre-wrap">
                  {activeItem.instructions}
                </p>
              </div>
            )}

            {activeItem.link && (
              <a
                href={activeItem.link}
                target="_blank"
                rel="noopener noreferrer"
                className="tap-scale inline-flex items-center gap-2 rounded-xl bg-cream border border-line px-3.5 py-2 text-xs font-bold text-leaf hover:bg-leaf-pale"
              >
                <ExternalLinkIcon className="h-3.5 w-3.5" />
                {t.calendar.openResourceLink}
              </a>
            )}

            {/* Editable fields for incomplete custom activities */}
            {activeItem.isCustom &&
              activeItem.customActivityId &&
              activeItem.status === "pending" && (() => {
                const range = getPlanMonthRange(
                  workshop1Date,
                  activeItem.monthNumber ?? 1
                );
                return (
                  <div className="rounded-2xl bg-cream border border-line p-3.5 space-y-2.5">
                    <div>
                      <label className="block text-[10.5px] font-bold uppercase tracking-wider text-mud-soft mb-1">
                        {t.calendar.editActivityTitle}
                      </label>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        maxLength={160}
                        className="w-full rounded-xl bg-card border border-line px-3 py-2 text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold uppercase tracking-wider text-mud-soft mb-1">
                        {t.calendar.editActivityDetails}
                      </label>
                      <input
                        type="text"
                        value={editDetails}
                        onChange={(e) => setEditDetails(e.target.value)}
                        maxLength={400}
                        className="w-full rounded-xl bg-card border border-line px-3 py-2 text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        min={range?.startDate}
                        max={range?.endDate}
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="flex-1 min-w-[140px] rounded-xl bg-card border border-line px-3 py-2 text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
                      />
                      <button
                        type="button"
                        disabled={isPendingAction}
                        onClick={handleSaveCustomEdit}
                        className="rounded-xl bg-mud px-3 py-2 text-xs font-bold text-cream disabled:opacity-60 cursor-pointer"
                      >
                        {t.calendar.saveActivityChanges}
                      </button>
                      {activeItem.scheduledDate && (
                        <button
                          type="button"
                          disabled={isPendingAction}
                          onClick={handleRemoveDate}
                          className="rounded-xl bg-card border border-line px-2.5 py-2 text-xs font-bold text-pending hover:bg-pending-soft disabled:opacity-60 cursor-pointer"
                        >
                          {t.calendar.removeDate}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

            {!activeItem.isCustom &&
              activeItem.phase === "plan" &&
              activeItem.planItemId &&
              activeItem.status === "pending" && (() => {
                const range = getPlanMonthRange(
                  workshop1Date,
                  activeItem.monthNumber ?? 1
                );
                return (
                  <div className="rounded-2xl bg-cream border border-line p-3.5 space-y-2">
                    <label
                      htmlFor="edit-plan-date"
                      className="block text-[11px] font-bold uppercase tracking-wider text-mud-soft"
                    >
                      {activeItem.scheduledDate
                        ? t.calendar.changeDate
                        : t.calendar.schedule}
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id="edit-plan-date"
                        type="date"
                        min={range?.startDate}
                        max={range?.endDate}
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="flex-1 min-w-[140px] rounded-xl bg-card border border-line px-3 py-2 text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
                      />
                      <button
                        type="button"
                        disabled={isPendingAction}
                        onClick={handleSaveDate}
                        className="rounded-xl bg-mud px-3 py-2 text-xs font-bold text-cream disabled:opacity-60 cursor-pointer"
                      >
                        {t.common.save}
                      </button>
                      {activeItem.scheduledDate && (
                        <button
                          type="button"
                          disabled={isPendingAction}
                          onClick={handleRemoveDate}
                          className="rounded-xl bg-card border border-line px-2.5 py-2 text-xs font-bold text-pending hover:bg-pending-soft disabled:opacity-60 cursor-pointer"
                        >
                          {t.calendar.removeDate}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

            <div className="space-y-2">
              <label
                htmlFor="reflection-input"
                className="block text-[11px] font-bold uppercase tracking-wider text-leaf-dark"
              >
                {activeItem.status === "completed"
                  ? fmt(t.calendar.savedReflectionLabel, {
                      date: formatShortDate(activeItem.reflection!.submittedAt),
                    })
                  : activeItem.contentType === "question"
                  ? t.calendar.writeAnswerLabel
                  : t.calendar.writeReflectionLabel}
              </label>
              {activeItem.isCustom && activeItem.status === "completed" ? (
                <div className="rounded-2xl bg-cream border border-line p-3.5 text-sm leading-relaxed text-ink whitespace-pre-wrap">
                  {activeItem.reflection?.note}
                </div>
              ) : (
                <>
                  <textarea
                    id="reflection-input"
                    rows={4}
                    value={reflectionText}
                    onChange={(e) => setReflectionText(e.target.value)}
                    placeholder={
                      activeItem.contentType === "question"
                        ? t.calendar.answerPlaceholder
                        : t.calendar.reflectionPlaceholder
                    }
                    className="w-full rounded-2xl bg-cream border border-line p-3.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                  />
                  <p className="text-[11px] leading-snug text-ink-muted">
                    {t.calendar.reflectionAdminNotice}
                  </p>
                </>
              )}
            </div>

            {modalError && (
              <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-semibold text-pending">
                {modalError}
              </p>
            )}

            <div className="flex items-center gap-2">
              {activeItem.isCustom && activeItem.status === "completed" ? (
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="tap-scale flex-1 rounded-2xl bg-leaf hover:bg-leaf-dark py-3 text-sm font-bold text-cream cursor-pointer"
                >
                  {t.common.close}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isPendingAction}
                  onClick={handleSaveReflection}
                  className="tap-scale flex-1 rounded-2xl bg-leaf hover:bg-leaf-dark py-3 text-sm font-bold text-cream disabled:opacity-60 cursor-pointer"
                >
                  {isPendingAction
                    ? t.common.saving
                    : activeItem.status === "completed"
                    ? t.calendar.updateReflection
                    : activeItem.isCustom
                    ? t.calendar.saveCustomReflection
                    : t.calendar.saveAndComplete}
                </button>
              )}

              {activeItem.phase === "plan" &&
                (activeItem.planItemId || activeItem.customActivityId) &&
                activeItem.status === "pending" && (
                  <button
                    type="button"
                    disabled={isPendingAction}
                    onClick={handleRemoveItem}
                    aria-label={
                      activeItem.isCustom
                        ? t.calendar.deleteActivity
                        : t.calendar.removeFromPlan
                    }
                    title={
                      activeItem.isCustom
                        ? t.calendar.deleteActivity
                        : t.calendar.removeFromPlan
                    }
                    className="tap-scale inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cream border border-line text-mud hover:bg-pending-soft hover:text-pending cursor-pointer"
                  >
                    <TrashIcon className="h-4.5 w-4.5" />
                  </button>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Two-step Add to 12-Month Plan Modal (no date inputs) */}
      {showPicker && (
        <PlanMonthPickerModal
          activities={activities}
          resources={resources}
          sections={sections}
          workshop1Date={workshop1Date}
          onClose={() => setShowPicker(false)}
        />
      )}

      {/* View All 12 Months Modal */}
      {showAllMonths && (
        <div
          className="fixed inset-0 z-40 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowAllMonths(false)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-3xl max-h-[90dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-card border border-line shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-start justify-between gap-2 px-5 pt-4 pb-3 border-b border-line/70">
              <div>
                <h3 className="font-serif text-lg font-bold text-mud">
                  {t.calendar.allMonthsTitle}
                </h3>
                <p className="text-xs text-ink-muted">
                  {t.calendar.allMonthsSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllMonths(false)}
                aria-label={t.common.close}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-5 space-y-4 pb-8">
              {Array.from({ length: 12 }, (_, idx) => {
                const monthNumber = idx + 1;
                const range = getPlanMonthRange(workshop1Date, monthNumber);
                const monthItems = activities.filter(
                  (a) => a.phase === "plan" && (a.monthNumber ?? 1) === monthNumber
                );
                const doneCount = monthItems.filter(
                  (a) => a.status === "completed"
                ).length;
                const pendCount = monthItems.length - doneCount;

                return (
                  <section
                    key={monthNumber}
                    className="rounded-2xl bg-cream border border-line p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="font-serif text-sm font-bold text-mud">
                          {fmt(t.journey.monthLabel, { n: monthNumber })}
                          {range ? ` • ${range.label}` : ""}
                        </h4>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
                        <span className="rounded-full bg-leaf-pale px-2 py-0.5 text-leaf-dark">
                          {fmt(t.calendar.doneCountShort, { count: doneCount })}
                        </span>
                        <span className="rounded-full bg-pending-soft px-2 py-0.5 text-pending">
                          {fmt(t.calendar.pendingCountShort, { count: pendCount })}
                        </span>
                      </div>
                    </div>

                    {monthItems.length === 0 ? (
                      <p className="text-xs text-ink-muted">
                        {t.calendar.noItemsInMonth}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {monthItems.map((item) => {
                          const isCompleted = item.status === "completed";
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => openActivity(item)}
                              className="tap-scale w-full text-left rounded-xl bg-card border border-line hover:border-leaf-light px-3 py-2 flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-mud-soft">
                                  {sectionLabelFor(item)}
                                </p>
                                <p className="text-xs font-bold text-mud truncate">
                                  {item.title}
                                </p>
                              </div>
                              <div className="shrink-0 flex items-center gap-1.5">
                                {isCompleted && item.scheduledDate && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-leaf-pale px-2 py-0.5 text-[10px] font-semibold text-leaf-dark">
                                    <CalendarIcon className="h-2.5 w-2.5" />
                                    {formatShortDate(item.scheduledDate)}
                                  </span>
                                )}
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    isCompleted
                                      ? "bg-leaf-pale text-leaf-dark"
                                      : item.scheduledDate
                                      ? "bg-pending-soft text-pending"
                                      : "border border-dashed border-pending text-pending"
                                  }`}
                                >
                                  {isCompleted
                                    ? t.calendar.statusCompleted
                                    : item.scheduledDate
                                    ? formatShortDate(item.scheduledDate)
                                    : t.calendar.notScheduled}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
