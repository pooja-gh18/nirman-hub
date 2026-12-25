"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import {
  deleteBatchPhotoAction,
  saveBatchPhotoRecordAction,
} from "@/app/actions/photos";
import {
  LeafSprig,
  LockIcon,
  PhotosIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/Icons";
import { formatLongDate } from "@/lib/dates";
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
  isAdminMode?: boolean;
}

export function BatchPhotosPanel({
  batchId,
  batchName,
  userId,
  workshop1Date,
  canUploadAndView,
  photos,
  isAdminMode = false,
}: BatchPhotosPanelProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isPending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !batchId || !userId) return;

    setError(null);
    setStatusMsg(null);
    setUploading(true);

    try {
      const compressed = await compressImageForUpload(file);
      const fileName = `${crypto.randomUUID()}.jpg`;
      const storagePath = `${batchId}/${userId}/${fileName}`;

      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("batch-photos")
        .upload(storagePath, compressed, {
          contentType: "image/jpeg",
          upsert: false,
        });

      if (uploadError) {
        setError(uploadError.message || "Could not upload photo to storage.");
        setUploading(false);
        return;
      }

      const saved = await saveBatchPhotoRecordAction({
        batchId,
        storagePath,
        caption,
        fileSize: compressed.size,
      });

      if (!saved.ok) {
        setError(saved.error ?? "Could not save photo.");
        setUploading(false);
        return;
      }

      setCaption("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setStatusMsg("Photo uploaded!");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not process this image."
      );
    } finally {
      setUploading(false);
    }
  }

  function handleDelete(photoId: string) {
    setError(null);
    setStatusMsg(null);
    startTransition(async () => {
      const res = await deleteBatchPhotoAction(photoId);
      if (!res.ok) {
        setError(res.error ?? "Could not delete photo.");
        return;
      }
      setStatusMsg("Photo deleted.");
      router.refresh();
    });
  }

  // Before workshop1_date -> empty with friendly message
  if (!canUploadAndView) {
    return (
      <div className={isAdminMode ? "" : "px-4 py-6"}>
        <div className="relative overflow-hidden rounded-3xl bg-card border border-line p-6 text-center shadow-[0_6px_22px_rgba(107,74,50,0.06)]">
          <LeafSprig className="pointer-events-none mx-auto mb-2 w-20 h-9 text-leaf-light" />
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-pending-soft text-pending">
            <LockIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-3 font-serif text-xl font-bold text-mud">
            Your Sweet Memories
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {workshop1Date ? (
              <>
                Photo memories for <strong>{batchName}</strong> will open on{" "}
                <strong>{formatLongDate(workshop1Date)}</strong> at Workshop 1.0!
              </>
            ) : (
              "Photo memories will open once your batch's Workshop 1.0 date arrives."
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={isAdminMode ? "space-y-4" : "px-4 py-4 space-y-4"}>
      {/* Upload Card */}
      <div className="rounded-3xl bg-card border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-base font-bold text-mud">
              {isAdminMode ? "Batch Photo Memories" : "Your Sweet Memories"}
            </h2>
            <p className="text-[11px] text-ink-muted">
              {batchName} • Auto-compressed (max 5 MB)
            </p>
          </div>
          <span className="rounded-full bg-leaf-pale px-2.5 py-0.5 text-[10.5px] font-bold text-leaf-dark">
            {photos.length} {photos.length === 1 ? "photo" : "photos"}
          </span>
        </div>

        <input
          type="text"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Add an optional caption..."
          maxLength={140}
          className="w-full rounded-2xl bg-cream border border-line px-3.5 py-2.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
        />

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          disabled={uploading || isPending}
          className="hidden"
          id={`photo-upload-${isAdminMode ? "admin" : "youth"}`}
        />

        <label
          htmlFor={`photo-upload-${isAdminMode ? "admin" : "youth"}`}
          className={`tap-scale w-full flex items-center justify-center gap-2 rounded-2xl bg-leaf hover:bg-leaf-dark text-cream py-3 text-sm font-bold cursor-pointer ${
            uploading || isPending ? "opacity-60 pointer-events-none" : ""
          }`}
        >
          <PlusIcon className="h-4.5 w-4.5" />
          {uploading ? "Compressing & uploading..." : "Upload Photo"}
        </label>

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

      {/* Photos Feed */}
      {photos.length === 0 ? (
        <div className="rounded-3xl bg-card border border-dashed border-line p-6 text-center text-mud-soft">
          <PhotosIcon className="mx-auto h-8 w-8 opacity-55" />
          <p className="mt-2 text-sm font-medium text-mud">No photos yet</p>
          <p className="mt-1 text-xs text-ink-muted">
            Upload the first memory for {batchName}.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {photos.map((photo) => (
            <article
              key={photo.id}
              className="rounded-3xl bg-card border border-line overflow-hidden shadow-[0_4px_16px_rgba(107,74,50,0.06)]"
            >
              {/* Signed private Storage URLs work reliably with native <img> */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.signedUrl}
                alt={photo.caption || `Memory from ${photo.uploaderName}`}
                className="w-full max-h-80 object-cover bg-cream"
                loading="lazy"
              />
              <div className="p-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {photo.caption && (
                    <p className="text-sm font-medium text-ink leading-snug">
                      {photo.caption}
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-ink-muted">
                    By <strong className="text-mud">{photo.uploaderName}</strong> •{" "}
                    {formatLongDate(photo.createdAt)}
                  </p>
                </div>

                {photo.canDelete && (
                  <button
                    type="button"
                    disabled={isPending || uploading}
                    onClick={() => handleDelete(photo.id)}
                    aria-label="Delete photo"
                    title="Delete photo"
                    className="tap-scale inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cream border border-line text-mud hover:bg-pending-soft hover:text-pending cursor-pointer"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
