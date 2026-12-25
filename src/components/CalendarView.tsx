"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  addPlanItemAction,
  completeWithReflectionAction,
  removePlanItemAction,
  updatePlanDateAction,
} from "@/app/actions/journey";
import {
  ArticleIcon,
  BookIcon,
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  ExternalLinkIcon,
  LockIcon,
  MovieIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  VideoIcon,
} from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import { buildMonthGrid, formatShortDate } from "@/lib/calendar";
import { formatLongDate } from "@/lib/dates";
import { fmt } from "@/lib/i18n";
import type {
  ActivityItem,
  JourneyPhase,
  ResourceItem,
  ResourceType,
} from "@/types/nirman";

interface CalendarViewProps {
  activities: ActivityItem[];
  resources: ResourceItem[];
  todayIST: string;
  phase: JourneyPhase;
  workshop1Date: string | null;
}

const FILTER_KEYS: ("all" | ResourceType)[] = [
  "all",
  "book",
  "movie",
  "article",
  "video",
];

function ResourceIcon({ type }: { type: ResourceType }) {
  if (type === "book") return <BookIcon className="h-4.5 w-4.5" />;
  if (type === "movie") return <MovieIcon className="h-4.5 w-4.5" />;
  if (type === "video") return <VideoIcon className="h-4.5 w-4.5" />;
  return <ArticleIcon className="h-4.5 w-4.5" />;
}

export function CalendarView({
  activities,
  resources,
  todayIST,
  phase,
  workshop1Date,
}: CalendarViewProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [isPendingAction, startTransition] = useTransition();

  const initialYear = Number(todayIST.slice(0, 4)) || 2026;
  const initialMonth = (Number(todayIST.slice(5, 7)) || 12) - 1;

  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonth, setViewMonth] = useState(initialMonth);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [activeItem, setActiveItem] = useState<ActivityItem | null>(null);
  const [reflectionText, setReflectionText] = useState("");
  const [editDate, setEditDate] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);

  const [showPicker, setShowPicker] = useState(false);
  const [typeFilter, setTypeFilter] = useState<"all" | ResourceType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedResource, setSelectedResource] = useState<ResourceItem | null>(null);
  const [pickDate, setPickDate] = useState(todayIST);
  const [pickerError, setPickerError] = useState<string | null>(null);

  const canBuildPlan = phase !== "preworkshop";

  const alreadyPlannedResourceIds = useMemo(
    () => new Set(activities.map((a) => a.resourceId)),
    [activities]
  );

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((r) => {
      if (typeFilter !== "all" && r.type !== typeFilter) return false;
      if (q && !r.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [resources, typeFilter, searchQuery]);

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

  function openActivity(item: ActivityItem) {
    setActiveItem(item);
    setReflectionText(item.reflection?.note ?? "");
    setEditDate(item.scheduledDate ?? "");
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

  function handleSaveReflection() {
    if (!activeItem) return;
    setModalError(null);
    startTransition(async () => {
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
    if (!activeItem?.planItemId) return;
    setModalError(null);
    startTransition(async () => {
      const res = await removePlanItemAction(activeItem.planItemId!);
      if (!res.ok) {
        setModalError(res.error ?? t.calendar.errorRemoveItem);
        return;
      }
      setActiveItem(null);
      router.refresh();
    });
  }

  function handleAddToPlan() {
    if (!selectedResource) return;
    setPickerError(null);
    startTransition(async () => {
      const res = await addPlanItemAction({
        resourceId: selectedResource.id,
        plannedDate: pickDate || null,
      });
      if (!res.ok) {
        setPickerError(res.error ?? t.calendar.errorAddResource);
        return;
      }
      setSelectedResource(null);
      setShowPicker(false);
      setSearchQuery("");
      router.refresh();
    });
  }

  const completedCount = activities.filter((a) => a.status === "completed").length;
  const pendingCount = activities.filter((a) => a.status === "pending").length;
  const pendingPreCount = activities.filter(
    (a) => a.phase === "preworkshop" && a.status === "pending"
  ).length;

  return (
    <div className="px-4 md:px-6 lg:px-8 py-4 lg:py-6 space-y-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg font-bold text-mud">
            {phase === "preworkshop"
              ? t.calendar.preworkshopHeading
              : t.calendar.planHeading}
          </h2>
          <p className="text-xs text-ink-muted">
            {phase === "preworkshop"
              ? fmt(t.calendar.preworkshopSub, {
                  date: formatLongDate(workshop1Date),
                })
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

      {/* Side-by-side on laptop: activities left, sticky month grid right */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-5 lg:gap-6 items-start">
        <div className="space-y-4 min-w-0">
          {canBuildPlan ? (
            <button
              type="button"
              onClick={() => {
                setShowPicker(true);
                setPickerError(null);
                setSelectedResource(null);
              }}
              className="tap-scale w-full md:w-auto md:px-5 flex items-center justify-center gap-2 rounded-2xl bg-leaf hover:bg-leaf-dark text-cream py-3 text-sm font-bold shadow-[0_6px_16px_rgba(63,107,53,0.22)] cursor-pointer"
            >
              <PlusIcon className="h-4.5 w-4.5" />
              {t.calendar.addResourceBtn}
            </button>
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
              {selectedDate ? t.calendar.emptyDate : t.calendar.emptyPlan}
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
                  <ResourceIcon type={item.type} />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-mud-soft">
                      {t.common.resourceTypes[item.type]}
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
                        {t.calendar.schedule}
                      </span>
                    )}
                    <span
                      className={`text-[10.5px] font-semibold ${
                        isCompleted ? "text-leaf" : "text-pending"
                      }`}
                    >
                      {isCompleted
                        ? t.calendar.statusCompletedPts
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

        {/* Month Grid Card (sticky on laptop) */}
        <section className="rounded-3xl bg-card border border-line shadow-[0_6px_22px_rgba(107,74,50,0.06)] p-4 lg:sticky lg:top-20">
        <div className="flex items-center justify-between gap-2 mb-4">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label={t.calendar.prevMonth}
            className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-full bg-cream border border-line text-mud hover:bg-leaf-pale cursor-pointer"
          >
            <ChevronLeftIcon className="h-4.5 w-4.5" />
          </button>

          <span className="rounded-full bg-cream border border-line px-4 py-1.5 font-serif text-[15px] font-bold text-mud">
            {t.calendar.months[viewMonth]} {viewYear}
          </span>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label={t.calendar.nextMonth}
            className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-full bg-cream border border-line text-mud hover:bg-leaf-pale cursor-pointer"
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
                  {activeItem.title}
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  {t.common.resourceTypes[activeItem.type]} •{" "}
                  {activeItem.phase === "preworkshop"
                    ? t.calendar.preworkshopBadge
                    : fmt(t.calendar.monthBadge, {
                        n: activeItem.monthNumber ?? 1,
                      })}
                </p>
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

            {activeItem.phase === "plan" && activeItem.planItemId && (
              <div className="rounded-2xl bg-cream border border-line p-3.5 space-y-2">
                <label
                  htmlFor="edit-plan-date"
                  className="block text-[11px] font-bold uppercase tracking-wider text-mud-soft"
                >
                  {t.calendar.scheduledDateLabel}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="edit-plan-date"
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="flex-1 rounded-xl bg-card border border-line px-3 py-2 text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
                  />
                  <button
                    type="button"
                    disabled={isPendingAction}
                    onClick={handleSaveDate}
                    className="rounded-xl bg-mud px-3 py-2 text-xs font-bold text-cream disabled:opacity-60 cursor-pointer"
                  >
                    {t.common.save}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label
                htmlFor="reflection-input"
                className="block text-[11px] font-bold uppercase tracking-wider text-leaf-dark"
              >
                {activeItem.status === "completed"
                  ? fmt(t.calendar.savedReflectionLabel, {
                      date: formatShortDate(activeItem.reflection!.submittedAt),
                    })
                  : t.calendar.writeReflectionLabel}
              </label>
              <textarea
                id="reflection-input"
                rows={4}
                value={reflectionText}
                onChange={(e) => setReflectionText(e.target.value)}
                placeholder={t.calendar.reflectionPlaceholder}
                className="w-full rounded-2xl bg-cream border border-line p-3.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
              />
              <p className="text-[11px] leading-snug text-ink-muted">
                {t.calendar.reflectionAdminNotice}
              </p>
            </div>

            {modalError && (
              <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-semibold text-pending">
                {modalError}
              </p>
            )}

            <div className="flex items-center gap-2">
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
                  : t.calendar.saveAndComplete}
              </button>

              {activeItem.phase === "plan" &&
                activeItem.planItemId &&
                activeItem.status === "pending" && (
                  <button
                    type="button"
                    disabled={isPendingAction}
                    onClick={handleRemoveItem}
                    aria-label={t.calendar.removeFromPlan}
                    title={t.calendar.removeFromPlan}
                    className="tap-scale inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cream border border-line text-mud hover:bg-pending-soft hover:text-pending cursor-pointer"
                  >
                    <TrashIcon className="h-4.5 w-4.5" />
                  </button>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Add Resource to 12-Month Plan Modal */}
      {showPicker && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPendingAction && setShowPicker(false)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-xl max-h-[90dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-line/70">
              <div>
                <h3 className="font-serif text-lg font-bold text-mud">
                  {t.calendar.pickerTitle}
                </h3>
                <p className="text-xs text-ink-muted">
                  {t.calendar.pickerSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPicker(false)}
                aria-label={t.common.close}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {selectedResource ? (
              <div className="pt-4 space-y-4">
                <div className="rounded-2xl bg-cream border border-line p-3.5">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-leaf-dark">
                    {t.common.resourceTypes[selectedResource.type]}
                  </span>
                  <p className="mt-0.5 font-serif text-base font-bold text-mud">
                    {selectedResource.title}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="pick-date"
                    className="block text-[11px] font-bold uppercase tracking-wider text-mud-soft mb-1.5"
                  >
                    {t.calendar.plannedDateOptional}
                  </label>
                  <input
                    id="pick-date"
                    type="date"
                    value={pickDate}
                    onChange={(e) => setPickDate(e.target.value)}
                    className="w-full rounded-2xl bg-cream border border-line px-4 py-3 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
                  />
                </div>

                {pickerError && (
                  <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-semibold text-pending">
                    {pickerError}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedResource(null)}
                    className="rounded-2xl bg-cream border border-line px-4 py-3 text-sm font-bold text-mud cursor-pointer"
                  >
                    {t.common.back}
                  </button>
                  <button
                    type="button"
                    disabled={isPendingAction}
                    onClick={handleAddToPlan}
                    className="tap-scale flex-1 rounded-2xl bg-leaf hover:bg-leaf-dark py-3 text-sm font-bold text-cream disabled:opacity-60 cursor-pointer"
                  >
                    {isPendingAction ? t.calendar.adding : t.calendar.saveToPlan}
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-3 flex flex-col min-h-0 flex-1 space-y-3">
                <div className="relative">
                  <SearchIcon className="h-4 w-4 text-mud-soft absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.calendar.searchPlaceholder}
                    className="w-full rounded-2xl bg-cream border border-line pl-10 pr-4 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {FILTER_KEYS.map((key) => {
                    const active = typeFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setTypeFilter(key)}
                        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                          active
                            ? "bg-leaf text-cream border-leaf"
                            : "bg-cream text-mud border-line hover:border-leaf-light"
                        }`}
                      >
                        {t.common.resourceTypesPlural[key]}
                      </button>
                    );
                  })}
                </div>

                <div className="overflow-y-auto space-y-1.5 pr-1 max-h-[48dvh]">
                  {filteredResources.length === 0 ? (
                    <p className="py-8 text-center text-xs text-ink-muted">
                      {t.calendar.noMatches}
                    </p>
                  ) : (
                    filteredResources.slice(0, 80).map((resource) => {
                      const added = alreadyPlannedResourceIds.has(resource.id);
                      return (
                        <button
                          key={resource.id}
                          type="button"
                          disabled={added}
                          onClick={() => {
                            setSelectedResource(resource);
                            setPickDate(todayIST);
                          }}
                          className={`w-full text-left rounded-2xl border p-3 flex items-center gap-3 transition-colors ${
                            added
                              ? "bg-cream/60 border-line/60 opacity-60 cursor-not-allowed"
                              : "bg-cream border-line hover:border-leaf-light cursor-pointer"
                          }`}
                        >
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-leaf-pale text-leaf-dark">
                            <ResourceIcon type={resource.type} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-mud-soft">
                              {t.common.resourceTypes[resource.type]}
                            </p>
                            <p className="text-sm font-semibold text-mud truncate">
                              {resource.title}
                            </p>
                          </div>
                          <span className="text-[11px] font-bold text-leaf shrink-0">
                            {added ? t.calendar.addedLabel : t.calendar.pickLabel}
                          </span>
                        </button>
                      );
                    })
                  )}
                  {filteredResources.length > 80 && (
                    <p className="py-2 text-center text-[11px] text-ink-muted">
                      {fmt(t.calendar.showingFirst, {
                        total: filteredResources.length,
                      })}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
