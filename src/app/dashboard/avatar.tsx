"use client";

import { useEffect, useRef, useState } from "react";
import { getProfileCard, type ProfileCard } from "./get-profile-card";
import { LISTING_PROPERTY_TYPES } from "./listings/listing-constants";
import { memberLabel } from "./member-label";
import { EmailLink, PhoneLink } from "./contact-links";

const COLORS = [
  "bg-rose-100 text-rose-700",
  "bg-amber-100 text-amber-700",
  "bg-emerald-100 text-emerald-700",
  "bg-sky-100 text-sky-700",
  "bg-violet-100 text-violet-700",
  "bg-fuchsia-100 text-fuchsia-700",
];

const specializationLabels: Record<string, string> = Object.fromEntries(
  LISTING_PROPERTY_TYPES.map((t) => [t.value, t.label]),
);

const roleLabels: Record<string, string> = {
  owner: "Savininkas",
  admin: "Administratorius",
  agent: "Brokeris",
};

function colorFor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return COLORS[Math.abs(hash) % COLORS.length];
}

export function Avatar({
  id,
  email,
  fullName,
  avatarUrl,
  size = 20,
}: {
  id: string;
  email: string;
  fullName?: string | null;
  avatarUrl?: string | null;
  size?: number;
}) {
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small avatar thumbnail from a remote Supabase URL, not worth next/image's remote-pattern config
      <img
        src={avatarUrl}
        alt={fullName ?? email}
        loading="lazy"
        decoding="async"
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }

  const initial = (fullName?.trim()?.[0] ?? email[0] ?? "?").toUpperCase();

  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${colorFor(id)}`}
      style={{ width: size, height: size, fontSize: size * 0.5 }}
    >
      {initial}
    </span>
  );
}

// Fetched once per user id and reused across every chip on the page — a
// hover card is opt-in (most chips never get hovered), so this avoids
// eagerly loading everyone's bio/phone/testimonials just to show a name.
const profileCardCache = new Map<string, Promise<ProfileCard | null>>();

function loadProfileCard(userId: string) {
  let cached = profileCardCache.get(userId);
  if (!cached) {
    cached = getProfileCard(userId);
    profileCardCache.set(userId, cached);
  }
  return cached;
}

const HOVER_DELAY_MS = 350;
const CARD_WIDTH = 280;

function ProfileHoverCard({
  userId,
  fallbackEmail,
  fallbackFullName,
  fallbackAvatarUrl,
  anchorRect,
}: {
  userId: string;
  fallbackEmail: string;
  fallbackFullName?: string | null;
  fallbackAvatarUrl?: string | null;
  anchorRect: DOMRect;
}) {
  const [card, setCard] = useState<ProfileCard | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    loadProfileCard(userId).then((result) => {
      if (!cancelled) setCard(result);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const left = Math.min(Math.max(anchorRect.left, 8), window.innerWidth - CARD_WIDTH - 12);
  // Flip above the chip when there isn't room below — a rough height
  // estimate is enough since this only decides which side to open on.
  const estimatedHeight = 260;
  const top =
    anchorRect.bottom + 6 + estimatedHeight > window.innerHeight
      ? Math.max(anchorRect.top - estimatedHeight - 6, 8)
      : anchorRect.bottom + 6;

  const email = card?.email ?? fallbackEmail;
  const fullName = card?.full_name ?? fallbackFullName ?? null;
  const avatarUrl = card?.avatar_url ?? fallbackAvatarUrl ?? null;

  return (
    <div
      className="card fixed z-50 space-y-2.5 p-4 text-sm shadow-xl"
      style={{ left, top, width: CARD_WIDTH }}
      // Ignore pointer events so the card never itself becomes the hover
      // target and re-triggers/steals hover from the chip beneath it.
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="flex items-center gap-2.5">
        <Avatar id={userId} email={email} fullName={fullName} avatarUrl={avatarUrl} size={36} />
        <div className="min-w-0">
          <p className="truncate font-semibold text-navy-950">{memberLabel(fullName, email)}</p>
          <p className="truncate text-xs text-navy-950/50">
            {card?.role ? (roleLabels[card.role] ?? card.role) : email}
          </p>
        </div>
      </div>

      {card === null && (
        <p className="text-xs text-navy-950/40">Daugiau informacijos nėra.</p>
      )}

      {card && (
        <>
          {card.bio && <p className="text-xs text-navy-950/70">{card.bio}</p>}

          {(card.phone || card.email) && (
            <div className="space-y-0.5 text-xs text-navy-950/60">
              {card.email && <p><EmailLink email={card.email} /></p>}
              {card.phone && <p><PhoneLink phone={card.phone} /></p>}
            </div>
          )}

          {card.specializations && card.specializations.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {card.specializations.map((s) => (
                <span key={s} className="badge bg-navy-100 text-navy-700">
                  {specializationLabels[s] ?? s}
                </span>
              ))}
            </div>
          )}

          {card.languages && card.languages.length > 0 && (
            <p className="text-xs text-navy-950/60">
              <span className="text-navy-950/40">Kalbos: </span>
              {card.languages.join(", ")}
            </p>
          )}

          {card.testimonials && card.testimonials.length > 0 && (
            <div className="space-y-1.5 border-t border-navy-900/[0.06] pt-2">
              {card.testimonials.slice(0, 2).map((t, i) => (
                <p key={i} className="text-xs text-navy-950/60 italic">
                  “{t.text}”{t.author && <span className="not-italic"> — {t.author}</span>}
                </p>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Avatar + full name together, for member lists/badges where an email
// address would otherwise be the only identifying text shown. Hovering
// shows a small card with whatever extra profile info that person has
// filled in (bio, phone, specializations, languages, testimonials).
export function MemberChip({
  id,
  email,
  fullName,
  avatarUrl,
  size = 20,
  className = "",
}: {
  id: string;
  email: string;
  fullName?: string | null;
  avatarUrl?: string | null;
  size?: number;
  className?: string;
}) {
  const [hovering, setHovering] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleEnter(e: React.MouseEvent<HTMLSpanElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    hoverTimer.current = setTimeout(() => {
      setAnchorRect(rect);
      setHovering(true);
    }, HOVER_DELAY_MS);
  }

  function handleLeave() {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    setHovering(false);
  }

  return (
    <span
      className={`relative inline-flex items-center gap-1.5 ${className}`}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <Avatar id={id} email={email} fullName={fullName} avatarUrl={avatarUrl} size={size} />
      {memberLabel(fullName, email)}

      {hovering && anchorRect && (
        <ProfileHoverCard
          userId={id}
          fallbackEmail={email}
          fallbackFullName={fullName}
          fallbackAvatarUrl={avatarUrl}
          anchorRect={anchorRect}
        />
      )}
    </span>
  );
}
