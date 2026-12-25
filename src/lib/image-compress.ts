export const MAX_RAW_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB input guard
export const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB Storage limit

/**
 * Compresses and resizes a browser File to high-quality JPEG
 * (max 1920px on longest side, <= 5 MB).
 */
export async function compressImageForUpload(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (JPG, PNG, or WebP).");
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error("Image is too large (over 20 MB). Please pick a smaller photo.");
  }

  const bitmap = await createImageBitmap(file);
  try {
    const maxDim = 1920;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not prepare image compressor.");
    }
    ctx.drawImage(bitmap, 0, 0, width, height);

    const toJpegBlob = (quality: number) =>
      new Promise<Blob | null>((resolve) =>
        canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality)
      );

    let blob = await toJpegBlob(0.9);
    if (blob && blob.size > 3.5 * 1024 * 1024) {
      blob = await toJpegBlob(0.78);
    }
    if (!blob) {
      throw new Error("Could not compress image.");
    }
    if (blob.size > MAX_UPLOAD_IMAGE_BYTES) {
      throw new Error("Compressed image is still over 5 MB. Please choose a smaller photo.");
    }
    return blob;
  } finally {
    bitmap.close();
  }
}
