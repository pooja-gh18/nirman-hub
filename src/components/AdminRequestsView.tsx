"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setYouthApprovalAction } from "@/app/actions/admin";
import { CloseIcon, PhoneIcon } from "@/components/Icons";
import { formatLongDate, toDateKeyIST } from "@/lib/dates";
import type { AdminApprovalRequest } from "@/types/nirman";

interface AdminRequestsViewProps {
  requests: AdminApprovalRequest[];
}

export function AdminRequestsView({ requests }: AdminRequestsViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [confirmReject, setConfirmReject] =
    useState<AdminApprovalRequest | null>(null);

  const pendingList = requests.filter((r) => r.approvalStatus === "pending");
  const rejectedList = requests.filter((r) => r.approvalStatus === "rejected");

  function handleAction(req: AdminApprovalRequest, status: "approved" | "rejected") {
    setFeedback(null);
    startTransition(async () => {
      const res = await setYouthApprovalAction(req.userId, status);
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: res.error ?? "Could not update account status.",
        });
        return;
      }
      setConfirmReject(null);
      setFeedback({
        type: "ok",
        text:
          status === "approved"
            ? `${req.fullName} has been approved.`
            : `${req.fullName}'s request was rejected.`,
      });
      router.refresh();
    });
  }

  return (
    <div className="px-4 md:px-6 lg:px-8 py-4 lg:py-6 space-y-5">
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

      {/* Pending Requests */}
      <section className="rounded-3xl bg-card border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-base font-bold text-mud">
              Pending Requests
            </h2>
            <p className="text-[11px] text-ink-muted">
              Review new youth sign-ups before granting access to the app.
            </p>
          </div>
          <span className="rounded-full bg-pending-soft border border-pending/35 px-3 py-1 text-xs font-bold text-pending shrink-0">
            {pendingList.length} pending
          </span>
        </div>

        {pendingList.length === 0 ? (
          <p className="rounded-2xl bg-cream border border-dashed border-line p-6 text-center text-xs text-ink-muted">
            No pending requests right now.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingList.map((req) => (
              <div
                key={req.userId}
                className="rounded-2xl bg-cream border border-line p-3.5 space-y-2.5"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-serif text-sm font-bold text-mud truncate">
                    {req.fullName}
                  </p>
                  <p className="text-[11px] text-ink-muted truncate">
                    {req.email || "No email"}
                  </p>
                </div>

                <div className="space-y-1 text-[11px] text-ink-muted">
                  <p className="inline-flex items-center gap-1 font-semibold text-mud">
                    <PhoneIcon className="h-3 w-3 text-leaf" />
                    {req.phone || "No phone"}
                  </p>
                  <p>
                    <strong className="text-mud">Batch:</strong> {req.batchName}
                  </p>
                  <p>
                    <strong className="text-mud">Requested:</strong>{" "}
                    {formatLongDate(toDateKeyIST(req.requestedAt))}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleAction(req, "approved")}
                    className="tap-scale flex-1 rounded-xl bg-leaf hover:bg-leaf-dark py-2 text-xs font-bold text-cream disabled:opacity-55 cursor-pointer"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setConfirmReject(req)}
                    className="tap-scale flex-1 rounded-xl bg-card border border-line py-2 text-xs font-bold text-pending hover:bg-pending-soft hover:border-pending disabled:opacity-55 cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Rejected Requests */}
      <section className="rounded-3xl bg-card border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-base font-bold text-mud">
              Rejected Requests
            </h2>
            <p className="text-[11px] text-ink-muted">
              You can approve a previously rejected youth at any time.
            </p>
          </div>
          <span className="rounded-full bg-cream border border-line px-3 py-1 text-xs font-bold text-mud shrink-0">
            {rejectedList.length}
          </span>
        </div>

        {rejectedList.length === 0 ? (
          <p className="rounded-2xl bg-cream border border-dashed border-line p-6 text-center text-xs text-ink-muted">
            No rejected requests.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {rejectedList.map((req) => (
              <div
                key={req.userId}
                className="rounded-2xl bg-cream border border-line p-3.5 space-y-2.5"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-serif text-sm font-bold text-mud truncate">
                    {req.fullName}
                  </p>
                  <p className="text-[11px] text-ink-muted truncate">
                    {req.email || "No email"}
                  </p>
                </div>

                <div className="space-y-1 text-[11px] text-ink-muted">
                  <p className="inline-flex items-center gap-1 font-semibold text-mud">
                    <PhoneIcon className="h-3 w-3 text-leaf" />
                    {req.phone || "No phone"}
                  </p>
                  <p>
                    <strong className="text-mud">Batch:</strong> {req.batchName}
                  </p>
                  <p>
                    <strong className="text-mud">Requested:</strong>{" "}
                    {formatLongDate(toDateKeyIST(req.requestedAt))}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleAction(req, "approved")}
                  className="tap-scale w-full rounded-xl bg-leaf hover:bg-leaf-dark py-2 text-xs font-bold text-cream disabled:opacity-55 cursor-pointer"
                >
                  Approve
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reject Confirmation Modal */}
      {confirmReject && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setConfirmReject(null)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-sm rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-7 md:pb-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-serif text-lg font-bold text-mud">
                Reject request?
              </h3>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmReject(null)}
                aria-label="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-ink-muted">
              Are you sure you want to reject{" "}
              <strong className="text-mud">{confirmReject.fullName}</strong>? They
              will not be able to access the app unless you approve them later.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmReject(null)}
                className="flex-1 rounded-xl bg-cream border border-line py-2.5 text-xs font-bold text-mud cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleAction(confirmReject, "rejected")}
                className="flex-1 rounded-xl bg-pending hover:bg-pending/90 py-2.5 text-xs font-bold text-cream disabled:opacity-55 cursor-pointer"
              >
                {isPending ? "Rejecting..." : "Confirm Reject"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
