import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { getAllOrgMembers } from "../get-org-members";
import { FilterSelect } from "../filter-select";
import { Avatar } from "../avatar";
import { memberLabel } from "../member-label";
import { getActivityLog } from "./get-activity-log";
import {
  ACTION_BADGE_CLASSES,
  ACTION_FILTERS,
  ACTION_VERBS,
  ENTITY_META,
  changeSummary,
  entityHref,
  entityMeta,
  type ActivityAction,
} from "./activity-constants";
import { APP_TIME_ZONE } from "@/lib/time-zone";

// One page of history; the filters narrow it rather than paging through
// everything ever recorded.
const PAGE_SIZE = 200;

export const metadata = { title: "Veiksmų žurnalas" };

function formatMoment(iso: string) {
  return new Date(iso).toLocaleString("lt-LT", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function ActivityLogPage({
  searchParams,
}: {
  searchParams: Promise<{
    actor?: string;
    entity?: string;
    action?: string;
    from?: string;
    to?: string;
    q?: string;
  }>;
}) {
  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/activity");

  const { actor, entity, action, from, to, q } = await searchParams;

  const supabase = await createClient();
  const profile = await getCurrentProfile();

  if (!profile?.org_id) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Veiksmų žurnalas</h1>
        <p className="mt-2 text-sm text-navy-950/60">
          Turi priklausyti organizacijai, kad galėtum matyti veiksmų žurnalą.
        </p>
      </div>
    );
  }

  const isAction = (value: string | undefined): value is ActivityAction =>
    value === "create" || value === "update" || value === "delete";

  const [entries, members] = await Promise.all([
    getActivityLog(supabase, profile.org_id, {
      limit: PAGE_SIZE,
      actorId: actor || null,
      entityType: entity || null,
      action: isAction(action) ? action : null,
      from: from || null,
      to: to || null,
      search: q?.trim() || null,
    }),
    getAllOrgMembers(supabase, profile.org_id),
  ]);

  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));
  const hasActiveFilters = Boolean(actor || entity || action || from || to || q);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-950">
          Veiksmų žurnalas
        </h1>
        <p className="mt-1 text-sm text-navy-950/60">
          Kas ir kada sukūrė, pakeitė ar ištrynė įrašą agentūroje. Įrašomi visi
          veiksmai — žurnalo redaguoti negali niekas.
        </p>
      </div>

      <form className="filter-bar" action="/dashboard/activity">
        <input
          type="text"
          name="q"
          defaultValue={q ?? ""}
          placeholder="Ieškoti pagal įrašo pavadinimą"
          className="filter-search"
        />

        <FilterSelect
          name="actor"
          value={actor}
          allLabel="Visi darbuotojai"
          options={members.map((m) => ({
            value: m.id,
            label: memberLabel(m.full_name, m.email),
          }))}
        />

        <FilterSelect
          name="entity"
          value={entity}
          allLabel="Visi įrašų tipai"
          options={Object.entries(ENTITY_META).map(([value, meta]) => ({
            value,
            label: meta.plural,
          }))}
        />

        <FilterSelect
          name="action"
          value={action}
          allLabel="Visi veiksmai"
          options={ACTION_FILTERS}
        />

        <div className="flex items-center gap-1.5">
          <span className="text-xs text-navy-950/50">Nuo</span>
          <input type="date" name="from" defaultValue={from ?? ""} className="filter-control" />
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-xs text-navy-950/50">Iki</span>
          <input type="date" name="to" defaultValue={to ?? ""} className="filter-control" />
        </div>

        <button type="submit" className="filter-btn">
          Filtruoti
        </button>

        {hasActiveFilters && (
          <Link href="/dashboard/activity" className="filter-btn-ghost">
            Išvalyti
          </Link>
        )}
      </form>

      {entries.length === 0 ? (
        <div className="card p-6 text-sm text-navy-950/40">
          Pagal šiuos filtrus veiksmų nerasta.
        </div>
      ) : (
        <div className="card divide-y divide-navy-900/[0.06] p-0">
          {entries.map((entry) => {
            const meta = entityMeta(entry.entityType);
            const person = entry.actorId ? memberById[entry.actorId] : undefined;
            const personName = person ? memberLabel(person.full_name, person.email) : "Buvęs narys";
            const changes = entry.action === "update" ? changeSummary(entry.changedFields, 4) : null;
            const href = entityHref(entry);

            return (
              <div key={entry.id} className="flex items-start gap-3 px-4 py-3">
                {person ? (
                  <Avatar
                    id={person.id}
                    email={person.email}
                    fullName={person.full_name}
                    avatarUrl={person.avatar_url}
                    size={28}
                  />
                ) : (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-100 text-xs">
                    ?
                  </span>
                )}

                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-navy-950/60">
                    <span className="font-medium text-navy-950/85">{personName}</span>
                    <span className={`badge ${ACTION_BADGE_CLASSES[entry.action]}`}>
                      {ACTION_VERBS[entry.action]}
                    </span>
                    <span>{meta.name}</span>
                  </p>

                  <p className="mt-0.5 truncate text-sm font-medium text-navy-950">
                    {meta.icon}{" "}
                    {href ? (
                      <Link href={href} className="hover:underline">
                        {entry.label ?? "—"}
                      </Link>
                    ) : (
                      (entry.label ?? "—")
                    )}
                  </p>

                  {changes && (
                    <p className="mt-0.5 text-xs text-navy-950/50">Pakeista: {changes}</p>
                  )}
                </div>

                <span className="shrink-0 text-[11px] whitespace-nowrap text-navy-950/40">
                  {formatMoment(entry.at)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {entries.length === PAGE_SIZE && (
        <p className="text-xs text-navy-950/45">
          Rodomi naujausi {PAGE_SIZE} įrašai — susiaurink paiešką filtrais, kad
          matytum senesnius.
        </p>
      )}
    </div>
  );
}
