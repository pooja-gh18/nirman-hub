"use client";

import { useState } from "react";
import {
  CheckIcon,
  CloseIcon,
  LockIcon,
  SparkLeafIcon,
  TreeIllustration,
} from "@/components/Icons";
import type { JourneyMonth } from "@/types/nirman";

interface JourneyViewProps {
  months: JourneyMonth[];
  preworkshopSummary: {
    title: string;
    status: "completed" | "pending";
    completedCount: number;
    totalCount: number;
    note: string;
  };
}

type ModalPayload =
  | { kind: "reflection"; title: string; subtitle: string; note: string; status: string }
  | { kind: "letter" };

export function JourneyView({ months, preworkshopSummary }: JourneyViewProps) {
  const [modal, setModal] = useState<ModalPayload | null>(null);

  // Reverse order so the winding trail rises from bottom (Pre-workshop -> 1.0) to top (2.0), matching /design sketch!
  const reversedMonths = [...months].reverse();

  return (
    <div className="px-4 pt-4 pb-6">
      {/* Legend strip */}
      <div className="mb-4 rounded-2xl bg-card border border-line px-3.5 py-2.5 flex items-center justify-between text-[11px] font-medium text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-leaf text-cream font-bold text-[10px]">
            R
          </span>
          Reflection
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-pending text-cream font-bold text-[10px]">
            R
          </span>
          In progress
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-cream-dark border border-mud-soft text-mud font-bold text-[9px]">
            1.0
          </span>
          Milestone
        </span>
      </div>

      {/* Scenic vertical winding path */}
      <div className="relative rounded-3xl bg-gradient-to-b from-[#E8F1DC] via-[#F4EFE2] to-[#EDE2CF] border border-line overflow-hidden py-6 px-3 shadow-[inset_0_0_24px_rgba(107,74,50,0.06)]">
        {/* Continuous SVG Winding Dirt Path */}
        <svg
          viewBox="0 0 360 1320"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          {/* Outer grassy shadow */}
          <path
            d="M180 1290 C 90 1240, 270 1160, 180 1090 C 80 1010, 280 940, 180 860 C 80 780, 280 700, 180 620 C 80 540, 280 460, 180 380 C 80 300, 280 220, 180 140 C 120 85, 220 45, 180 10"
            fill="none"
            stroke="#C9B79B"
            strokeWidth="44"
            strokeLinecap="round"
            opacity="0.65"
          />
          {/* Mud-brown trail edge */}
          <path
            d="M180 1290 C 90 1240, 270 1160, 180 1090 C 80 1010, 280 940, 180 860 C 80 780, 280 700, 180 620 C 80 540, 280 460, 180 380 C 80 300, 280 220, 180 140 C 120 85, 220 45, 180 10"
            fill="none"
            stroke="#6B4A32"
            strokeWidth="30"
            strokeLinecap="round"
            opacity="0.22"
          />
          {/* Warm cream trail surface */}
          <path
            d="M180 1290 C 90 1240, 270 1160, 180 1090 C 80 1010, 280 940, 180 860 C 80 780, 280 700, 180 620 C 80 540, 280 460, 180 380 C 80 300, 280 220, 180 140 C 120 85, 220 45, 180 10"
            fill="none"
            stroke="#F7F2E8"
            strokeWidth="22"
            strokeLinecap="round"
          />
          {/* Dashed center stepping line */}
          <path
            d="M180 1290 C 90 1240, 270 1160, 180 1090 C 80 1010, 280 940, 180 860 C 80 780, 280 700, 180 620 C 80 540, 280 460, 180 380 C 80 300, 280 220, 180 140 C 120 85, 220 45, 180 10"
            fill="none"
            stroke="#6B4A32"
            strokeWidth="2.5"
            strokeDasharray="6 10"
            strokeLinecap="round"
            opacity="0.45"
          />
        </svg>

        <div className="relative z-10 flex flex-col gap-5">
          {/* TOP MILESTONE: Workshop 2.0 */}
          <div className="relative flex flex-col items-center py-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-leaf-dark mb-1">
              ∞ Keep Growing
            </span>
            <div className="relative flex items-center justify-center w-full">
              <TreeIllustration
                variant={0}
                className="w-12 h-14 absolute left-3 top-0 opacity-90"
              />
              <div className="h-20 w-20 rounded-full bg-card border-4 border-leaf shadow-md flex flex-col items-center justify-center">
                <span className="font-serif text-xl font-bold text-leaf-dark leading-none">
                  2.0
                </span>
                <span className="text-[9px] font-bold uppercase tracking-wider text-mud-soft mt-0.5">
                  Workshop
                </span>
              </div>
              <TreeIllustration
                variant={1}
                className="w-11 h-13 absolute right-4 top-1 opacity-90"
              />
            </div>
            <p className="mt-2 rounded-full bg-card/90 border border-line px-3 py-0.5 text-[11px] font-semibold text-mud">
              Letter to Self unlocks here
            </p>
          </div>

          {/* 12 MONTHS with alternating "R" reflection flags & trees */}
          <div className="flex flex-col gap-4">
            {reversedMonths.map((month, idx) => {
              const isLeft = month.monthNumber % 2 === 1;
              const isCurrent = month.status === "current";
              const isCompleted = month.status === "completed";
              const showTree = idx % 3 === 1;
              const treeVariant = (idx % 3) as 0 | 1 | 2;

              const flagClasses = isCompleted
                ? "bg-leaf text-cream border-leaf-dark"
                : isCurrent
                ? "bg-pending text-cream border-pending shadow-sm"
                : "bg-card text-mud-soft border-line";

              return (
                <div
                  key={month.monthNumber}
                  className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-h-[62px]"
                >
                  {/* Left lane */}
                  <div className="flex items-center justify-end pr-1">
                    {isLeft ? (
                      <button
                        type="button"
                        onClick={() =>
                          setModal({
                            kind: "reflection",
                            title: `${month.label}: ${month.reflectionTitle}`,
                            subtitle: month.calendarLabel,
                            note: month.reflectionNote ?? month.reflectionPrompt,
                            status: isCompleted
                              ? "Reflection Saved"
                              : isCurrent
                              ? "Current Month (Draft Preview)"
                              : "Upcoming Month",
                          })
                        }
                        className="tap-scale group flex items-center gap-2 rounded-2xl bg-card/95 border border-line px-2.5 py-1.5 shadow-xs hover:border-leaf-light cursor-pointer"
                      >
                        <div className="text-right">
                          <p className="text-[11px] font-bold text-mud leading-tight">
                            {month.label}
                          </p>
                          <p className="text-[9.5px] text-ink-muted leading-tight">
                            {month.calendarLabel}
                          </p>
                        </div>
                        <span
                          title="Open reflection flag"
                          className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-serif text-sm font-bold ${flagClasses}`}
                        >
                          R
                          <span
                            className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-2 w-0.5 ${
                              isCompleted
                                ? "bg-leaf-dark"
                                : isCurrent
                                ? "bg-pending"
                                : "bg-mud-soft/40"
                            }`}
                          />
                        </span>
                      </button>
                    ) : showTree ? (
                      <TreeIllustration
                        variant={treeVariant}
                        className="w-11 h-12 mr-2 opacity-90"
                      />
                    ) : null}
                  </div>

                  {/* Center path milestone dot */}
                  <div className="flex items-center justify-center">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] font-bold shadow-xs ${
                        isCompleted
                          ? "bg-leaf border-card text-cream"
                          : isCurrent
                          ? "bg-pending border-card text-cream ring-4 ring-pending/20"
                          : "bg-cream border-mud-soft/40 text-mud-soft"
                      }`}
                    >
                      {isCompleted ? (
                        <CheckIcon className="h-3.5 w-3.5" />
                      ) : (
                        month.monthNumber
                      )}
                    </span>
                  </div>

                  {/* Right lane */}
                  <div className="flex items-center justify-start pl-1">
                    {!isLeft ? (
                      <button
                        type="button"
                        onClick={() =>
                          setModal({
                            kind: "reflection",
                            title: `${month.label}: ${month.reflectionTitle}`,
                            subtitle: month.calendarLabel,
                            note: month.reflectionNote ?? month.reflectionPrompt,
                            status: isCompleted
                              ? "Reflection Saved"
                              : isCurrent
                              ? "Current Month (Draft Preview)"
                              : "Upcoming Month",
                          })
                        }
                        className="tap-scale group flex items-center gap-2 rounded-2xl bg-card/95 border border-line px-2.5 py-1.5 shadow-xs hover:border-leaf-light cursor-pointer"
                      >
                        <span
                          title="Open reflection flag"
                          className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-serif text-sm font-bold ${flagClasses}`}
                        >
                          R
                          <span
                            className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-2 w-0.5 ${
                              isCompleted
                                ? "bg-leaf-dark"
                                : isCurrent
                                ? "bg-pending"
                                : "bg-mud-soft/40"
                            }`}
                          />
                        </span>
                        <div className="text-left">
                          <p className="text-[11px] font-bold text-mud leading-tight">
                            {month.label}
                          </p>
                          <p className="text-[9.5px] text-ink-muted leading-tight">
                            {month.calendarLabel}
                          </p>
                        </div>
                      </button>
                    ) : showTree ? (
                      <TreeIllustration
                        variant={treeVariant}
                        className="w-11 h-12 ml-2 opacity-90"
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          {/* WORKSHOP 1.0 + LETTER TO SELF */}
          <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-2 pt-3">
            <div className="flex justify-end pr-2">
              <TreeIllustration variant={2} className="w-12 h-14 opacity-90" />
            </div>

            <div className="h-18 w-18 rounded-full bg-mud text-cream border-4 border-card shadow-md flex flex-col items-center justify-center">
              <span className="font-serif text-lg font-bold leading-none">1.0</span>
              <span className="text-[8.5px] font-semibold uppercase tracking-wider text-cream/85 mt-0.5">
                Workshop
              </span>
            </div>

            <div className="flex justify-start pl-1">
              <button
                type="button"
                onClick={() => setModal({ kind: "letter" })}
                className="tap-scale rounded-2xl bg-card border border-mud/30 px-3 py-2 text-left shadow-xs hover:border-mud cursor-pointer"
              >
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-mud">
                  <LockIcon className="h-3 w-3 text-pending" />
                  Sealed
                </span>
                <p className="text-[11.5px] font-bold text-mud leading-tight mt-0.5">
                  Letter to Self
                </p>
                <p className="text-[9.5px] text-ink-muted leading-tight">
                  Opens at 2.0
                </p>
              </button>
            </div>
          </div>

          {/* START: Pre-workshop node */}
          <div className="relative flex flex-col items-center pt-2 pb-1">
            <button
              type="button"
              onClick={() =>
                setModal({
                  kind: "reflection",
                  title: preworkshopSummary.title,
                  subtitle: `${preworkshopSummary.completedCount} / ${preworkshopSummary.totalCount} items complete`,
                  note: preworkshopSummary.note,
                  status: "Pre-workshop Complete",
                })
              }
              className="tap-scale flex items-center gap-2.5 rounded-2xl bg-card border-2 border-leaf px-4 py-2.5 shadow-sm cursor-pointer"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-leaf text-cream">
                <SparkLeafIcon className="h-5 w-5" />
              </span>
              <div className="text-left">
                <p className="font-serif text-sm font-bold text-mud leading-tight">
                  Pre-workshop
                </p>
                <p className="text-[11px] font-semibold text-leaf">
                  Start of your journey ✓
                </p>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom-sheet modal for Reflections & Letter preview */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
          role="dialog"
          aria-modal="true"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-[430px] rounded-t-3xl bg-card border-t border-line p-5 pb-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                {modal.kind === "letter" ? (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-full bg-pending-soft px-2.5 py-0.5 text-[11px] font-bold text-pending">
                      <LockIcon className="h-3 w-3" /> Sealed until Workshop 2.0
                    </span>
                    <h3 className="mt-2 font-serif text-lg font-bold text-mud">
                      Letter to Self
                    </h3>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-full bg-leaf-pale px-2.5 py-0.5 text-[11px] font-bold text-leaf-dark">
                      {modal.status}
                    </span>
                    <h3 className="mt-2 font-serif text-lg font-bold text-mud">
                      {modal.title}
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">{modal.subtitle}</p>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl bg-cream border border-line p-4">
              {modal.kind === "letter" ? (
                <p className="text-sm leading-relaxed text-ink">
                  At Workshop 1.0, you will write one personal letter to your future self. Once saved, it cannot be read or edited until Workshop 2.0 — enforced directly by Supabase Row Level Security using database time (Stage 3).
                </p>
              ) : (
                <p className="text-sm leading-relaxed text-ink">{modal.note}</p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setModal(null)}
              className="mt-4 w-full rounded-2xl bg-leaf py-3 text-sm font-bold text-cream cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
