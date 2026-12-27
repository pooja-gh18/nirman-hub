"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  clearMonthlyMeetingAction,
  saveMonthlyMeetingAction,
} from "@/app/actions/admin";
import { CalendarIcon, CloseIcon } from "@/components/Icons";
import { formatLongDate } from "@/lib/dates";
import type { AdminMonthlyMeeting } from "@/types/nirman";

interface AdminMonthlyMeetingsPanelProps {
  batchId: string;
  batchName: string;
  meetings: AdminMonthlyMeeting[];
}

function MeetingRow({
  batchId,
  meeting,
  onShowAttendees,
}: {
  batchId: string;
  meeting: AdminMonthlyMeeting;
  onShowAttendees: (m: AdminMonthlyMeeting) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [date, setDate] = useState(meeting.meetingDate ?? "");
  const [time, setTime] = useState(meeting.meetingTime ?? "");
  const [link, setLink] = useState(meeting.meetingLink ?? "");
  const [qEn, setQEn] = useState(meeting.reflectionQuestionEn ?? "");
  const [qHi, setQHi] = useState(meeting.reflectionQuestionHi ?? "");
  const [qMr, setQMr] = useState(meeting.reflectionQuestionMr ?? "");
  const [showTranslations, setShowTranslations] = useState(
    Boolean(meeting.reflectionQuestionHi || meeting.reflectionQuestionMr)
  );
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const hasSavedDetails = Boolean(
    meeting.meetingDate ||
      meeting.meetingTime ||
      meeting.meetingLink
  );

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(null);
    startTransition(async () => {
      const res = await saveMonthlyMeetingAction({
        batchId,
        monthNumber: meeting.monthNumber,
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
      setMsg({ type: "ok", text: "Saved" });
      router.refresh();
    });
  }

  function handleClear() {
    setMsg(null);
    startTransition(async () => {
      const res = await clearMonthlyMeetingAction({
        batchId,
        monthNumber: meeting.monthNumber,
      });
      if (!res.ok) {
        setMsg({ type: "err", text: res.error ?? "Could not clear meeting." });
        return;
      }
      setDate("");
      setTime("");
      setLink("");
      setMsg({ type: "ok", text: "Cleared" });
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={handleSave}
      className="rounded-2xl bg-cream border border-line p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-6 min-w-6 px-1.5 items-center justify-center rounded-full bg-leaf text-cream text-[11px] font-bold shrink-0">
            {meeting.monthNumber}
          </span>
          <span className="text-xs font-bold text-mud truncate">
            Month {meeting.monthNumber}
          </span>
          {meeting.meetingDate && (
            <span className="hidden sm:inline text-[11px] text-ink-muted truncate">
              {formatLongDate(meeting.meetingDate)}
              {meeting.meetingTime ? ` • ${meeting.meetingTime} IST` : ""}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onShowAttendees(meeting)}
          className={`tap-scale rounded-full px-2.5 py-0.5 text-[11px] font-bold shrink-0 cursor-pointer border ${
            meeting.attendeeCount > 0
              ? "bg-leaf-pale border-leaf-light text-leaf-dark"
              : "bg-card border-line text-ink-muted"
          }`}
        >
          {meeting.attendeeCount} attended
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[150px_120px_minmax(0,1fr)_auto] gap-2 items-end">
        <label className="block space-y-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
            Date
          </span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-xl bg-card border border-line px-2.5 py-1.5 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
            Time (IST)
          </span>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="w-full rounded-xl bg-card border border-line px-2.5 py-1.5 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
          />
        </label>

        <label className="block space-y-1 sm:col-span-2 lg:col-span-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
            Meeting link (https://)
          </span>
          <input
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://meet.google.com/..."
            className="w-full rounded-xl bg-card border border-line px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
          />
        </label>

        <div className="flex items-center gap-1.5 sm:col-span-2 lg:col-span-1">
          <button
            type="submit"
            disabled={isPending}
            className="tap-scale flex-1 lg:flex-none rounded-xl bg-leaf hover:bg-leaf-dark px-3 py-1.5 text-[11px] font-bold text-cream disabled:opacity-60 cursor-pointer"
          >
            Save
          </button>
          <button
            type="button"
            disabled={isPending || (!hasSavedDetails && !date && !time && !link)}
            onClick={handleClear}
            className="tap-scale flex-1 lg:flex-none rounded-xl bg-card border border-line px-3 py-1.5 text-[11px] font-bold text-mud hover:bg-pending-soft hover:text-pending disabled:opacity-45 cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-mud-soft">
            Reflection question (optional)
          </span>
          <button
            type="button"
            onClick={() => setShowTranslations((v) => !v)}
            className="text-[10.5px] font-semibold text-leaf-dark hover:underline cursor-pointer"
          >
            {showTranslations ? "Hide Hindi / Marathi" : "+ Hindi / Marathi"}
          </button>
        </div>
        <input
          type="text"
          value={qEn}
          onChange={(e) => setQEn(e.target.value)}
          placeholder="English reflection question (used as fallback)"
          maxLength={300}
          className="w-full rounded-xl bg-card border border-line px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
        />
        {showTranslations && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <input
              type="text"
              value={qHi}
              onChange={(e) => setQHi(e.target.value)}
              placeholder="Hindi reflection question (optional)"
              maxLength={300}
              className="w-full rounded-xl bg-card border border-line px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
            />
            <input
              type="text"
              value={qMr}
              onChange={(e) => setQMr(e.target.value)}
              placeholder="Marathi reflection question (optional)"
              maxLength={300}
              className="w-full rounded-xl bg-card border border-line px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
            />
          </div>
        )}
      </div>

      {msg && (
        <p
          className={`text-[11px] font-semibold ${
            msg.type === "ok" ? "text-leaf-dark" : "text-pending"
          }`}
        >
          {msg.text}
        </p>
      )}
    </form>
  );
}

export function AdminMonthlyMeetingsPanel({
  batchId,
  batchName,
  meetings,
}: AdminMonthlyMeetingsPanelProps) {
  const [attendeeModal, setAttendeeModal] = useState<AdminMonthlyMeeting | null>(
    null
  );

  return (
    <section className="rounded-3xl bg-card border border-line p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-base font-bold text-mud flex items-center gap-1.5">
            <CalendarIcon className="h-4.5 w-4.5 text-leaf" />
            Monthly meetings
          </h2>
          <p className="text-[11px] text-ink-muted">
            {batchName} • Months 1–12 (India time / IST). Clear empties date, time, and link without removing attendance.
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {meetings.map((meeting) => (
          <MeetingRow
            key={`${batchId}-${meeting.monthNumber}-${meeting.meetingDate ?? ""}-${meeting.meetingTime ?? ""}-${meeting.meetingLink ?? ""}-${meeting.reflectionQuestionEn ?? ""}-${meeting.reflectionQuestionHi ?? ""}-${meeting.reflectionQuestionMr ?? ""}`}
            batchId={batchId}
            meeting={meeting}
            onShowAttendees={setAttendeeModal}
          />
        ))}
      </div>

      {attendeeModal && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setAttendeeModal(null)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-md max-h-[82dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-line/70">
              <div>
                <h3 className="font-serif text-lg font-bold text-mud">
                  Month {attendeeModal.monthNumber} attendance
                </h3>
                <p className="text-xs text-ink-muted">
                  {attendeeModal.attendeeCount}{" "}
                  {attendeeModal.attendeeCount === 1 ? "youth" : "youths"} marked attended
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

            <div className="pt-3 overflow-y-auto space-y-2 flex-1 min-h-0">
              {attendeeModal.attendees.length === 0 ? (
                <p className="py-6 text-center text-xs text-ink-muted">
                  No youths have marked this meeting attended yet.
                </p>
              ) : (
                attendeeModal.attendees.map((a) => (
                  <div
                    key={a.userId}
                    className="rounded-xl bg-cream border border-line px-3 py-2 flex items-center justify-between gap-2"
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
    </section>
  );
}
