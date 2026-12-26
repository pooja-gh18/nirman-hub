export type UploadImageKind = "batch" | "banner" | "avatar";

export interface UploadImageLimit {
  maxDim: number;
  maxBytes: number;
  label: string;
}

export const MAX_RAW_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB input guard

export const UPLOAD_IMAGE_LIMITS: Record<UploadImageKind, UploadImageLimit> = {
  batch: {
    maxDim: 1600,
    maxBytes: 500 * 1024, // 500 KB
    label: "500 KB",
  },
  banner: {
    maxDim: 1600,
    maxBytes: 400 * 1024, // 400 KB
    label: "400 KB",
  },
  avatar: {
    maxDim: 512,
    maxBytes: 200 * 1024, // 200 KB
    label: "200 KB",
  },
};

function renderCanvasToWebp(
  bitmap: ImageBitmap,
  width: number,
  height: number,
  quality: number
): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not prepare image compressor.");
  }
  ctx.drawImage(bitmap, 0, 0, width, height);

  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob((blob) => resolve(blob), "image/webp", quality)
  );
}

/**
 * Compresses and resizes a browser File to WebP within the target kind's limits:
 * - batch:  max 1600px longest side, <= 500 KB
 * - banner: max 1600px longest side, <= 400 KB
 * - avatar: max 512px longest side,  <= 200 KB
 */
export async function compressImageForUpload(
  file: File,
  kind: UploadImageKind = "batch"
): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (JPG, PNG, or WebP).");
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error("Image is too large (over 25 MB). Please pick a smaller photo.");
  }

  const limit = UPLOAD_IMAGE_LIMITS[kind];
  const bitmap = await createImageBitmap(file);

  try {
    const qualities = [0.85, 0.74, 0.62, 0.5, 0.38];
    const dimensionSteps = [1, 0.85, 0.7];
    let bestBlob: Blob | null = null;

    for (const dimFactor of dimensionSteps) {
      const targetMax = Math.max(128, Math.round(limit.maxDim * dimFactor));
      const scale = Math.min(1, targetMax / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));

      for (const quality of qualities) {
        const blob = await renderCanvasToWebp(bitmap, width, height, quality);
        if (!blob) continue;
        bestBlob = blob;
        if (blob.type === "image/webp" && blob.size <= limit.maxBytes) {
          return blob;
        }
      }
    }

    if (!bestBlob) {
      throw new Error("Could not compress image.");
    }
    if (bestBlob.type !== "image/webp") {
      throw new Error(
        "Your browser does not support WebP compression. Please try Chrome, Safari, or Edge."
      );
    }
    if (bestBlob.size > limit.maxBytes) {
      throw new Error(
        `Compressed image is still over ${limit.label}. Please choose a smaller photo.`
      );
    }
    return bestBlob;
  } finally {
    bitmap.close();
  }
}
