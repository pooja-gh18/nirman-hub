"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import {
  deleteBatchPhotoAction,
  loadMoreBatchPhotosAction,
  saveBatchPhotoRecordAction,
} from "@/app/actions/photos";
import {
  LeafSprig,
  LockIcon,
  PhotosIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { formatLongDate } from "@/lib/dates";
import { fmt, getTranslations } from "@/lib/i18n";
import { compressImageForUpload } from "@/lib/image-compress";
import { createClient } from "@/lib/supabase/client";
import type { BatchPhotoItem } from "@/types/nirman";

interface BatchPhotosPanelProps {
  batchId: string | null;
  batchName: string;
  userId: string;
  workshop1Date: string | null;
  canUploadAndView: boolean;
  photos: BatchPhotoItem[];
  initialHasMore?: boolean;
  initialMyPhotoCount?: number;
  isAdminMode?: boolean;
}

export function BatchPhotosPanel({
  batchId,
  batchName,
  userId,
  workshop1Date,
  canUploadAndView,
  photos,
  initialHasMore = false,
  initialMyPhotoCount = 0,
  isAdminMode = false,
}: BatchPhotosPanelProps) {
  const router = useRouter();
  const langCtx = useLanguage();
  // Keep admin panel strictly in English
  const t = isAdminMode ? getTranslations("en") : langCtx.t;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isPending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [extraPhotos, setExtraPhotos] = useState<BatchPhotoItem[]>([]);
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => new Set());
  const [hasMoreOverride, setHasMoreOverride] = useState<boolean | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pendingUploadedPaths, setPendingUploadedPaths] = useState<string[]>([]);
  const [limitHitFromServer, setLimitHitFromServer] = useState(false);

  // Deduplicate this youth's own count against server-refreshed `photos`
  // so uploading a 1st photo and calling router.refresh() never double-counts it.
  const myPhotoCount = useMemo(() => {
    const serverPaths = new Set(photos.map((p) => p.storagePath));
    const pendingNotYetInServer = pendingUploadedPaths.filter(
      (path) => !serverPaths.has(path)
    ).length;
    const deletedOwnStillInServer = photos.filter(
      (p) => p.userId === userId && deletedIds.has(p.id)
    ).length;
    return Math.max(
      0,
      initialMyPhotoCount + pendingNotYetInServer - deletedOwnStillInServer
    );
  }, [initialMyPhotoCount, pendingUploadedPaths, photos, deletedIds, userId]);

  const youthLimitReached = !isAdminMode && (myPhotoCount >= 2 || limitHitFromServer);

  const items = useMemo(() => {
    const seen = new Set<string>();
    const merged: BatchPhotoItem[] = [];
    for (const p of [...photos, ...extraPhotos]) {
      if (deletedIds.has(p.id) || seen.has(p.id)) continue;
      seen.add(p.id);
      merged.push(p);
    }
    return merged;
  }, [photos, extraPhotos, deletedIds]);

  const hasMore = hasMoreOverride ?? initialHasMore;

  async function handleLoadMore() {
    if (!batchId || loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const res = await loadMoreBatchPhotosAction({
        batchId,
        offset: items.length,
        isAdminMode,
      });
      if (!res.ok) {
        setError(res.error ?? t.photos.errorProcessImage);
        return;
      }
      setExtraPhotos((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const next = res.photos.filter((p) => !seen.has(p.id));
        return [...prev, ...next];
      });
      setHasMoreOverride(res.hasMore);
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !batchId || !userId) return;
    if (youthLimitReached) {
      setError(t.photos.momentFull);
      return;
    }

    setError(null);
    setStatusMsg(null);
    setUploading(true);

    let uploadedStoragePath: string | null = null;
    const supabase = createClient();

    try {
      const compressed = await compressImageForUpload(file, "batch");
      const fileName = `${crypto.randomUUID()}.webp`;
      const storagePath = `${batchId}/${userId}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("batch-photos")
        .upload(storagePath, compressed, {
          contentType: "image/webp",
          upsert: false,
        });

      if (uploadError) {
        if (!isAdminMode && myPhotoCount >= 2) {
          setError(t.photos.momentFull);
        } else {
          setError(uploadError.message || t.photos.errorUploadStorage);
        }
        setUploading(false);
        return;
      }

      uploadedStoragePath = storagePath;

      const saved = await saveBatchPhotoRecordAction({
        batchId,
        storagePath,
        caption,
        fileSize: compressed.size,
      });

      if (!saved.ok) {
        setError(
          saved.error === "PHOTO_LIMIT_REACHED"
            ? t.photos.momentFull
            : saved.error ?? t.photos.errorSavePhoto
        );
        if (saved.error === "PHOTO_LIMIT_REACHED") {
          setLimitHitFromServer(true);
        }
        return;
      }

      uploadedStoragePath = null;
      if (!isAdminMode) {
        setPendingUploadedPaths((prev) =>
          prev.includes(storagePath) ? prev : [...prev, storagePath]
        );
      }
      setCaption("");
      setStatusMsg(t.photos.uploadedMsg);
      router.refresh();
    } catch (err) {
      if (uploadedStoragePath) {
        await supabase.storage.from("batch-photos").remove([uploadedStoragePath]);
      }
      setError(
        err instanceof Error ? err.message : t.photos.errorProcessImage
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
      setUploading(false);
    }
  }

  function handleDelete(photoId: string) {
    setError(null);
    setStatusMsg(null);
    startTransition(async () => {
      const res = await deleteBatchPhotoAction(photoId);
      if (!res.ok) {
        setError(res.error ?? t.photos.errorDeletePhoto);
        return;
      }
      const deletedPhoto = items.find((p) => p.id === photoId);
      setDeletedIds((prev) => {
        const next = new Set(prev);
        next.add(photoId);
        return next;
      });
      if (!isAdminMode && deletedPhoto?.userId === userId) {
        setPendingUploadedPaths((prev) =>
          prev.filter((path) => path !== deletedPhoto.storagePath)
        );
        setLimitHitFromServer(false);
      }
      setStatusMsg(t.photos.deletedMsg);
      router.refresh();
    });
  }

  if (!canUploadAndView) {
    return (
      <div className={isAdminMode ? "" : "px-4 md:px-6 lg:px-8 py-6 max-w-xl mx-auto"}>
        <div className="relative overflow-hidden rounded-3xl bg-card border border-line p-6 text-center shadow-[0_6px_22px_rgba(107,74,50,0.06)]">
          <LeafSprig className="pointer-events-none mx-auto mb-2 w-20 h-9 text-leaf-light" />
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-pending-soft text-pending">
            <LockIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-3 font-serif text-xl font-bold text-mud">
            {t.photos.emptyTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {workshop1Date
              ? fmt(t.photos.lockedWithDate, {
                  batch: batchName,
                  date: formatLongDate(workshop1Date),
                })
              : t.photos.lockedNoDate}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        isAdminMode ? "space-y-4" : "px-4 md:px-6 lg:px-8 py-4 lg:py-6 space-y-5"
      }
    >
      <div className="rounded-3xl bg-card border border-line p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:gap-4 space-y-3 lg:space-y-0">
          <div className="flex items-center justify-between gap-2 lg:shrink-0">
            <div>
              <h2 className="font-serif text-base font-bold text-mud">
                {isAdminMode ? "Batch Photo Memories" : t.photos.momentHeading}
              </h2>
              <p className="text-[11px] text-ink-muted">
                {isAdminMode
                  ? fmt(t.photos.metaLine, { batch: batchName })
                  : youthLimitReached
                  ? t.photos.momentFull
                  : myPhotoCount === 1
                  ? t.photos.momentOneMore
                  : t.photos.momentText}
              </p>
            </div>
            {isAdminMode && (
              <span className="rounded-full bg-leaf-pale px-2.5 py-0.5 text-[10.5px] font-bold text-leaf-dark shrink-0">
                {items.length}
                {hasMore ? "+" : ""}{" "}
                {items.length === 1 ? t.photos.photoSingular : t.photos.photoPlural}
              </span>
            )}
          </div>

          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={t.photos.captionPlaceholder}
            maxLength={140}
            disabled={youthLimitReached}
            className="w-full lg:flex-1 lg:min-w-0 rounded-2xl bg-cream border border-line px-3.5 py-2.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf disabled:opacity-55"
          />

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            disabled={uploading || isPending || youthLimitReached}
            className="hidden"
            id={`photo-upload-${isAdminMode ? "admin" : "youth"}`}
          />

          <label
            htmlFor={`photo-upload-${isAdminMode ? "admin" : "youth"}`}
            aria-disabled={uploading || isPending || youthLimitReached}
            className={`tap-scale w-full lg:w-auto lg:shrink-0 lg:px-5 flex items-center justify-center gap-2 rounded-2xl bg-leaf hover:bg-leaf-dark text-cream py-3 lg:py-2.5 text-sm font-bold ${
              uploading || isPending || youthLimitReached
                ? "opacity-50 pointer-events-none cursor-not-allowed"
                : "cursor-pointer"
            }`}
          >
            <PlusIcon className="h-4.5 w-4.5" />
            {uploading ? t.photos.uploading : t.photos.uploadBtn}
          </label>
        </div>

        {error && (
          <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-semibold text-pending">
            {error}
          </p>
        )}
        {statusMsg && (
          <p className="rounded-xl bg-leaf-pale border border-leaf-light px-3 py-2 text-xs font-semibold text-leaf-dark">
            {statusMsg}
          </p>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-3xl bg-card border border-dashed border-line p-6 text-center text-mud-soft">
          <PhotosIcon className="mx-auto h-8 w-8 opacity-55" />
          <p className="mt-2 text-sm font-medium text-mud">
            {t.photos.noPhotosTitle}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {fmt(t.photos.noPhotosSub, { batch: batchName })}
          </p>
        </div>
      ) : (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 lg:gap-4">
          {items.map((photo, idx) => (
            <article
              key={photo.id}
              className="rounded-3xl bg-card border border-line overflow-hidden shadow-[0_4px_16px_rgba(107,74,50,0.06)] flex flex-col"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="block w-full bg-cream cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-leaf"
                aria-label={photo.caption || photo.uploaderName}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.signedUrl}
                  alt={photo.caption || photo.uploaderName}
                  className="w-full h-64 md:h-56 object-cover bg-cream"
                  loading="lazy"
                  decoding="async"
                />
              </button>
              <div className="p-3.5 flex-1 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {photo.caption && (
                    <p className="text-sm font-medium text-ink leading-snug">
                      {photo.caption}
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-ink-muted">
                    {fmt(t.photos.uploadedBy, {
                      name: photo.uploaderName,
                      date: formatLongDate(photo.createdAt),
                    })}
                  </p>
                </div>

                {photo.canDelete && (
                  <button
                    type="button"
                    disabled={isPending || uploading}
                    onClick={() => handleDelete(photo.id)}
                    aria-label={t.photos.deletePhoto}
                    title={t.photos.deletePhoto}
                    className="tap-scale inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cream border border-line text-mud hover:bg-pending-soft hover:text-pending cursor-pointer"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
        {hasMore && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              disabled={loadingMore}
              onClick={handleLoadMore}
              className="tap-scale rounded-2xl bg-card border border-line px-5 py-2.5 text-xs font-bold text-mud hover:border-leaf-light hover:bg-leaf-pale/40 disabled:opacity-60 cursor-pointer"
            >
              {loadingMore ? t.photos.loadingMore : t.photos.loadMore}
            </button>
          </div>
        )}
        </>
      )}

      {lightboxIndex !== null && (
        <PhotoLightbox
          photos={items}
          index={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
          labels={{
            close: t.photos.viewerClose,
            zoomIn: t.photos.viewerZoomIn,
            zoomOut: t.photos.viewerZoomOut,
            reset: t.photos.viewerReset,
            prev: t.photos.viewerPrev,
            next: t.photos.viewerNext,
            uploadedBy: t.photos.uploadedBy,
          }}
        />
      )}
    </div>
  );
}
