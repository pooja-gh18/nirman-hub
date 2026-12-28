"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { saveMonthPlanBatchAction } from "@/app/actions/journey";
import {
  CheckIcon,
  ChevronLeftIcon,
  CloseIcon,
  SearchIcon,
  TrashIcon,
} from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import {
  ResourceSectionIcon,
  getLocalizedSectionName,
} from "@/components/ResourceSectionIcon";
import { getPlanMonthRange, type PlanMonthRange } from "@/lib/dates";
import { fmt } from "@/lib/i18n";
import type { ActivityItem, ResourceItem, ResourceSection } from "@/types/nirman";

interface PlanMonthPickerModalProps {
  activities: ActivityItem[];
  resources: ResourceItem[];
  sections: ResourceSection[];
  workshop1Date: string | null;
  onClose: () => void;
}

interface CustomDraftRow {
  clientKey: string;
  title: string;
  details: string;
}

function makeDraftRow(): CustomDraftRow {
  return {
    clientKey:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    title: "",
    details: "",
  };
}

export function PlanMonthPickerModal({
  activities,
  resources,
  sections,
  workshop1Date,
  onClose,
}: PlanMonthPickerModalProps) {
  const router = useRouter();
  const { language, t } = useLanguage();
  const [isPending, startTransition] = useTransition();

  const activeSections = useMemo(
    () => sections.filter((s) => s.isActive),
    [sections]
  );

  const [selectedMonthNum, setSelectedMonthNum] = useState<number | null>(null);
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedResourceIds, setSelectedResourceIds] = useState<string[]>([]);
  const [customRows, setCustomRows] = useState<CustomDraftRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const monthRanges = useMemo(() => {
    const list: PlanMonthRange[] = [];
    for (let m = 1; m <= 12; m += 1) {
      const r = getPlanMonthRange(workshop1Date, m);
      if (r) list.push(r);
    }
    return list;
  }, [workshop1Date]);

  const countByMonth = useMemo(() => {
    const map = new Map<number, number>();
    for (const a of activities) {
      if (a.phase !== "plan") continue;
      const m = a.monthNumber ?? 1;
      map.set(m, (map.get(m) ?? 0) + 1);
    }
    return map;
  }, [activities]);

  const alreadyPlannedResourceIds = useMemo(
    () =>
      new Set(
        activities
          .filter((a) => !a.isCustom && a.resourceId)
          .map((a) => a.resourceId)
      ),
    [activities]
  );

  const activeRange = useMemo(
    () => monthRanges.find((r) => r.monthNumber === selectedMonthNum) ?? null,
    [monthRanges, selectedMonthNum]
  );

  function openMonth(range: PlanMonthRange) {
    setSelectedMonthNum(range.monthNumber);
    setSelectedResourceIds([]);
    setCustomRows([makeDraftRow()]);
    setSectionFilter("all");
    setSearchQuery("");
    setError(null);
  }

  function toggleResource(resourceId: string) {
    setError(null);
    setSelectedResourceIds((prev) =>
      prev.includes(resourceId)
        ? prev.filter((id) => id !== resourceId)
        : [...prev, resourceId]
    );
  }

  function updateCustomRow(
    clientKey: string,
    patch: Partial<Pick<CustomDraftRow, "title" | "details">>
  ) {
    setCustomRows((prev) =>
      prev.map((row) => (row.clientKey === clientKey ? { ...row, ...patch } : row))
    );
  }

  function removeCustomRow(clientKey: string) {
    setCustomRows((prev) => prev.filter((row) => row.clientKey !== clientKey));
  }

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((r) => {
      if (sectionFilter !== "all" && r.sectionId !== sectionFilter) return false;
      if (q && !r.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [resources, sectionFilter, searchQuery]);

  const nonEmptyCustomRows = customRows.filter(
    (r) => r.title.trim().length > 0 || r.details.trim().length > 0
  );
  const totalDraftCount = selectedResourceIds.length + nonEmptyCustomRows.length;

  function handleSave() {
    if (!activeRange) return;
    setError(null);

    if (selectedResourceIds.length === 0 && nonEmptyCustomRows.length === 0) {
      setError(t.calendar.selectAtLeastOne);
      return;
    }

    for (const row of nonEmptyCustomRows) {
      if (!row.title.trim()) {
        setError(t.calendar.errorMissingCustomTitle);
        return;
      }
    }

    startTransition(async () => {
      const res = await saveMonthPlanBatchAction({
        monthNumber: activeRange.monthNumber,
        resourcePicks: selectedResourceIds.map((resourceId) => ({
          resourceId,
          plannedDate: null,
        })),
        customActivities: nonEmptyCustomRows.map((row) => ({
          title: row.title.trim(),
          details: row.details.trim() || null,
          plannedDate: null,
          clientKey: row.clientKey,
        })),
      });

      if (!res.ok) {
        setError(res.error ?? t.calendar.errorAddResource);
        return;
      }

      router.refresh();
      onClose();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
      role="dialog"
      aria-modal="true"
      onClick={() => !isPending && onClose()}
    >
      <div
        className="w-full max-w-[430px] md:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-card border border-line shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-start justify-between gap-2 px-5 pt-4 pb-3 border-b border-line/70">
          <div className="flex items-start gap-2 min-w-0">
            {activeRange && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  setSelectedMonthNum(null);
                  setError(null);
                }}
                aria-label={t.calendar.backToMonths}
                className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream border border-line text-mud hover:bg-cream-dark cursor-pointer"
              >
                <ChevronLeftIcon className="h-4.5 w-4.5" />
              </button>
            )}
            <div className="min-w-0">
              <h3 className="font-serif text-lg font-bold text-mud truncate">
                {activeRange
                  ? `${fmt(t.journey.monthLabel, { n: activeRange.monthNumber })} • ${activeRange.label}`
                  : t.calendar.pickerTitle}
              </h3>
              <p className="text-xs text-ink-muted">
                {activeRange
                  ? t.calendar.scheduleLaterHint
                  : t.calendar.chooseMonthSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            aria-label={t.common.close}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {!activeRange ? (
          /* Step 1: 12 Plan Months Grid */
          <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-5 pb-8">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {monthRanges.map((range) => {
                const count = countByMonth.get(range.monthNumber) ?? 0;
                return (
                  <button
                    key={range.monthNumber}
                    type="button"
                    onClick={() => openMonth(range)}
                    className="tap-scale rounded-2xl bg-cream border border-line hover:border-leaf hover:bg-leaf-pale/40 p-3 text-left flex flex-col justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-bold text-leaf-dark">
                        {fmt(t.journey.monthLabel, { n: range.monthNumber })}
                      </p>
                      <p className="font-serif text-base font-bold text-mud leading-tight">
                        {range.label}
                      </p>
                    </div>
                    <span
                      className={`inline-flex w-fit rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        count > 0
                          ? "bg-leaf-pale text-leaf-dark"
                          : "bg-card border border-line text-ink-muted"
                      }`}
                    >
                      {fmt(t.calendar.monthActivityCount, { count })}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* Step 2: ONE scrollable screen with BOTH Resources & My activities (no date inputs) */
          <>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-5 space-y-5">
              {error && (
                <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-semibold text-pending">
                  {error}
                </p>
              )}

              {/* Section 1: Resources */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-serif text-base font-bold text-mud">
                    {t.calendar.resourcesSection}
                  </h4>
                  {selectedResourceIds.length > 0 && (
                    <span className="rounded-full bg-leaf-pale px-2.5 py-0.5 text-[10.5px] font-bold text-leaf-dark">
                      {fmt(t.calendar.selectedCountLabel, {
                        count: selectedResourceIds.length,
                      })}
                    </span>
                  )}
                </div>

                {/* Search */}
                <div className="relative">
                  <SearchIcon className="h-4 w-4 text-mud-soft absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.calendar.searchPlaceholder}
                    className="w-full rounded-2xl bg-cream border border-line pl-9 pr-3 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                  />
                </div>

                {/* Dynamic Section filters */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={() => setSectionFilter("all")}
                    className={`tap-scale rounded-full px-3 py-1 text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                      sectionFilter === "all"
                        ? "bg-leaf text-cream border-leaf"
                        : "bg-cream text-mud border-line hover:border-leaf-light"
                    }`}
                  >
                    {t.common.resourceTypesPlural.all}
                  </button>
                  {activeSections.map((sec) => {
                    const active = sectionFilter === sec.id;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setSectionFilter(sec.id)}
                        className={`tap-scale inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                          active
                            ? "bg-leaf text-cream border-leaf"
                            : "bg-cream text-mud border-line hover:border-leaf-light"
                        }`}
                      >
                        <ResourceSectionIcon icon={sec.icon} className="h-3 w-3" />
                        {getLocalizedSectionName(sec, language)}
                      </button>
                    );
                  })}
                </div>

                {/* Resource list (selections preserved across search/filter!) */}
                <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                  {filteredResources.length === 0 ? (
                    <p className="py-4 text-center text-xs text-ink-muted">
                      {t.calendar.noMatches}
                    </p>
                  ) : (
                    filteredResources.slice(0, 80).map((res) => {
                      const isPicked = selectedResourceIds.includes(res.id);
                      const alreadyPlanned = alreadyPlannedResourceIds.has(res.id);
                      const secObj = sections.find((s) => s.id === res.sectionId);
                      const secLabel = secObj
                        ? getLocalizedSectionName(secObj, language)
                        : res.sectionName ?? "Resource";
                      return (
                        <button
                          key={res.id}
                          type="button"
                          onClick={() => toggleResource(res.id)}
                          className={`w-full rounded-2xl border p-2.5 flex items-center justify-between gap-2.5 text-left cursor-pointer ${
                            isPicked
                              ? "bg-leaf-pale/45 border-leaf"
                              : "bg-cream border-line hover:border-leaf-light"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                                isPicked
                                  ? "bg-leaf text-cream"
                                  : "bg-card border border-line text-mud"
                              }`}
                            >
                              {isPicked ? (
                                <CheckIcon className="h-4 w-4" />
                              ) : (
                                <ResourceSectionIcon
                                  icon={res.sectionIcon}
                                  className="h-4 w-4"
                                />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-mud truncate">
                                {res.title}
                              </p>
                              <p className="text-[10.5px] text-ink-muted">
                                {secLabel}
                                {alreadyPlanned ? ` • ${t.calendar.addedLabel}` : ""}
                              </p>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                  {filteredResources.length > 80 && (
                    <p className="text-center text-[11px] text-ink-muted pt-1">
                      {fmt(t.calendar.showingFirst, {
                        total: filteredResources.length,
                      })}
                    </p>
                  )}
                </div>
              </section>

              {/* Section 2: My activities */}
              <section className="pt-4 border-t border-line/80 space-y-3">
                <div>
                  <h4 className="font-serif text-base font-bold text-mud">
                    {t.calendar.myActivitiesSection}
                  </h4>
                  <p className="text-[11px] text-ink-muted">
                    {t.calendar.noPointsCountsProgress}
                  </p>
                </div>

                <div className="space-y-2.5">
                  {customRows.map((row) => (
                    <div
                      key={row.clientKey}
                      className="rounded-2xl bg-cream border border-line p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={row.title}
                          onChange={(e) =>
                            updateCustomRow(row.clientKey, { title: e.target.value })
                          }
                          placeholder={t.calendar.activityTitlePlaceholder}
                          maxLength={160}
                          className="flex-1 rounded-xl bg-card border border-line px-3 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                        />
                        {customRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeCustomRow(row.clientKey)}
                            aria-label={t.common.remove}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-card border border-line text-mud hover:bg-pending-soft hover:text-pending cursor-pointer"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        value={row.details}
                        onChange={(e) =>
                          updateCustomRow(row.clientKey, {
                            details: e.target.value,
                          })
                        }
                        placeholder={t.calendar.activityDetailsPlaceholder}
                        maxLength={400}
                        className="w-full rounded-xl bg-card border border-line px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                      />
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setCustomRows((prev) => [...prev, makeDraftRow()])
                  }
                  className="tap-scale rounded-xl bg-card border border-dashed border-leaf/60 px-3.5 py-2 text-xs font-bold text-leaf-dark hover:bg-leaf-pale/40 cursor-pointer"
                >
                  {t.calendar.addAnotherActivity}
                </button>
              </section>
            </div>

            {/* Sticky Footer Save Button */}
            <div className="shrink-0 bg-card border-t border-line px-5 py-3 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                disabled={isPending || totalDraftCount === 0}
                onClick={handleSave}
                className="tap-scale w-full rounded-2xl bg-leaf hover:bg-leaf-dark py-3 text-sm font-bold text-cream shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {isPending
                  ? t.calendar.savingMonth
                  : fmt(t.calendar.saveToMonth, { n: activeRange.monthNumber })}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
