import type { createClient } from "@/lib/supabase/server";
import { addDays, startOfZonedDay } from "@/lib/time-zone";
import type { ActivityAction, ActivityEntry } from "./activity-constants";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type ActivityLogFilters = {
  limit?: number;
  actorId?: string | null;
  entityType?: string | null;
  action?: ActivityAction | null;
  /** Lithuanian calendar dates (YYYY-MM-DD), inclusive. */
  from?: string | null;
  to?: string | null;
  search?: string | null;
};

type ActivityLogRow = {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_label: string | null;
  changed_fields: string[] | null;
  actor_id: string | null;
  created_at: string;
};

/**
 * Entries from the audit log written by the database triggers in
 * `activity_log` — every create, update and delete, not just creations.
 * Row-level security scopes the read to the caller's organization; the
 * explicit org filter keeps a platform admin's view to one agency too.
 */
export async function getActivityLog(
  supabase: SupabaseServerClient,
  orgId: string,
  filters: ActivityLogFilters = {},
): Promise<ActivityEntry[]> {
  const { limit = 30, actorId, entityType, action, from, to, search } = filters;

  let query = supabase
    .from("activity_log")
    .select("id, action, entity_type, entity_id, entity_label, changed_fields, actor_id, created_at")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (actorId) query = query.eq("actor_id", actorId);
  if (entityType) query = query.eq("entity_type", entityType);
  if (action) query = query.eq("action", action);
  // Date bounds are Lithuanian calendar days; the column is a timestamptz, so
  // the upper bound is "before the start of the next day".
  if (from) query = query.gte("created_at", startOfZonedDay(from).toISOString());
  if (to) query = query.lt("created_at", startOfZonedDay(addDays(to, 1)).toISOString());
  if (search) query = query.ilike("entity_label", `%${search}%`);

  const { data, error } = await query;

  if (error) {
    console.error("Failed to load activity log:", error);
    return [];
  }

  return ((data ?? []) as ActivityLogRow[]).map((row) => ({
    id: row.id,
    action: row.action as ActivityAction,
    entityType: row.entity_type,
    entityId: row.entity_id,
    label: row.entity_label,
    changedFields: row.changed_fields,
    actorId: row.actor_id,
    at: row.created_at,
  }));
}
