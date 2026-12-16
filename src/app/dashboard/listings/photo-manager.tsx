"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  deleteListingImage,
  reorderListingImages,
  refreshListingCover,
} from "./actions";
import { ToastForm } from "../toast-form";
import { ConfirmSubmitButton } from "./confirm-submit-button";
import { PhotoDropzone } from "./photo-dropzone";
import { uploadPhotosToStorage } from "./upload-photos-client";
import { showToast } from "../toast";

type ImageItem = { path: string; url: string | null };

export function PhotoManager({
  orgId,
  listingId,
  images,
}: {
  orgId: string;
  listingId: string;
  images: ImageItem[];
}) {
  const router = useRouter();
  const [order, setOrder] = useState(images);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [, startTransition] = useTransition();

  // Resync when fresh data arrives from the server (e.g. after an upload or
  // delete triggers revalidation). Adjusting state during render (rather
  // than in an effect) avoids an extra render pass.
  const imagesKey = images.map((i) => i.path).join(",");
  const [syncedKey, setSyncedKey] = useState(imagesKey);
  if (imagesKey !== syncedKey) {
    setSyncedKey(imagesKey);
    setOrder(images);
  }

  function persistOrder(next: ImageItem[]) {
    setOrder(next);
    startTransition(() => {
      reorderListingImages(
        listingId,
        next.map((i) => i.path),
      ).catch(() => {
        // Revert the optimistic order if saving the new order failed.
        setOrder(images);
      });
    });
  }

  function handleDrop(index: number) {
    if (dragIndex === null || dragIndex === index) return;

    const next = [...order];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(index, 0, moved);
    persistOrder(next);
    setDragIndex(null);
  }

  function moveImage(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= order.length) return;

    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    persistOrder(next);
  }

  async function handleUpload(formData: FormData) {
    const files = formData.getAll("images") as File[];
    if (files.length === 0) return;

    setUploading(true);
    try {
      await uploadPhotosToStorage(orgId, listingId, files);
      await refreshListingCover(listingId);
      router.refresh();
      showToast(files.length > 1 ? "Nuotraukos įkeltos" : "Nuotrauka įkelta");
    } catch (err) {
      // A wrong file type (an iPhone HEIC photo, a PDF) or a dropped
      // connection: say so, keep the page — some photos may be in already.
      router.refresh();
      showToast(err instanceof Error ? err.message : "Nepavyko įkelti nuotraukų.", "error");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="card p-6">
      <p className="mb-1 text-sm font-semibold text-navy-950">Nuotraukos</p>

      {order.length > 0 && (
        <>
          <p className="mb-3 text-xs text-navy-950/40">
            Tempk arba naudok rodykles, kad pakeistum tvarką. Pirma nuotrauka
            bus rodoma kaip pagrindinė.
          </p>

          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {order.map((image, index) => (
              <div
                key={image.path}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(index)}
                className="group relative cursor-grab overflow-hidden rounded-xl border border-navy-900/10 active:cursor-grabbing"
              >
                {image.url && (
                  // eslint-disable-next-line @next/next/no-img-element -- signed URL, not an optimizable Next asset
                  <img
                    src={image.url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="aspect-square w-full object-cover"
                  />
                )}

                {index === 0 && (
                  <span className="badge absolute bottom-1 left-1 bg-navy-900 text-white">
                    Pagrindinė
                  </span>
                )}

                <ToastForm
                  action={deleteListingImage} successMessage="Nuotrauka pašalinta"
                  className="absolute right-1 top-1"
                >
                  <input type="hidden" name="path" value={image.path} />
                  <input type="hidden" name="listing_id" value={listingId} />

                  <ConfirmSubmitButton
                    aria-label="Pašalinti nuotrauką"
                    confirmText="Pašalinti šią nuotrauką?"
                    className="rounded-full bg-navy-950/70 px-2 py-1 text-xs text-white hover:bg-navy-950/90"
                  >
                    ✕
                  </ConfirmSubmitButton>
                </ToastForm>

                <div className="absolute bottom-1 right-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => moveImage(index, -1)}
                    disabled={index === 0}
                    className="rounded-full bg-navy-950/70 px-1.5 py-0.5 text-xs text-white hover:bg-navy-950/90 disabled:opacity-30"
                    aria-label="Perkelti kairėn"
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    onClick={() => moveImage(index, 1)}
                    disabled={index === order.length - 1}
                    className="rounded-full bg-navy-950/70 px-1.5 py-0.5 text-xs text-white hover:bg-navy-950/90 disabled:opacity-30"
                    aria-label="Perkelti dešinėn"
                  >
                    →
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {order.length === 0 && (
        <p className="mb-4 text-sm text-navy-950/40">Nuotraukų dar nėra.</p>
      )}

      <form action={handleUpload} className="space-y-3">
        <PhotoDropzone />

        <button type="submit" disabled={uploading} className="btn-primary">
          {uploading ? "Įkeliama..." : "Įkelti nuotraukas"}
        </button>
      </form>
    </div>
  );
}
