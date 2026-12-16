"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { updateAvatarUrl } from "./actions";
import { showToast } from "../toast";
import { Avatar } from "../avatar";
import { compressImage } from "../listings/compress-image";
import { assertValidUpload, imageExtension, storageErrorMessage } from "@/lib/upload-validation";

export function AvatarUpload({
  userId,
  email,
  fullName,
  avatarUrl,
}: {
  userId: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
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
      assertValidUpload(file, "avatar");

      // Loaded on first upload rather than with every page that can upload.
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const extension = imageExtension(file);
      const path = `${userId}/avatar-${Date.now()}.${extension}`;

      const { error } = await supabase.storage
        .from("avatars")
        .upload(path, file, { contentType: file.type, upsert: true });

      if (error) throw new Error(storageErrorMessage(error.message));

      const { data: publicUrl } = supabase.storage.from("avatars").getPublicUrl(path);

      const result = await updateAvatarUrl(publicUrl.publicUrl);
      if (result?.error) throw new Error(result.error);
      router.refresh();
      showToast("Nuotrauka atnaujinta");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Nepavyko įkelti nuotraukos", "error");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex items-center gap-3">
      <Avatar id={userId} email={email} fullName={fullName} avatarUrl={avatarUrl} size={48} />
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
        {uploading ? "Keliama..." : "Keisti nuotrauką"}
      </button>
    </div>
  );
}
