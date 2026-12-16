"use client";

import { useState } from "react";
import Link from "next/link";
import { Avatar } from "./avatar";
import { memberLabel } from "./member-label";
import {
  ACTION_VERBS,
  ACTIVITY_GROUP_TABS,
  changeSummary,
  entityHref,
  entityMeta,
  type ActivityEntry,
} from "./activity/activity-constants";
import type { OrgMember } from "./get-org-members";

// `now` comes from the server so the first client render matches it.
export function timeAgo(at: string, now: string) {
  const diffMs = new Date(now).getTime() - new Date(at).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "ką tik";
  if (minutes < 60) return `prieš ${minutes} min.`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `prieš ${hours} val.`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "vakar";
  if (days < 30) return `prieš ${days} d.`;
  const months = Math.floor(days / 30);
  return months < 12 ? `prieš ${months} mėn.` : `prieš ${Math.floor(months / 12)} m.`;
}

// Who did what across the agency, newest first — the dashboard's window into
// the full activity log.
export function ActivityFeed({
  items,
  members,
  now,
}: {
  items: ActivityEntry[];
  members: OrgMember[];
  now: string;
}) {
  const [tab, setTab] = useState<(typeof ACTIVITY_GROUP_TABS)[number]["key"]>("all");
  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));

  const visible = tab === "all" ? items : items.filter((i) => entityMeta(i.entityType).group === tab);

  return (
    <div className="card flex min-h-0 flex-1 flex-col p-4">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <p className="text-sm font-semibold text-navy-950">Naujausi veiksmai</p>
        <Link
          href="/dashboard/activity"
          className="text-xs font-medium text-navy-950/50 hover:text-navy-950 hover:underline"
        >
          Visas žurnalas →
        </Link>
      </div>

      <div className="-mx-1 mt-2 flex shrink-0 gap-1 overflow-x-auto px-1 pb-1">
        {ACTIVITY_GROUP_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
              tab === t.key ? "bg-navy-900 text-white" : "text-navy-950/55 hover:bg-navy-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* On a phone the card grows with its content, so the list gets a
          ceiling of its own instead of pushing everything else off screen. */}
      <div className="mt-2 max-h-[24rem] min-h-0 flex-1 space-y-1 overflow-y-auto lg:max-h-none">
        {visible.map((item) => {
          const meta = entityMeta(item.entityType);
          const actor = item.actorId ? memberById[item.actorId] : undefined;
          const actorName = actor ? memberLabel(actor.full_name, actor.email) : "Buvęs narys";
          const changes = item.action === "update" ? changeSummary(item.changedFields, 2) : null;
          const href = entityHref(item);

          const body = (
            <div className="flex items-start gap-2">
              {actor ? (
                <Avatar
                  id={actor.id}
                  email={actor.email}
                  fullName={actor.full_name}
                  avatarUrl={actor.avatar_url}
                  size={24}
                />
              ) : (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-100 text-[11px]">
                  ?
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-navy-950/60">
                  <span className="font-medium text-navy-950/80">{actorName}</span>{" "}
                  {ACTION_VERBS[item.action]} {meta.name}
                  {changes ? ` — ${changes}` : ""}
                </span>
                <span className="block truncate text-sm text-navy-950">
                  {meta.icon} {item.label ?? "—"}
                </span>
              </span>
              <span className="shrink-0 text-[11px] whitespace-nowrap text-navy-950/40">
                {timeAgo(item.at, now)}
              </span>
            </div>
          );

          return href ? (
            <Link
              key={item.id}
              href={href}
              className="block rounded-xl px-2 py-2 transition-colors hover:bg-navy-50/70"
            >
              {body}
            </Link>
          ) : (
            <div key={item.id} className="rounded-xl px-2 py-2">
              {body}
            </div>
          );
        })}

        {visible.length === 0 && (
          <p className="px-2 py-6 text-center text-xs text-navy-950/45">Įrašų dar nėra.</p>
        )}
      </div>
    </div>
  );
}
