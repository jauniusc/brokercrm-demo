// Downscales and re-encodes an image client-side before it ever reaches the
// server, so large phone-camera photos (often 4000px+, several MB each)
// don't blow up upload size or Supabase Storage usage. Keeps a good visual
// quality — this is about trimming pointless resolution/bloat, not making
// photos look worse.
const MAX_DIMENSION = 2000;
const JPEG_QUALITY = 0.82;

// What the listing-images bucket accepts. Anything else the browser can
// decode — an iPhone HEIC photo on Safari, a BMP or TIFF — is always
// re-encoded to JPEG, even when that doesn't make it smaller, or the
// upload would be refused.
const STORABLE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function compressImage(file: File): Promise<File> {
  // HEIC files often arrive with an empty type; judge those by the name.
  const looksLikeImage = file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name);
  if (!looksLikeImage || file.type === "image/svg+xml") {
    return file;
  }
  const mustConvert = !STORABLE_TYPES.has(file.type);

  try {
    const bitmap = await createImageBitmap(file);

    const scale = Math.min(
      1,
      MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
    );
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
    );

    if (!blob) return file;
    // If compression didn't actually shrink it, keep the original — unless
    // the original is a type Storage won't take.
    if (!mustConvert && blob.size >= file.size) return file;

    const newName = file.name.replace(/\.[^./\\]+$/, "") + ".jpg";
    return new File([blob], newName, { type: "image/jpeg" });
  } catch {
    // Any decoding failure — fall back to the original file untouched.
    return file;
  }
}
