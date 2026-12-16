"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { setContactPhoto } from "./contact-photo-actions";
import { showToast } from "./toast";
import { ContactInitials } from "./tasks/task-fields";
import { compressImage } from "./listings/compress-image";
import { assertValidUpload, imageExtension, storageErrorMessage } from "@/lib/upload-validation";

/**
 * A photo for one client or specialist. Optional everywhere: without it the
 * contact is shown by their initials, so nothing in the interface depends on
 * somebody having uploaded a picture.
 */
export function ContactPhotoField({
  kind,
  contactId,
  orgId,
  name,
  photoUrl,
}: {
  kind: "client" | "partner";
  contactId: string;
  orgId: string;
  name: string;
  photoUrl: string | null;
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  async function handleFile(picked: File | undefined) {
    if (!picked) return;
    setUploading(true);
    try {
      // Phone photos are shrunk (and HEIC turned into JPEG) before upload.
      const file = await compressImage(picked);
      assertValidUpload(file, "contact-photo");

      // Loaded on first upload rather than with every page that can upload.
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const extension = imageExtension(file);
      const path = `${orgId}/${contactId}-${Date.now()}.${extension}`;

      const { error } = await supabase.storage
        .from("contact-photos")
        .upload(path, file, { contentType: file.type, upsert: true });
      if (error) throw new Error(storageErrorMessage(error.message));

      const result = await setContactPhoto(kind, contactId, path);
      if (result?.error) throw new Error(result.error);

      router.refresh();
      showToast("Nuotrauka įkelta");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Nepavyko įkelti nuotraukos", "error");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function removePhoto() {
    setUploading(true);
    try {
      const result = await setContactPhoto(kind, contactId, null);
      if (result?.error) throw new Error(result.error);
      router.refresh();
      showToast("Nuotrauka pašalinta");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Nepavyko pašalinti", "error");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <ContactInitials name={name} photoUrl={photoUrl} size={48} />
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="btn-secondary btn-sm disabled:cursor-not-allowed disabled:opacity-60"
      >
        {uploading ? "Keliama..." : photoUrl ? "Pakeisti nuotrauką" : "Įkelti nuotrauką"}
      </button>
      {photoUrl && (
        <button
          type="button"
          disabled={uploading}
          onClick={removePhoto}
          className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
        >
          Pašalinti
        </button>
      )}
    </div>
  );
}
