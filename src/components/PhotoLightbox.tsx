"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "@/components/Icons";
import { formatLongDate } from "@/lib/dates";
import { fmt } from "@/lib/i18n";
import type { BatchPhotoItem } from "@/types/nirman";

interface PhotoLightboxLabels {
  close: string;
  zoomIn: string;
  zoomOut: string;
  reset: string;
  prev: string;
  next: string;
  uploadedBy: string;
}

interface PhotoLightboxProps {
  photos: BatchPhotoItem[];
  index: number;
  onIndexChange: (nextIndex: number) => void;
  onClose: () => void;
  labels: PhotoLightboxLabels;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;

export function PhotoLightbox({
  photos,
  index,
  onIndexChange,
  onClose,
  labels,
}: PhotoLightboxProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
    null
  );
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const photo = photos[index];
  const hasMultiple = photos.length > 1;

  const resetView = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const clampScale = (value: number) =>
    Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(value.toFixed(2))));

  const handleZoomIn = useCallback(() => {
    setScale((prev) => clampScale(prev + 0.5));
  }, []);

  const handleZoomOut = useCallback(() => {
    setScale((prev) => {
      const next = clampScale(prev - 0.5);
      if (next === 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  }, []);

  const goPrev = useCallback(() => {
    if (!hasMultiple) return;
    resetView();
    onIndexChange((index - 1 + photos.length) % photos.length);
  }, [hasMultiple, index, onIndexChange, photos.length, resetView]);

  const goNext = useCallback(() => {
    if (!hasMultiple) return;
    resetView();
    onIndexChange((index + 1) % photos.length);
  }, [hasMultiple, index, onIndexChange, photos.length, resetView]);

  // Keyboard shortcuts: Esc to close, Left/Right arrows for prev/next, +/- for zoom
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key === "ArrowRight") goNext();
      else if (e.key === "+" || e.key === "=") handleZoomIn();
      else if (e.key === "-") handleZoomOut();
      else if (e.key === "0") resetView();
    }
    window.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [goNext, goPrev, handleZoomIn, handleZoomOut, onClose, resetView]);

  // Mouse-wheel zoom (non-passive so page behind doesn't scroll)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.25 : -0.25;
      setScale((prev) => {
        const next = clampScale(prev + delta);
        if (next === 1) setOffset({ x: 0, y: 0 });
        return next;
      });
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Mouse drag when zoomed
  function handleMouseDown(e: React.MouseEvent) {
    if (scale <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  }

  function handleMouseMove(e: React.MouseEvent) {
    if (!isDragging || !dragStartRef.current) return;
    setOffset({
      x: dragStartRef.current.ox + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.oy + (e.clientY - dragStartRef.current.y),
    });
  }

  function handleMouseUp() {
    setIsDragging(false);
    dragStartRef.current = null;
  }

  // Touch pinch-to-zoom & single-finger drag when zoomed
  function getTouchDistance(touches: React.TouchList): number {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  }

  function handleTouchStart(e: React.TouchEvent) {
    if (e.touches.length === 2) {
      pinchStartRef.current = {
        dist: getTouchDistance(e.touches),
        scale,
      };
      dragStartRef.current = null;
    } else if (e.touches.length === 1 && scale > 1) {
      dragStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        ox: offset.x,
        oy: offset.y,
      };
    }
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dist = getTouchDistance(e.touches);
      const ratio = dist / pinchStartRef.current.dist;
      const next = clampScale(pinchStartRef.current.scale * ratio);
      setScale(next);
      if (next === 1) setOffset({ x: 0, y: 0 });
    } else if (e.touches.length === 1 && dragStartRef.current && scale > 1) {
      setOffset({
        x: dragStartRef.current.ox + (e.touches[0].clientX - dragStartRef.current.x),
        y: dragStartRef.current.oy + (e.touches[0].clientY - dragStartRef.current.y),
      });
    }
  }

  function handleTouchEnd() {
    pinchStartRef.current = null;
    dragStartRef.current = null;
  }

  if (!photo) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/92 text-cream flex flex-col select-none"
      role="dialog"
      aria-modal="true"
    >
      {/* Top toolbar */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 bg-black/50 backdrop-blur-sm border-b border-white/10">
        <span className="text-xs font-semibold text-cream/85">
          {index + 1} / {photos.length} • {Math.round(scale * 100)}%
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={scale <= MIN_SCALE}
            aria-label={labels.zoomOut}
            title={labels.zoomOut}
            className="rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-40 px-3 py-1.5 text-sm font-bold cursor-pointer"
          >
            −
          </button>
          <button
            type="button"
            onClick={resetView}
            className="rounded-full bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            {labels.reset}
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={scale >= MAX_SCALE}
            aria-label={labels.zoomIn}
            title={labels.zoomIn}
            className="rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-40 px-3 py-1.5 text-sm font-bold cursor-pointer"
          >
            +
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.close}
            title={labels.close}
            className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/20 hover:bg-white/30 cursor-pointer"
          >
            <CloseIcon className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {/* Image stage */}
      <div
        ref={stageRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`relative flex-1 min-h-0 flex items-center justify-center overflow-hidden touch-none ${
          scale > 1 ? (isDragging ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in"
        }`}
        onClick={(e) => {
          if (e.target === stageRef.current && scale === 1) {
            onClose();
          }
        }}
      >
        {hasMultiple && (
          <button
            type="button"
            onClick={goPrev}
            aria-label={labels.prev}
            title={labels.prev}
            className="absolute left-3 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 hover:bg-black/80 text-cream border border-white/15 cursor-pointer"
          >
            <ChevronLeftIcon className="h-5 w-5" />
          </button>
        )}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.signedUrl}
          alt={photo.caption || photo.uploaderName}
          draggable={false}
          onDoubleClick={() => (scale > 1 ? resetView() : setScale(2))}
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            transition: isDragging ? "none" : "transform 120ms ease-out",
          }}
          className="max-h-full max-w-full object-contain pointer-events-auto"
        />

        {hasMultiple && (
          <button
            type="button"
            onClick={goNext}
            aria-label={labels.next}
            title={labels.next}
            className="absolute right-3 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 hover:bg-black/80 text-cream border border-white/15 cursor-pointer"
          >
            <ChevronRightIcon className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Caption footer */}
      <div className="shrink-0 px-4 py-3 bg-black/55 backdrop-blur-sm border-t border-white/10 text-center">
        {photo.caption && (
          <p className="text-sm font-medium text-cream">{photo.caption}</p>
        )}
        <p className="text-xs text-cream/75 mt-0.5">
          {fmt(labels.uploadedBy, {
            name: photo.uploaderName,
            date: formatLongDate(photo.createdAt),
          })}
        </p>
      </div>
    </div>
  );
}
