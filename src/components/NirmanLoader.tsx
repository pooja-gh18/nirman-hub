import {
  NirmanLoaderSignal,
  NirmanPlantSvg,
} from "@/components/NirmanLoaderHost";

interface NirmanLoaderProps {
  /** Centers vertically in the viewport (used by loading.tsx and page Suspense). */
  fullScreen?: boolean;
  /** Smaller inline version for modals/panels (e.g., admin reflections panel). */
  compact?: boolean;
  className?: string;
}

/**
 * Lightweight, CSS-only animated SVG loader inspired by the NIRMAN plant logo:
 * grows in 0.8s (soil -> seed -> stem -> 3 leaves with white figures), then gently
 * sways while loading continues. Respects prefers-reduced-motion.
 */
export function NirmanLoader({
  fullScreen = false,
  compact = false,
  className = "",
}: NirmanLoaderProps) {
  const sizeClass = compact ? "w-12 h-12" : "w-[82px] h-[82px]";
  const wrapClass = fullScreen
    ? "min-h-dvh w-full flex items-center justify-center bg-cream-dark"
    : compact
    ? "py-6 w-full flex items-center justify-center"
    : "min-h-[40dvh] w-full flex items-center justify-center";

  return (
    <div
      role="status"
      aria-label="Loading"
      className={`${wrapClass} ${className}`.trim()}
    >
      {fullScreen && <NirmanLoaderSignal />}
      <NirmanPlantSvg className={sizeClass} />
    </div>
  );
}
