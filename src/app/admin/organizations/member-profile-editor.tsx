"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { updateMemberProfile, updateMemberAvatarUrl } from "./actions";
import { uploadMemberAvatar } from "./upload-member-avatar-client";
import { compressImage } from "../../dashboard/listings/compress-image";
import { Avatar } from "../../dashboard/avatar";
import { showToast } from "../../dashboard/toast";
import { useGuardedAction } from "../../dashboard/use-guarded-action";

export function MemberProfileEditor({
  orgId,
  memberId,
  email,
  fullName,
  avatarUrl,
}: {
  orgId: string;
  memberId: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadMemberAvatar(memberId, await compressImage(file));
      const result = await updateMemberAvatarUrl(memberId, url, orgId);
      if (result?.error) throw new Error(result.error);
      router.refresh();
      showToast("Nuotrauka atnaujinta");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Nepavyko įkelti nuotraukos", "error");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const { guardedAction: handleNameSubmit } = useGuardedAction(async (formData: FormData) => {
    const result = await updateMemberProfile(formData);
    if (result?.error) return showToast(result.error, "error");
    router.refresh();
    showToast("Vardas išsaugotas");
  });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Avatar id={memberId} email={email} fullName={fullName} avatarUrl={avatarUrl} size={28} />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => fileInputRef.current?.click()}
        className="btn-secondary btn-sm disabled:cursor-not-allowed disabled:opacity-60"
      >
        {uploading ? "Keliama..." : "Nuotrauka"}
      </button>

      <form action={handleNameSubmit} className="flex items-center gap-1.5">
        <input type="hidden" name="member_id" value={memberId} />
        <input type="hidden" name="org_id" value={orgId} />
        <input
          type="text"
          name="full_name"
          defaultValue={fullName ?? ""}
          placeholder="Vardas Pavardė"
          className="field-input w-auto py-1.5 text-sm"
        />
        <button type="submit" className="btn-secondary btn-sm">
          Išsaugoti
        </button>
      </form>
    </div>
  );
}
