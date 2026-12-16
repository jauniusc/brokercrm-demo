// Client-side checks so a rejected file gets a friendly Lithuanian message
// instead of a raw Storage error. These are NOT the security boundary —
// the browser's declared file.type is trivial to spoof — the actual
// enforcement is the allowed_mime_types/file_size_limit set on each bucket
// in supabase/migrations/20261010050000_storage_upload_limits.sql. Keep
// the two in sync.

export type UploadKind = "listing-image" | "listing-document" | "task-attachment" | "avatar" | "contact-photo";

const RULES: Record<UploadKind, { types: string[]; maxBytes: number; label: string }> = {
  "listing-image": {
    types: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    maxBytes: 20 * 1024 * 1024,
    label: "Leidžiami tik JPG, PNG, WEBP arba GIF paveikslėliai, ne didesni nei 20 MB.",
  },
  "listing-document": {
    types: [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/jpeg",
      "image/png",
    ],
    maxBytes: 20 * 1024 * 1024,
    label: "Leidžiami tik PDF, Word (.doc/.docx) arba JPG/PNG failai, ne didesni nei 20 MB.",
  },
  "task-attachment": {
    types: [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "text/plain",
      "image/jpeg",
      "image/png",
      "image/webp",
    ],
    maxBytes: 25 * 1024 * 1024,
    label: "Netinkamas failo tipas arba failas didesnis nei 25 MB.",
  },
  avatar: {
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 5 * 1024 * 1024,
    label: "Leidžiami tik JPG, PNG arba WEBP paveikslėliai, ne didesni nei 5 MB.",
  },
  "contact-photo": {
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 5 * 1024 * 1024,
    label: "Leidžiami tik JPG, PNG arba WEBP paveikslėliai, ne didesni nei 5 MB.",
  },
};

export function assertValidUpload(file: File, kind: UploadKind) {
  const rule = RULES[kind];

  if (!rule.types.includes(file.type)) {
    throw new Error(rule.label);
  }
  if (file.size > rule.maxBytes) {
    throw new Error(rule.label);
  }
}

const EXTENSION_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * The extension an image is stored under, taken from its (already
 * validated) type rather than from whatever the file happened to be named.
 */
export function imageExtension(file: File) {
  return EXTENSION_BY_TYPE[file.type] ?? "jpg";
}

/**
 * A file name that is safe inside a Storage path: Lithuanian letters become
 * their plain Latin base (š → s, ą → a), anything else unusual an
 * underscore, and very long names are shortened (keeping the extension).
 */
export function safeStorageFileName(name: string) {
  const cleaned = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^\.+/, "_");
  if (cleaned.length <= 120) return cleaned || "failas";
  const dot = cleaned.lastIndexOf(".");
  const extension = dot > 0 && cleaned.length - dot <= 10 ? cleaned.slice(dot) : "";
  return cleaned.slice(0, 120 - extension.length) + extension;
}

/** A Storage upload error in words the broker can act on. */
export function storageErrorMessage(message: string) {
  if (/exceeded the maximum allowed size|payload too large|too large/i.test(message)) {
    return "Failas per didelis.";
  }
  if (/mime type|not supported|invalid_mime/i.test(message)) {
    return "Šio tipo failų įkelti negalima.";
  }
  if (/already exists|duplicate/i.test(message)) {
    return "Toks failas jau yra — pervadink ir bandyk dar kartą.";
  }
  if (/row-level security|unauthorized|not authorized|permission/i.test(message)) {
    return "Neturi teisės įkelti failų čia.";
  }
  if (/fetch|network/i.test(message)) {
    return "Nepavyko įkelti — patikrink interneto ryšį.";
  }
  return "Nepavyko įkelti failo. Bandyk dar kartą.";
}
