"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { adminResolveReportAction } from "@/app/actions/community";
import { LockIcon, TrashIcon } from "@/components/Icons";
import { formatLongDate } from "@/lib/dates";
import type { AdminReportedMessage } from "@/types/nirman";

interface AdminReportsPanelProps {
  reports: AdminReportedMessage[];
}

export function AdminReportsPanel({ reports }: AdminReportsPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  function handleResolve(reportId: string, action: "remove" | "dismiss") {
    setFeedback(null);
    startTransition(async () => {
      const res = await adminResolveReportAction({ reportId, action });
      if (!res.ok) {
        setFeedback(res.error ?? "Could not update report.");
        return;
      }
      setFeedback(
        action === "remove"
          ? "Reported message removed."
          : "Report dismissed."
      );
      router.refresh();
    });
  }

  return (
    <section className="rounded-3xl bg-card border border-line p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-base font-bold text-mud">
            Reported Messages
          </h2>
          <p className="text-[11px] text-ink-muted">
            Only reported messages appear here. Admins cannot read other chats.
          </p>
        </div>
        <span className="rounded-full bg-pending-soft px-2.5 py-0.5 text-[10.5px] font-bold text-pending">
          {reports.length} open
        </span>
      </div>

      {feedback && (
        <p className="rounded-xl bg-leaf-pale border border-leaf-light px-3 py-2 text-xs font-semibold text-leaf-dark">
          {feedback}
        </p>
      )}

      {reports.length === 0 ? (
        <div className="rounded-2xl bg-cream border border-dashed border-line p-4 text-center text-xs text-ink-muted flex flex-col items-center gap-1">
          <LockIcon className="h-4 w-4 text-leaf" />
          <span>No open reported messages right now.</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 lg:gap-3">
          {reports.map((rep) => (
            <div
              key={rep.reportId}
              className="rounded-2xl bg-cream border border-pending/40 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-[10.5px] text-ink-muted">
                <span className="font-bold text-mud uppercase tracking-wider truncate">
                  {rep.groupName}
                </span>
                <span>{formatLongDate(rep.reportedAt.slice(0, 10))}</span>
              </div>

              <div className="rounded-xl bg-card border border-line p-2.5 text-sm text-ink whitespace-pre-wrap">
                {rep.messageContent}
              </div>

              <div className="text-[11px] text-ink-muted space-y-0.5">
                <p>
                  <strong className="text-mud">Sender:</strong> {rep.senderName} •{" "}
                  <strong className="text-mud">Reported by:</strong> {rep.reporterName}
                </p>
                <p>
                  <strong className="text-mud">Reason:</strong> {rep.reason}
                </p>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleResolve(rep.reportId, "remove")}
                  className="tap-scale flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-pending py-2 text-xs font-bold text-cream disabled:opacity-60 cursor-pointer"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  Remove Message
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleResolve(rep.reportId, "dismiss")}
                  className="tap-scale rounded-xl bg-card border border-line px-3.5 py-2 text-xs font-bold text-mud disabled:opacity-60 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
