"use client";

import { useEffect, useState } from "react";

type OverlayPhase = "hidden" | "visible" | "fading";

interface OverlayState {
  phase: OverlayPhase;
  cycleId: number;
}

const SHOW_DELAY_MS = 400;
const MIN_VISIBLE_MS = 800;
const FADE_OUT_MS = 180;

let activeCount = 0;
let shownAt = 0;
let currentState: OverlayState = { phase: "hidden", cycleId: 0 };
let showTimer: ReturnType<typeof setTimeout> | null = null;
let minTimer: ReturnType<typeof setTimeout> | null = null;
let fadeTimer: ReturnType<typeof setTimeout> | null = null;

const listeners = new Set<(state: OverlayState) => void>();

function emit(next: OverlayState) {
  currentState = next;
  listeners.forEach((fn) => fn(next));
}

function clearTimers() {
  if (showTimer !== null) {
    clearTimeout(showTimer);
    showTimer = null;
  }
  if (minTimer !== null) {
    clearTimeout(minTimer);
    minTimer = null;
  }
  if (fadeTimer !== null) {
    clearTimeout(fadeTimer);
    fadeTimer = null;
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function startFadeOut() {
  emit({ phase: "fading", cycleId: currentState.cycleId });
  fadeTimer = setTimeout(() => {
    fadeTimer = null;
    if (activeCount === 0) {
      emit({ phase: "hidden", cycleId: currentState.cycleId });
    }
  }, FADE_OUT_MS);
}

/**
 * Signal mounted by `<NirmanLoader fullScreen />`:
 * - Only shows the overlay if loading lasts longer than 0.4s (fast loads show nothing).
 * - Once shown, keeps it visible for at least 0.8s so the plant finishes growing,
 *   then fades out quickly (skipped for reduced motion).
 */
export function NirmanLoaderSignal() {
  useEffect(() => {
    activeCount += 1;
    clearTimers();

    if (currentState.phase === "hidden") {
      showTimer = setTimeout(() => {
        showTimer = null;
        if (activeCount > 0) {
          shownAt = performance.now();
          emit({ phase: "visible", cycleId: currentState.cycleId + 1 });
        }
      }, SHOW_DELAY_MS);
    } else if (currentState.phase === "fading") {
      emit({ phase: "visible", cycleId: currentState.cycleId });
    }

    return () => {
      activeCount = Math.max(0, activeCount - 1);
      if (activeCount > 0) return;

      // Finished before the 0.4s delay elapsed: cancel and show nothing.
      if (showTimer !== null) {
        clearTimeout(showTimer);
        showTimer = null;
        return;
      }

      clearTimers();

      if (currentState.phase !== "visible") return;

      if (prefersReducedMotion()) {
        emit({ phase: "hidden", cycleId: currentState.cycleId });
        return;
      }

      const elapsed = performance.now() - shownAt;
      const remaining = Math.max(0, MIN_VISIBLE_MS - elapsed);

      if (remaining === 0) {
        startFadeOut();
      } else {
        minTimer = setTimeout(() => {
          minTimer = null;
          if (activeCount === 0) {
            startFadeOut();
          }
        }, remaining);
      }
    };
  }, []);

  return null;
}

/**
 * Root-level SVG plant rendered inside the persistent overlay.
 */
export function NirmanPlantSvg({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* 1. Soil mound */}
      <path
        className="nirman-loader-soil"
        d="M28 98C36 86 50 83 60 83C70 83 84 86 92 98C82 103 38 103 28 98Z"
        fill="#6B4A32"
      />

      {/* 2. Seed sprouting */}
      <ellipse
        className="nirman-loader-seed"
        cx="60"
        cy="86"
        rx="5.5"
        ry="4"
        fill="#8D6B52"
      />

      {/* 3+4. Living plant group that sways gently after the 0.8s growth */}
      <g className="nirman-loader-plant">
        {/* Stem */}
        <path
          className="nirman-loader-stem"
          d="M60 87C60 76 63 67 60 56C58 48 56 42 56 36"
          stroke="#7FB33A"
          strokeWidth="4.2"
          strokeLinecap="round"
        />

        {/* Left leaf + white figure */}
        <g
          className="nirman-loader-leaf nirman-loader-leaf-1"
          style={{ transformOrigin: "57px 62px" }}
        >
          <path
            d="M57 62C42 63 29 53 26 35C41 37 54 45 57 62Z"
            fill="#92C53A"
          />
          <circle cx="38" cy="44" r="2.2" fill="#FFFDF8" />
          <path
            d="M36 53C40 50 45 48 51 54M40 51L37 47M43 50L47 46"
            stroke="#FFFDF8"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>

        {/* Top leaf + white figure */}
        <g
          className="nirman-loader-leaf nirman-loader-leaf-2"
          style={{ transformOrigin: "56px 40px" }}
        >
          <path
            d="M56 40C44 31 44 16 58 8C71 17 71 31 56 40Z"
            fill="#92C53A"
          />
          <circle cx="58" cy="18" r="2.2" fill="#FFFDF8" />
          <path
            d="M57 34C57 29 57 25 58 22M57 27L53 23M57 27L62 23"
            stroke="#FFFDF8"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>

        {/* Right leaf + white figure */}
        <g
          className="nirman-loader-leaf nirman-loader-leaf-3"
          style={{ transformOrigin: "61px 55px" }}
        >
          <path
            d="M61 55C70 43 85 41 96 52C84 65 70 67 61 55Z"
            fill="#92C53A"
          />
          <circle cx="82" cy="52" r="2.2" fill="#FFFDF8" />
          <path
            d="M65 54C71 53 75 53 79 54M72 53L76 49M72 53L76 58"
            stroke="#FFFDF8"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
      </g>
    </svg>
  );
}

/**
 * Mounted once in RootLayout so the full-screen loader stays visible for
 * at least 1 second across route navigation, then fades out quickly.
 */
export function NirmanLoaderHost() {
  const [state, setState] = useState<OverlayState>(currentState);

  useEffect(() => {
    listeners.add(setState);
    return () => {
      listeners.delete(setState);
    };
  }, []);

  if (state.phase === "hidden") return null;

  return (
    <div
      role="status"
      aria-label="Loading"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-cream-dark transition-opacity duration-[180ms] ease-out ${
        state.phase === "fading"
          ? "opacity-0 pointer-events-none"
          : "opacity-100"
      }`}
    >
      <NirmanPlantSvg key={state.cycleId} className="w-[82px] h-[82px]" />
    </div>
  );
}
