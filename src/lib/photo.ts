// Path: src/lib/photo.ts   Change type: NEW
// Prepares a photo of a paper receipt for storage: phone photos are shrunk
// before upload so they load quickly and stay well under the 5 MB limit.

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"];
const SHRINKABLE = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIDE = 1600;

export interface PreparedPhoto {
  blob: Blob;
  mimeType: string;
  extension: string;
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "application/pdf": "pdf",
};

/** Why a file can't be stored, or null if it can. */
export function photoProblem(file: { type: string; size: number }): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return "Use a photo (JPEG, PNG, WebP, HEIC) or a PDF.";
  if (file.size === 0) return "That file is empty.";
  return null;
}

/** Shrinks large JPEG, PNG and WebP images to 1600 px on the long side; passes other files through. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const original: PreparedPhoto = { blob: file, mimeType: file.type, extension: EXTENSIONS[file.type] ?? "bin" };
  if (!SHRINKABLE.includes(file.type)) return original;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 600_000) return original;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    return blob && blob.size < file.size ? { blob, mimeType: "image/jpeg", extension: "jpg" } : original;
  } catch {
    return original; // a browser that can't decode it still stores the original
  }
}
