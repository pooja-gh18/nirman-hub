"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  cancelMonthlyMeetingAction,
  deleteMonthlyMeetingAction,
  saveMonthlyMeetingAction,
} from "@/app/actions/admin";
import { CalendarIcon, CloseIcon, TrashIcon } from "@/components/Icons";
import { formatLongDate } from "@/lib/dates";
import type { AdminBatchSummary, AdminMonthlyMeeting } from "@/types/nirman";

interface AdminMonthlyMeetingsPanelProps {
  batchId: string;
  batchName: string;
  batches: AdminBatchSummary[];
  meetings: AdminMonthlyMeeting[];
}

export function AdminMonthlyMeetingsPanel({
  batchId,
  batchName,
  batches,
  meetings,
}: AdminMonthlyMeetingsPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Single create / edit form state
  const [editing, setEditing] = useState<AdminMonthlyMeeting | null>(null);
  const [formBatchId, setFormBatchId] = useState(batchId);
  const [monthNumber, setMonthNumber] = useState(1);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [link, setLink] = useState("");
  const [qEn, setQEn] = useState("");
  const [qHi, setQHi] = useState("");
  const [qMr, setQMr] = useState("");
  const [showTranslations, setShowTranslations] = useState(false);

  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [attendeeModal, setAttendeeModal] =
    useState<AdminMonthlyMeeting | null>(null);
  const [confirmCancel, setConfirmCancel] =
    useState<AdminMonthlyMeeting | null>(null);
  const [confirmDelete, setConfirmDelete] =
    useState<AdminMonthlyMeeting | null>(null);

  const editingLocked = Boolean(
    editing && (editing.attendeeCount > 0 || editing.reflectionCount > 0)
  );

  // Group all meetings by month_number, newest month first
  const grouped = useMemo(() => {
    const map = new Map<number, AdminMonthlyMeeting[]>();
    for (const m of meetings) {
      const list = map.get(m.monthNumber) ?? [];
      list.push(m);
      map.set(m.monthNumber, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [meetings]);

  function resetForm(nextBatchId?: string) {
    setEditing(null);
    setFormBatchId(nextBatchId ?? batchId);
    setMonthNumber(1);
    setTitle("");
    setDate("");
    setTime("");
    setLink("");
    setQEn("");
    setQHi("");
    setQMr("");
    setShowTranslations(false);
  }

  function startEdit(m: AdminMonthlyMeeting) {
    setEditing(m);
    setFormBatchId(batchId);
    setMonthNumber(m.monthNumber);
    setTitle(m.title);
    setDate(m.meetingDate ?? "");
    setTime(m.meetingTime ?? "");
    setLink(m.meetingLink ?? "");
    setQEn(m.reflectionQuestionEn ?? "");
    setQHi(m.reflectionQuestionHi ?? "");
    setQMr(m.reflectionQuestionMr ?? "");
    setShowTranslations(Boolean(m.reflectionQuestionHi || m.reflectionQuestionMr));
    setMsg(null);
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(null);
    startTransition(async () => {
      const res = await saveMonthlyMeetingAction({
        meetingId: editing?.meetingId ?? null,
        batchId: editing ? batchId : formBatchId,
        monthNumber,
        title,
        meetingDate: date || null,
        meetingTime: time || null,
        meetingLink: link || null,
        reflectionQuestionEn: qEn || null,
        reflectionQuestionHi: qHi || null,
        reflectionQuestionMr: qMr || null,
      });
      if (!res.ok) {
        setMsg({ type: "err", text: res.error ?? "Could not save meeting." });
        return;
      }
      setMsg({
        type: "ok",
        text: editing ? "Meeting updated." : "Meeting created.",
      });
      resetForm(formBatchId);
      router.refresh();
    });
  }

  function handleConfirmCancel() {
    if (!confirmCancel) return;
    setMsg(null);
    startTransition(async () => {
      const res = await cancelMonthlyMeetingAction(confirmCancel.meetingId);
      if (!res.ok) {
        setMsg({ type: "err", text: res.error ?? "Could not cancel meeting." });
        return;
      }
      if (editing?.meetingId === confirmCancel.meetingId) {
        resetForm();
      }
      setConfirmCancel(null);
      setMsg({ type: "ok", text: "Meeting marked as cancelled." });
      router.refresh();
    });
  }

  function handleConfirmDelete() {
    if (!confirmDelete) return;
    setMsg(null);
    startTransition(async () => {
      const res = await deleteMonthlyMeetingAction(confirmDelete.meetingId);
      if (!res.ok) {
        setMsg({ type: "err", text: res.error ?? "Could not delete meeting." });
        return;
      }
      if (editing?.meetingId === confirmDelete.meetingId) {
        resetForm();
      }
      setConfirmDelete(null);
      setMsg({ type: "ok", text: "Meeting deleted." });
      router.refresh();
    });
  }

  return (
    <section className="rounded-3xl bg-card border border-line p-4 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarIcon className="h-4.5 w-4.5 text-leaf shrink-0" />
          <div>
            <h2 className="font-serif text-base font-bold text-mud">
              Monthly Meetings
            </h2>
            <p className="text-[11px] text-ink-muted">
              Add one or more meetings per month for {batchName}. Times are IST.
            </p>
          </div>
        </div>
        <span className="rounded-full bg-cream border border-line px-2.5 py-0.5 text-[11px] font-bold text-mud shrink-0">
          {meetings.length} total
        </span>
      </div>

      {msg && (
        <div
          className={`rounded-2xl border px-3 py-2 text-xs font-semibold ${
            msg.type === "ok"
              ? "bg-leaf-pale border-leaf-light text-leaf-dark"
              : "bg-pending-soft border-pending/40 text-pending"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Single Create / Edit Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-cream border border-line p-3.5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-mud">
            {editing ? `Edit: ${editing.title}` : "Add New Meeting"}
          </h3>
          {editing && (
            <button
              type="button"
              onClick={() => resetForm()}
              className="text-[11px] font-bold text-leaf hover:underline cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        {editingLocked && (
          <p className="rounded-xl bg-pending-soft border border-pending/35 px-3 py-2 text-[11px] font-medium text-mud">
            Batch, month, date, and time are locked because attendance or reflection answers exist. To reschedule, cancel this meeting and create a new one.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <label className="block space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
              Batch
            </span>
            <select
              value={editing ? batchId : formBatchId}
              disabled={Boolean(editing)}
              onChange={(e) => setFormBatchId(e.target.value)}
              className="w-full rounded-xl bg-card border border-line px-2.5 py-2 text-xs text-ink disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-leaf"
            >
              {batches.map((b) => (
                <option key={b.batchId} value={b.batchId}>
                  {b.batchName}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
              Month (1–12)
            </span>
            <select
              value={monthNumber}
              disabled={editingLocked}
              onChange={(e) => setMonthNumber(Number(e.target.value))}
              className="w-full rounded-xl bg-card border border-line px-2.5 py-2 text-xs text-ink disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-leaf"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  Month {m}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
              Date
            </span>
            <input
              type="date"
              value={date}
              disabled={editingLocked}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl bg-card border border-line px-2.5 py-2 text-xs text-ink disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-leaf"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
              Time (IST)
            </span>
            <input
              type="time"
              value={time}
              disabled={editingLocked}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-xl bg-card border border-line px-2.5 py-2 text-xs text-ink disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-leaf"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <label className="block space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
              Title (required)
            </span>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Community Listening Session"
              className="w-full rounded-xl bg-card border border-line px-2.5 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
              Meeting link (https://)
            </span>
            <input
              type="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://meet.google.com/..."
              className="w-full rounded-xl bg-card border border-line px-2.5 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
            />
          </label>
        </div>

        <div className="space-y-2">
          <label className="block space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
              Reflection question (optional — English)
            </span>
            <input
              type="text"
              value={qEn}
              onChange={(e) => setQEn(e.target.value)}
              placeholder="e.g. What stayed with you from today's discussion?"
              className="w-full rounded-xl bg-card border border-line px-2.5 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
            />
          </label>

          <button
            type="button"
            onClick={() => setShowTranslations((v) => !v)}
            className="text-[11px] font-semibold text-leaf hover:underline cursor-pointer"
          >
            {showTranslations
              ? "Hide Hindi / Marathi questions"
              : "+ Add Hindi / Marathi question (optional)"}
          </button>

          {showTranslations && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
                  Hindi question (optional)
                </span>
                <input
                  type="text"
                  value={qHi}
                  onChange={(e) => setQHi(e.target.value)}
                  placeholder="आज की चर्चा से आपके मन में क्या रहा?"
                  className="w-full rounded-xl bg-card border border-line px-2.5 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
                  Marathi question (optional)
                </span>
                <input
                  type="text"
                  value={qMr}
                  onChange={(e) => setQMr(e.target.value)}
                  placeholder="आजच्या चर्चेतून तुमच्या मनात काय राहिले?"
                  className="w-full rounded-xl bg-card border border-line px-2.5 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                />
              </label>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          {editing && (
            <button
              type="button"
              onClick={() => resetForm()}
              className="rounded-xl bg-card border border-line px-3.5 py-2 text-xs font-bold text-mud cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
          <button
            type="submit"
            disabled={isPending || !title.trim()}
            className="tap-scale rounded-xl bg-leaf hover:bg-leaf-dark px-4 py-2 text-xs font-bold text-cream disabled:opacity-55 cursor-pointer"
          >
            {isPending
              ? "Saving..."
              : editing
              ? "Save Changes"
              : "Add Meeting"}
          </button>
        </div>
      </form>

      {/* Meetings list grouped by month, newest first */}
      {grouped.length === 0 ? (
        <p className="rounded-2xl bg-cream border border-dashed border-line p-6 text-center text-xs text-ink-muted">
          No meetings added for {batchName} yet.
        </p>
      ) : (
        <div className="space-y-4">
          {grouped.map(([mNum, monthItems]) => (
            <div key={mNum} className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-mud-soft px-1">
                Month {mNum} ({monthItems.length})
              </h3>
              <div className="space-y-2">
                {monthItems.map((m) => {
                  const hasRecords =
                    m.attendeeCount > 0 || m.reflectionCount > 0;
                  return (
                    <div
                      key={m.meetingId}
                      className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        m.isCancelled
                          ? "bg-cream-dark/70 border-line opacity-80"
                          : "bg-cream border-line"
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p
                            className={`font-serif text-sm font-bold text-mud ${
                              m.isCancelled ? "line-through" : ""
                            }`}
                          >
                            {m.title}
                          </p>
                          {m.isCancelled && (
                            <span className="rounded-full bg-pending-soft border border-pending/40 px-2 py-0.5 text-[10px] font-bold text-pending">
                              Cancelled
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-ink-muted">
                          {m.meetingDate ? formatLongDate(m.meetingDate) : "Date TBA"}
                          {m.meetingTime ? ` • ${m.meetingTime} IST` : ""}
                          {m.meetingLink ? " • Link attached" : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setAttendeeModal(m)}
                          className={`tap-scale rounded-full px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                            m.attendeeCount > 0
                              ? "bg-leaf-pale border-leaf-light text-leaf-dark"
                              : "bg-card border-line text-ink-muted"
                          }`}
                        >
                          {m.attendeeCount} attended
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => startEdit(m)}
                          className="rounded-xl bg-card border border-line px-2.5 py-1 text-[11px] font-bold text-mud hover:border-leaf-light cursor-pointer"
                        >
                          Edit
                        </button>
                        {!m.isCancelled && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => setConfirmCancel(m)}
                            className="rounded-xl bg-card border border-line px-2.5 py-1 text-[11px] font-bold text-pending hover:bg-pending-soft cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        {!hasRecords && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => setConfirmDelete(m)}
                            aria-label="Delete meeting"
                            title="Delete meeting (no attendance or answers recorded)"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-card border border-line text-mud hover:bg-pending-soft hover:text-pending cursor-pointer"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Attendees Modal */}
      {attendeeModal && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setAttendeeModal(null)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-md max-h-[80dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-7 md:pb-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-line/70">
              <div className="min-w-0">
                <h3 className="font-serif text-lg font-bold text-mud truncate">
                  {attendeeModal.title}
                </h3>
                <p className="text-xs text-ink-muted">
                  {attendeeModal.attendeeCount} attended •{" "}
                  {attendeeModal.reflectionCount} reflections
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAttendeeModal(null)}
                aria-label="Close"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="pt-3 overflow-y-auto flex-1 min-h-0 space-y-2">
              {attendeeModal.attendees.length === 0 ? (
                <p className="py-6 text-center text-xs text-ink-muted">
                  No youth marked attended yet.
                </p>
              ) : (
                attendeeModal.attendees.map((a) => (
                  <div
                    key={a.userId}
                    className="rounded-2xl bg-cream border border-line px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-bold text-mud truncate">
                      {a.fullName}
                    </span>
                    <span className="text-[10.5px] text-ink-muted shrink-0">
                      {formatLongDate(a.attendedAt.slice(0, 10))}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Cancel Modal */}
      {confirmCancel && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setConfirmCancel(null)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-sm rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-7 md:pb-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-serif text-lg font-bold text-mud">
              Cancel meeting?
            </h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              <strong className="text-mud">{confirmCancel.title}</strong> will be
              marked cancelled. Existing attendance and reflection answers are kept
              safe, and no new answers or reminders will be allowed.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmCancel(null)}
                className="flex-1 rounded-xl bg-cream border border-line py-2.5 text-xs font-bold text-mud cursor-pointer"
              >
                Keep
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmCancel}
                className="flex-1 rounded-xl bg-pending py-2.5 text-xs font-bold text-cream disabled:opacity-55 cursor-pointer"
              >
                {isPending ? "Cancelling..." : "Cancel Meeting"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setConfirmDelete(null)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-sm rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-7 md:pb-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-serif text-lg font-bold text-mud">
              Delete meeting permanently?
            </h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              No attendance or reflection answers are recorded for{" "}
              <strong className="text-mud">{confirmDelete.title}</strong>. This
              cannot be undone.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmDelete(null)}
                className="flex-1 rounded-xl bg-cream border border-line py-2.5 text-xs font-bold text-mud cursor-pointer"
              >
                Keep
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmDelete}
                className="flex-1 rounded-xl bg-pending py-2.5 text-xs font-bold text-cream disabled:opacity-55 cursor-pointer"
              >
                {isPending ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
