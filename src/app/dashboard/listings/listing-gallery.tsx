"use client";

import { useCallback, useEffect, useState } from "react";
import { useEscapeKey } from "../use-escape-key";

export function ListingGallery({
  images,
}: {
  images: { path: string; url: string }[];
}) {
  const [active, setActive] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const showPrev = useCallback(() => {
    setActive((i) => (i - 1 + images.length) % images.length);
  }, [images.length]);

  const showNext = useCallback(() => {
    setActive((i) => (i + 1) % images.length);
  }, [images.length]);

  useEscapeKey(() => setLightboxOpen(false), lightboxOpen);

  useEffect(() => {
    if (!lightboxOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") showPrev();
      if (e.key === "ArrowRight") showNext();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, showPrev, showNext]);

  if (images.length === 0) {
    return (
      <div className="flex h-72 items-center justify-center rounded-2xl border border-navy-900/[0.06] bg-navy-100 text-sm text-gray-400">
        Nuotraukų dar nėra
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setLightboxOpen(true)}
        className="block w-full cursor-zoom-in overflow-hidden rounded-2xl border border-navy-900/[0.06] bg-navy-100"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- signed URL, not an optimizable Next asset */}
        <img
          src={images[active].url}
          alt=""
          fetchPriority="high"
          className="h-64 w-full object-cover sm:h-96"
        />
      </button>

      {/* One swipeable strip on a phone, so two dozen photos don't push the
          object's details six rows down; wrapped from sm up. */}
      {images.length > 1 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          {images.map((image, index) => (
            <button
              key={image.path}
              type="button"
              onClick={() => setActive(index)}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${
                index === active ? "border-navy-900" : "border-transparent"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- signed URL, not an optimizable Next asset */}
              <img
                src={image.url}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute right-4 top-4 rounded-full bg-white/10 px-3 py-1 text-2xl text-white hover:bg-white/20"
            aria-label="Uždaryti"
          >
            ✕
          </button>

          {images.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                showPrev();
              }}
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/10 px-4 py-3 text-2xl text-white hover:bg-white/20 sm:left-4"
              aria-label="Ankstesnė nuotrauka"
            >
              ‹
            </button>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element -- signed URL, not an optimizable Next asset */}
          <img
            src={images[active].url}
            alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[90vw] object-contain"
          />

          {images.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                showNext();
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/10 px-4 py-3 text-2xl text-white hover:bg-white/20 sm:right-4"
              aria-label="Kita nuotrauka"
            >
              ›
            </button>
          )}

          {images.length > 1 && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-3 py-1 text-sm text-white">
              {active + 1} / {images.length}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
