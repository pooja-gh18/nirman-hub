"use client";

import { useRef, useState } from "react";
import { sendAnnouncementAction } from "@/app/actions/notifications";
import { BellIcon } from "@/components/Icons";
import type { AdminBatchSummary } from "@/types/nirman";

interface AdminAnnouncementsPanelProps {
  batches: AdminBatchSummary[];
  defaultBatchId: string | null;
}

function makeRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "00000000-0000-4000-8000-" + Date.now().toString(16).padStart(12, "0");
}

export function AdminAnnouncementsPanel({
  batches,
  defaultBatchId,
}: AdminAnnouncementsPanelProps) {
  const [targetBatchId, setTargetBatchId] = useState<string>(
    defaultBatchId ?? "all"
  );
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const sendingRef = useRef(false);
  const requestIdRef = useRef<string>(makeRequestId());

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sendingRef.current) return;

    const cleanTitle = title.trim();
    const cleanMsg = message.trim();
    if (!cleanTitle || !cleanMsg) {
      setFeedback({ type: "err", text: "Please enter both a title and a message." });
      return;
    }

    sendingRef.current = true;
    setSending(true);
    setFeedback(null);

    try {
      const res = await sendAnnouncementAction({
        batchId: targetBatchId === "all" ? null : targetBatchId,
        title: cleanTitle,
        message: cleanMsg,
        clientRequestId: requestIdRef.current,
      });

      if (!res.ok) {
        setFeedback({
          type: "err",
          text: res.error ?? "Could not send announcement.",
        });
        return;
      }

      const count = res.recipientCount ?? 0;
      const label = count === 1 ? "1 youth" : `${count} youths`;
      setFeedback({
        type: "ok",
        text: res.alreadySent
          ? `Already sent to ${label}.`
          : `Announcement sent to ${label}.`,
      });
      setTitle("");
      setMessage("");
      requestIdRef.current = makeRequestId();
    } catch {
      setFeedback({ type: "err", text: "Could not send announcement." });
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return (
    <section className="rounded-3xl bg-card border border-line p-4 space-y-3">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-pending-soft text-pending">
          <BellIcon className="h-4.5 w-4.5" />
        </span>
        <div>
          <h2 className="font-serif text-base font-bold text-mud">
            Send Announcement
          </h2>
          <p className="text-[11px] text-ink-muted">
            Notify completed youths in one batch or across all batches.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-3 py-2 text-xs font-semibold ${
            feedback.type === "ok"
              ? "bg-leaf-pale border-leaf-light text-leaf-dark"
              : "bg-pending-soft border-pending/40 text-pending"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-[220px_minmax(0,1fr)] gap-2.5">
          <label className="block space-y-1">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-mud-soft">
              Recipients
            </span>
            <select
              value={targetBatchId}
              onChange={(e) => {
                setTargetBatchId(e.target.value);
                requestIdRef.current = makeRequestId();
              }}
              className="w-full rounded-xl bg-cream border border-line px-3 py-2 text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
            >
              <option value="all">All batches</option>
              {batches.map((b) => (
                <option key={b.batchId} value={b.batchId}>
                  {b.batchName}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-mud-soft">
              Title
            </span>
            <input
              type="text"
              maxLength={120}
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                requestIdRef.current = makeRequestId();
              }}
              placeholder="e.g. Monthly reflection reminder"
              className="w-full rounded-xl bg-cream border border-line px-3 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-[10.5px] font-bold uppercase tracking-wide text-mud-soft">
            Message
          </span>
          <textarea
            rows={3}
            maxLength={2000}
            required
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              requestIdRef.current = makeRequestId();
            }}
            placeholder="Write your announcement message..."
            className="w-full rounded-xl bg-cream border border-line px-3 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
          />
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending || !title.trim() || !message.trim()}
            className="tap-scale rounded-xl bg-leaf hover:bg-leaf-dark px-4 py-2 text-xs font-bold text-cream disabled:opacity-55 cursor-pointer"
          >
            {sending ? "Sending..." : "Send Announcement"}
          </button>
        </div>
      </form>
    </section>
  );
}
