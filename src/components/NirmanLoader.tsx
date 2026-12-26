"use client";

import { useEffect, useState } from "react";
import {
  NirmanLoaderSignal,
  NirmanPlantSvg,
} from "@/components/NirmanLoaderHost";

interface NirmanLoaderProps {
  /** Uses the persistent root overlay across route navigation / Suspense boundaries. */
  fullScreen?: boolean;
  /** Smaller inline version for modals/panels (e.g., admin reflections panel). */
  compact?: boolean;
  className?: string;
}

const INLINE_SHOW_DELAY_MS = 400;

/**
 * Lightweight, CSS-only animated SVG loader inspired by the NIRMAN plant logo:
 * - Appears only if loading takes longer than 0.4s.
 * - Grows in 0.8s (soil -> seed -> stem -> 3 leaves with white figures), then gently
 *   sways while loading continues. Respects prefers-reduced-motion.
 */
export function NirmanLoader({
  fullScreen = false,
  compact = false,
  className = "",
}: NirmanLoaderProps) {
  const [showInline, setShowInline] = useState(false);

  useEffect(() => {
    if (fullScreen) return;
    const timer = setTimeout(() => {
      setShowInline(true);
    }, INLINE_SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [fullScreen]);

  if (fullScreen) {
    return (
      <div className={`min-h-dvh w-full bg-cream-dark ${className}`.trim()}>
        <NirmanLoaderSignal />
      </div>
    );
  }

  const sizeClass = compact ? "w-12 h-12" : "w-[82px] h-[82px]";
  const wrapClass = compact
    ? "py-6 w-full flex items-center justify-center"
    : "min-h-[40dvh] w-full flex items-center justify-center";

  if (!showInline) {
    return <div className={`${wrapClass} ${className}`.trim()} />;
  }

  return (
    <div
      role="status"
      aria-label="Loading"
      className={`${wrapClass} ${className}`.trim()}
    >
      <NirmanPlantSvg className={sizeClass} />
    </div>
  );
}
