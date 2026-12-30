"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  addPreworkshopItemAction,
  createBatchAction,
  getYouthReflectionsForAdminAction,
  removePreworkshopItemAction,
  updateBatchAction,
} from "@/app/actions/admin";
import { replyToReflectionAction } from "@/app/actions/notifications";
import { AdminAnnouncementsPanel } from "@/components/AdminAnnouncementsPanel";
import { AdminMonthlyMeetingsPanel } from "@/components/AdminMonthlyMeetingsPanel";
import { AdminReportsPanel } from "@/components/AdminReportsPanel";
import { BatchPhotosPanel } from "@/components/BatchPhotosPanel";
import { NirmanLoader } from "@/components/NirmanLoader";
import {
  CalendarIcon,
  CloseIcon,
  LockIcon,
  PhoneIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from "@/components/Icons";
import { ResourceSectionIcon } from "@/components/ResourceSectionIcon";
import { formatLongDate } from "@/lib/dates";
import type {
  AdminBatchSummary,
  AdminMonthlyMeeting,
  AdminPreworkshopItem,
  AdminReportedMessage,
  AdminYouthProgress,
  AdminYouthReflection,
  BatchPhotoItem,
  ResourceItem,
  ResourceSection,
} from "@/types/nirman";

interface AdminViewProps {
  sections: ResourceSection[];
  batches: AdminBatchSummary[];
  selectedBatchId: string | null;
  preworkshopItems: AdminPreworkshopItem[];
  youthProgress: AdminYouthProgress[];
  monthlyMeetings: AdminMonthlyMeeting[];
  batchPhotos: BatchPhotoItem[];
  reportedMessages: AdminReportedMessage[];
  adminUserId: string;
  todayIST: string;
  resources: ResourceItem[];
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? "");
  // Neutralize Excel/Sheets formula injection even after leading spaces
  const neutralized = /^\s*[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replaceAll('"', '""')}"`;
  }
  return neutralized;
}

export function AdminView({
  sections,
  batches,
  selectedBatchId,
  preworkshopItems,
  youthProgress,
  monthlyMeetings,
  batchPhotos,
  reportedMessages,
  adminUserId,
  resources,
}: AdminViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Batch create / edit modal
  const [batchModalMode, setBatchModalMode] = useState<"create" | "edit" | null>(null);
  const [batchName, setBatchName] = useState("");
  const [w1Date, setW1Date] = useState("");
  const [w2Date, setW2Date] = useState("");

  // Pre-workshop resource picker modal
  const [showResourcePicker, setShowResourcePicker] = useState(false);
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedResource, setSelectedResource] = useState<ResourceItem | null>(null);
  const [dueDate, setDueDate] = useState("");

  // Read-only reflections modal for an individual youth
  const [reflectionYouth, setReflectionYouth] = useState<AdminYouthProgress | null>(null);
  const [youthReflections, setYouthReflections] = useState<AdminYouthReflection[]>([]);
  const [loadingReflections, setLoadingReflections] = useState(false);
  const [reflectionError, setReflectionError] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replySendingId, setReplySendingId] = useState<string | null>(null);
  const [replyFeedback, setReplyFeedback] = useState<
    Record<string, { type: "ok" | "err"; text: string }>
  >({});

  async function openYouthReflections(youth: AdminYouthProgress) {
    setReflectionYouth(youth);
    setYouthReflections([]);
    setReflectionError(null);
    setReplyDrafts({});
    setReplyFeedback({});
    setLoadingReflections(true);
    try {
      const res = await getYouthReflectionsForAdminAction(youth.userId);
      if (!res.ok) {
        setReflectionError(res.error ?? "Could not load reflections.");
      } else {
        setYouthReflections(res.reflections);
      }
    } catch {
      setReflectionError("Could not load reflections.");
    } finally {
      setLoadingReflections(false);
    }
  }

  async function handleSendReply(refl: AdminYouthReflection) {
    const key = `${refl.kind}:${refl.reflectionId}`;
    const text = (replyDrafts[key] ?? "").trim();
    if (!text || replySendingId) return;

    setReplySendingId(key);
    setReplyFeedback((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    try {
      const res = await replyToReflectionAction({
        reflectionKind: refl.kind,
        reflectionId: refl.reflectionId,
        replyText: text,
        clientRequestId: crypto.randomUUID(),
      });
      if (!res.ok || !res.reply) {
        setReplyFeedback((prev) => ({
          ...prev,
          [key]: { type: "err", text: res.error ?? "Could not send reply." },
        }));
        return;
      }
      setYouthReflections((prev) =>
        prev.map((item) =>
          item.kind === refl.kind && item.reflectionId === refl.reflectionId
            ? { ...item, replies: [...(item.replies ?? []), res.reply!] }
            : item
        )
      );
      setReplyDrafts((prev) => ({ ...prev, [key]: "" }));
      setReplyFeedback((prev) => ({
        ...prev,
        [key]: { type: "ok", text: "Reply sent and youth notified." },
      }));
    } catch {
      setReplyFeedback((prev) => ({
        ...prev,
        [key]: { type: "err", text: "Could not send reply." },
      }));
    } finally {
      setReplySendingId(null);
    }
  }

  const activeBatch = useMemo(
    () => batches.find((b) => b.batchId === selectedBatchId) ?? null,
    [batches, selectedBatchId]
  );

  const existingPreResourceIds = useMemo(
    () => new Set(preworkshopItems.map((i) => i.resourceId)),
    [preworkshopItems]
  );

  const activeSections = useMemo(
    () => sections.filter((s) => s.isActive),
    [sections]
  );

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((r) => {
      if (sectionFilter !== "all" && r.sectionId !== sectionFilter) return false;
      if (q && !r.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [resources, sectionFilter, searchQuery]);

  function handleSelectBatch(batchId: string) {
    setFeedback(null);
    router.push(`/admin?batch=${encodeURIComponent(batchId)}`);
  }

  function openCreateBatch() {
    setFeedback(null);
    setBatchName("");
    setW1Date("2027-01-23");
    setW2Date("2028-01-23");
    setBatchModalMode("create");
  }

  function openEditBatch() {
    if (!activeBatch) return;
    setFeedback(null);
    setBatchName(activeBatch.batchName);
    setW1Date(activeBatch.workshop1Date);
    setW2Date(activeBatch.workshop2Date);
    setBatchModalMode("edit");
  }

  function handleSaveBatch() {
    setFeedback(null);
    startTransition(async () => {
      const res =
        batchModalMode === "create"
          ? await createBatchAction({
              name: batchName,
              workshop1Date: w1Date,
              workshop2Date: w2Date,
            })
          : activeBatch
          ? await updateBatchAction({
              batchId: activeBatch.batchId,
              name: batchName,
              workshop1Date: w1Date,
              workshop2Date: w2Date,
            })
          : { ok: false, error: "No batch selected." };

      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Failed to save batch." });
        return;
      }

      setBatchModalMode(null);
      setFeedback({
        type: "ok",
        text: batchModalMode === "create" ? "Batch created." : "Batch updated.",
      });
      if (res.batchId) {
        router.push(`/admin?batch=${encodeURIComponent(res.batchId)}`);
      } else {
        router.refresh();
      }
    });
  }

  function handleAddPreworkshop() {
    if (!activeBatch || !selectedResource) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await addPreworkshopItemAction({
        batchId: activeBatch.batchId,
        resourceId: selectedResource.id,
        dueDate: dueDate || null,
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Could not add item." });
        return;
      }
      setSelectedResource(null);
      setShowResourcePicker(false);
      setSearchQuery("");
      setFeedback({ type: "ok", text: "Pre-workshop item added to batch." });
      router.refresh();
    });
  }

  function handleRemovePreworkshop(itemId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await removePreworkshopItemAction(itemId);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Could not remove item." });
        return;
      }
      setFeedback({
        type: "ok",
        text: "Item removed. Existing youth reflections were kept.",
      });
      router.refresh();
    });
  }

  function handleDownloadCsv() {
    if (!activeBatch) return;
    const headers = [
      "Batch",
      "Name",
      "Email",
      "Phone",
      "Language",
      "Setup Completed",
      "Planned Items",
      "Completed Items",
      ...sections.map((s) => s.nameEn),
      "My Activities",
      "Letter Written",
    ];
    const rows = youthProgress.map((y) => [
      activeBatch.batchName,
      y.fullName,
      y.email,
      y.phone || "",
      y.language,
      y.setupCompleted ? "Yes" : "No",
      y.plannedCount,
      y.completedCount,
      ...sections.map((s) => y.sectionCounts?.[s.id] ?? 0),
      y.customCount ?? 0,
      y.hasWrittenLetter ? "Yes" : "No",
    ]);

    const csv = [headers, ...rows]
      .map((line) => line.map(escapeCsvCell).join(","))
      .join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeBatch = activeBatch.batchName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    a.href = url;
    a.download = `nirman-${safeBatch || "batch"}-progress.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="px-4 md:px-6 lg:px-8 py-4 lg:py-6 space-y-5">
      {/* Privacy Banner */}
      <div className="rounded-2xl bg-leaf-pale/80 border border-leaf-light px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-leaf-dark">
        <LockIcon className="h-4 w-4 shrink-0" />
        <span>
          Privacy enforced by RLS: admins view counts &amp; phones only — never youth reflections or letters.
        </span>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-3.5 py-2.5 text-xs font-semibold ${
            feedback.type === "ok"
              ? "bg-leaf-pale border-leaf-light text-leaf-dark"
              : "bg-pending-soft border-pending/40 text-pending"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1 & 2. Batches & Pre-workshop side-by-side on laptop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5 items-start">
      {/* 1. Batch Selector + Create / Edit */}
      <section className="rounded-3xl bg-card border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-base font-bold text-mud">Batches</h2>
          <button
            type="button"
            onClick={openCreateBatch}
            className="tap-scale inline-flex items-center gap-1 rounded-full bg-leaf px-3 py-1.5 text-xs font-bold text-cream cursor-pointer"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            New Batch
          </button>
        </div>

        {batches.length === 0 ? (
          <p className="text-xs text-ink-muted">No batches yet. Create one above.</p>
        ) : (
          <>
            <select
              aria-label="Select batch"
              value={activeBatch?.batchId ?? ""}
              onChange={(e) => handleSelectBatch(e.target.value)}
              className="w-full rounded-2xl bg-cream border border-line px-3.5 py-2.5 text-sm font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
            >
              {batches.map((b) => (
                <option key={b.batchId} value={b.batchId}>
                  {b.batchName} ({b.youthCount} youth)
                </option>
              ))}
            </select>

            {activeBatch && (
              <div className="rounded-2xl bg-cream border border-line/80 p-3 flex items-center justify-between gap-2">
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-mud whitespace-nowrap">
                    .1: {formatLongDate(activeBatch.workshop1Date)}
                  </p>
                  <p className="font-semibold text-mud whitespace-nowrap">
                    .2: {formatLongDate(activeBatch.workshop2Date)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openEditBatch}
                  className="tap-scale rounded-xl bg-card border border-line px-3 py-1.5 text-xs font-bold text-mud hover:border-leaf-light cursor-pointer"
                >
                  Edit Dates
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* 2. Pre-workshop Items for Selected Batch */}
      {activeBatch && (
        <section className="rounded-3xl bg-card border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-base font-bold text-mud">
                Pre-workshop Items
              </h2>
              <p className="text-[11px] text-ink-muted">
                Removing an item keeps all youth reflections.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedResource(null);
                setDueDate(activeBatch.workshop1Date);
                setShowResourcePicker(true);
              }}
              className="tap-scale inline-flex items-center gap-1 rounded-full bg-mud px-3 py-1.5 text-xs font-bold text-cream shrink-0 cursor-pointer"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          {preworkshopItems.length === 0 ? (
            <p className="rounded-2xl bg-cream border border-dashed border-line p-4 text-center text-xs text-ink-muted">
              No pre-workshop items assigned to this batch yet.
            </p>
          ) : (
            <div className="space-y-2">
              {preworkshopItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-cream border border-line p-3 flex items-center gap-3"
                >
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-leaf-pale text-leaf-dark">
                    <ResourceSectionIcon icon={item.sectionIcon} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-mud-soft">
                      {item.sectionName ?? "Resource"}
                    </p>
                    <p className="text-sm font-semibold text-mud truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-ink-muted flex items-center gap-1 mt-0.5">
                      <CalendarIcon className="h-3 w-3" />
                      Due: {item.dueDate ? formatLongDate(item.dueDate) : "No due date"}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleRemovePreworkshop(item.id)}
                    aria-label={`Remove ${item.title}`}
                    className="tap-scale inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-card border border-line text-mud hover:bg-pending-soft hover:text-pending cursor-pointer"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      </div>

      {/* 3. Batch Summary & Individual Youth Progress + CSV */}
      {activeBatch && (
        <section className="rounded-3xl bg-card border border-line p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-base font-bold text-mud">
                Batch Progress
              </h2>
              <p className="text-[11px] text-ink-muted">
                {activeBatch.youthCount} youth • {activeBatch.totalCompletions} completions
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={youthProgress.length === 0}
              className="tap-scale rounded-full bg-leaf px-3.5 py-1.5 text-xs font-bold text-cream disabled:opacity-50 cursor-pointer"
            >
              Download CSV
            </button>
          </div>

          {/* Batch aggregate counts (dynamic sections) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 text-center">
            <div className="rounded-2xl bg-cream border border-line/80 p-2.5">
              <p className="text-base font-bold text-mud">
                {activeBatch.totalCompletions}
              </p>
              <p className="text-[10px] font-medium text-ink-muted">Completed</p>
            </div>
            {sections
              .filter(
                (s) => s.isActive || (activeBatch.sectionCounts?.[s.id] ?? 0) > 0
              )
              .map((sec) => (
                <div
                  key={sec.id}
                  className="rounded-2xl bg-cream border border-line/80 p-2.5"
                >
                  <p className="text-base font-bold text-mud">
                    {activeBatch.sectionCounts?.[sec.id] ?? 0}
                  </p>
                  <p className="text-[10px] font-medium text-ink-muted truncate">
                    {sec.nameEn}
                  </p>
                </div>
              ))}
          </div>

          {/* Individual Youth List */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 lg:gap-3">
            {youthProgress.length === 0 ? (
              <p className="rounded-2xl bg-cream border border-dashed border-line p-4 text-center text-xs text-ink-muted">
                No youth enrolled in this batch yet.
              </p>
            ) : (
              youthProgress.map((y) => (
                <div
                  key={y.userId}
                  className="rounded-2xl bg-cream border border-line p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-serif text-sm font-bold text-mud truncate">
                        {y.fullName}
                      </p>
                      <p className="text-[11px] text-ink-muted truncate">
                        {y.email}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-leaf-pale px-2.5 py-0.5 text-[11px] font-bold text-leaf-dark shrink-0">
                      {y.completedCount} done
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
                    <span className="inline-flex items-center gap-1 font-semibold text-mud">
                      <PhoneIcon className="h-3 w-3 text-leaf" />
                      {y.phone || "No phone"}
                    </span>
                    <span className="uppercase font-semibold">{y.language}</span>
                    <span>
                      {y.completedCount} done / {y.plannedCount} planned
                    </span>
                    <span
                      className={`font-semibold ${
                        y.hasWrittenLetter ? "text-leaf-dark" : "text-pending"
                      }`}
                    >
                      {y.hasWrittenLetter ? "Letter sealed" : "No letter yet"}
                    </span>
                  </div>

                  <div className="text-[10.5px] text-ink-muted">
                    {sections
                      .filter(
                        (s) => s.isActive || (y.sectionCounts?.[s.id] ?? 0) > 0
                      )
                      .map((s) => `${s.nameEn}: ${y.sectionCounts?.[s.id] ?? 0}`)
                      .join(" • ")}
                    {sections.length > 0 ? " • " : ""}
                    My activities: {y.customCount ?? 0}
                  </div>

                  <button
                    type="button"
                    onClick={() => openYouthReflections(y)}
                    className="tap-scale w-full rounded-xl bg-card border border-line py-1.5 text-[11px] font-bold text-leaf-dark hover:bg-leaf-pale hover:border-leaf-light cursor-pointer"
                  >
                    View Reflections
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* 3b. Monthly meetings (multiple per month + attendance) */}
      {activeBatch && (
        <AdminMonthlyMeetingsPanel
          batchId={activeBatch.batchId}
          batchName={activeBatch.batchName}
          batches={batches}
          meetings={monthlyMeetings}
        />
      )}

      {/* 4. Batch Photo Memories (upload & moderate) */}
      {activeBatch && (
        <BatchPhotosPanel
          batchId={activeBatch.batchId}
          batchName={activeBatch.batchName}
          userId={adminUserId}
          workshop1Date={activeBatch.workshop1Date}
          canUploadAndView={true}
          photos={batchPhotos}
          isAdminMode={true}
        />
      )}

      {/* 5. Reported Community Messages (moderation only) */}
      <AdminReportsPanel reports={reportedMessages} />

      {/* 6. Announcements (one batch or all batches) */}
      <AdminAnnouncementsPanel
        batches={batches}
        defaultBatchId={activeBatch?.batchId ?? null}
      />

      {/* Individual Youth Reflections Modal (read-only; only post-0010 reflections) */}
      {reflectionYouth && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setReflectionYouth(null)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-xl max-h-[88dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-line/70">
              <div className="min-w-0">
                <h3 className="font-serif text-lg font-bold text-mud truncate">
                  {reflectionYouth.fullName}
                </h3>
                <p className="text-xs text-ink-muted">
                  Read-only reflections (created after the visibility update). Letters and private chats stay hidden.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReflectionYouth(null)}
                aria-label="Close"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="pt-3 overflow-y-auto space-y-2.5 flex-1 min-h-0">
              {loadingReflections ? (
                <NirmanLoader compact />
              ) : reflectionError ? (
                <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-semibold text-pending">
                  {reflectionError}
                </p>
              ) : youthReflections.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-muted">
                  No visible reflections for this youth yet.
                </p>
              ) : (
                youthReflections.map((refl) => {
                  const key = `${refl.kind}:${refl.reflectionId}`;
                  const draft = replyDrafts[key] ?? "";
                  const rf = replyFeedback[key];
                  return (
                    <div
                      key={key}
                      className="rounded-2xl bg-cream border border-line p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="font-bold uppercase tracking-wider text-leaf-dark">
                          {refl.resourceType}
                        </span>
                        <span className="text-ink-muted">
                          {formatLongDate(refl.completedAt.slice(0, 10))}
                        </span>
                      </div>
                      <p className="font-serif text-sm font-bold text-mud">
                        {refl.resourceTitle}
                      </p>
                      {refl.question && (
                        <p className="text-xs italic text-mud-soft">
                          Q: {refl.question}
                        </p>
                      )}
                      <p className="text-sm leading-relaxed text-ink whitespace-pre-wrap">
                        {refl.content}
                      </p>

                      {refl.replies && refl.replies.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {refl.replies.map((r) => (
                            <div
                              key={r.id}
                              className="rounded-xl bg-leaf-pale/80 border border-leaf-light px-3 py-2 space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-[10px]">
                                <span className="font-bold uppercase tracking-wide text-leaf-dark">
                                  Admin Reply
                                </span>
                                <span className="text-ink-muted">
                                  {formatLongDate(r.createdAt.slice(0, 10))}
                                </span>
                              </div>
                              <p className="text-xs text-ink whitespace-pre-wrap">
                                {r.replyText}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="pt-1.5 border-t border-line/60 space-y-1.5">
                        <textarea
                          rows={2}
                          maxLength={2000}
                          value={draft}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          placeholder="Write a reply to this reflection..."
                          className="w-full rounded-xl bg-card border border-line px-2.5 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[10.5px] font-semibold ${
                              rf?.type === "ok"
                                ? "text-leaf-dark"
                                : "text-pending"
                            }`}
                          >
                            {rf?.text ?? ""}
                          </span>
                          <button
                            type="button"
                            disabled={replySendingId === key || !draft.trim()}
                            onClick={() => handleSendReply(refl)}
                            className="tap-scale rounded-xl bg-leaf hover:bg-leaf-dark px-3 py-1.5 text-[11px] font-bold text-cream disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            {replySendingId === key ? "Sending..." : "Send Reply"}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <button
              type="button"
              onClick={() => setReflectionYouth(null)}
              className="mt-4 w-full rounded-2xl bg-leaf py-2.5 text-sm font-bold text-cream cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Create / Edit Batch Modal */}
      {batchModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setBatchModalMode(null)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-md rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-8 md:pb-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-mud">
                {batchModalMode === "create" ? "Create Batch" : "Edit Batch"}
              </h3>
              <button
                type="button"
                onClick={() => setBatchModalMode(null)}
                aria-label="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="batch-name"
                  className="block text-[11px] font-bold uppercase tracking-wider text-mud-soft mb-1"
                >
                  Batch Name
                </label>
                <input
                  id="batch-name"
                  type="text"
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  placeholder="NIRMAN Batch 16"
                  className="w-full rounded-2xl bg-cream border border-line px-4 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="w1-date"
                    className="block text-[11px] font-bold uppercase tracking-wider text-mud-soft mb-1"
                  >
                    Workshop .1
                  </label>
                  <input
                    id="w1-date"
                    type="date"
                    value={w1Date}
                    onChange={(e) => setW1Date(e.target.value)}
                    className="w-full rounded-2xl bg-cream border border-line px-3 py-2.5 text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
                  />
                </div>
                <div>
                  <label
                    htmlFor="w2-date"
                    className="block text-[11px] font-bold uppercase tracking-wider text-mud-soft mb-1"
                  >
                    Workshop .2
                  </label>
                  <input
                    id="w2-date"
                    type="date"
                    value={w2Date}
                    onChange={(e) => setW2Date(e.target.value)}
                    className="w-full rounded-2xl bg-cream border border-line px-3 py-2.5 text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={isPending}
              onClick={handleSaveBatch}
              className="tap-scale w-full rounded-2xl bg-leaf hover:bg-leaf-dark py-3 text-sm font-bold text-cream disabled:opacity-60 cursor-pointer"
            >
              {isPending ? "Saving..." : "Save Batch"}
            </button>
          </div>
        </div>
      )}

      {/* Pre-workshop Resource Picker Modal */}
      {showResourcePicker && activeBatch && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setShowResourcePicker(false)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-xl max-h-[90dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-line/70">
              <div>
                <h3 className="font-serif text-lg font-bold text-mud">
                  Add Pre-workshop Item
                </h3>
                <p className="text-xs text-ink-muted">{activeBatch.batchName}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowResourcePicker(false)}
                aria-label="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {selectedResource ? (
              <div className="pt-4 space-y-4">
                <div className="rounded-2xl bg-cream border border-line p-3.5">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-leaf-dark">
                    {selectedResource.sectionName ?? "Resource"}
                  </span>
                  <p className="mt-0.5 font-serif text-base font-bold text-mud">
                    {selectedResource.title}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="pre-due-date"
                    className="block text-[11px] font-bold uppercase tracking-wider text-mud-soft mb-1.5"
                  >
                    Due Date (optional)
                  </label>
                  <input
                    id="pre-due-date"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-2xl bg-cream border border-line px-4 py-3 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedResource(null)}
                    className="rounded-2xl bg-cream border border-line px-4 py-3 text-sm font-bold text-mud cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleAddPreworkshop}
                    className="tap-scale flex-1 rounded-2xl bg-leaf hover:bg-leaf-dark py-3 text-sm font-bold text-cream disabled:opacity-60 cursor-pointer"
                  >
                    {isPending ? "Adding..." : "Add to Batch"}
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
                    placeholder="Search resources..."
                    className="w-full rounded-2xl bg-cream border border-line pl-10 pr-4 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={() => setSectionFilter("all")}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                      sectionFilter === "all"
                        ? "bg-leaf text-cream border-leaf"
                        : "bg-cream text-mud border-line hover:border-leaf-light"
                    }`}
                  >
                    All
                  </button>
                  {activeSections.map((sec) => {
                    const active = sectionFilter === sec.id;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setSectionFilter(sec.id)}
                        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                          active
                            ? "bg-leaf text-cream border-leaf"
                            : "bg-cream text-mud border-line hover:border-leaf-light"
                        }`}
                      >
                        {sec.nameEn}
                      </button>
                    );
                  })}
                </div>

                <div className="overflow-y-auto space-y-1.5 pr-1 max-h-[48dvh]">
                  {filteredResources.slice(0, 80).map((resource) => {
                    const added = existingPreResourceIds.has(resource.id);
                    return (
                      <button
                        key={resource.id}
                        type="button"
                        disabled={added}
                        onClick={() => setSelectedResource(resource)}
                        className={`w-full text-left rounded-2xl border p-3 flex items-center gap-3 ${
                          added
                            ? "bg-cream/60 border-line/60 opacity-60 cursor-not-allowed"
                            : "bg-cream border-line hover:border-leaf-light cursor-pointer"
                        }`}
                      >
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-leaf-pale text-leaf-dark">
                          <ResourceSectionIcon
                            icon={resource.sectionIcon}
                            className="h-4 w-4"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-mud-soft">
                            {resource.sectionName ?? "Resource"}
                          </p>
                          <p className="text-sm font-semibold text-mud truncate">
                            {resource.title}
                          </p>
                        </div>
                        <span className="text-[11px] font-bold text-leaf shrink-0">
                          {added ? "Added" : "Pick →"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
