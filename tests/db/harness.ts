// An in-memory Postgres (PGlite) with just enough of Supabase stubbed in —
// auth.uid(), the storage schema, the anon/authenticated roles — to apply
// every migration in supabase/migrations and check the row-level security
// rules as each kind of user. No Docker, no network, no live database.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

const MIGRATIONS_DIR = path.join(__dirname, "../../supabase/migrations");

const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create schema storage;
  create table auth.users (
    id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb,
    created_at timestamptz default now()
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select current_user::text $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  create table storage.buckets (
    id text primary key, name text, public boolean default false,
    allowed_mime_types text[], file_size_limit bigint
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid,
    created_at timestamptz default now(), updated_at timestamptz default now(),
    metadata jsonb, path_tokens text[]
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  create function storage.filename(name text) returns text language sql immutable as
    $$ select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)] $$;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
  grant all on all tables in schema storage to anon, authenticated, service_role;
`;

export async function createTestDatabase() {
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    // pgcrypto isn't bundled with PGlite; gen_random_uuid() is core anyway.
    const sql = fs
      .readFileSync(path.join(MIGRATIONS_DIR, file), "utf8")
      .replace(/create extension if not exists pgcrypto;/g, "");
    try {
      await db.exec(sql);
    } catch (err) {
      throw new Error(`Migration ${file} failed: ${(err as Error).message}`);
    }
  }

  await db.exec(`
    grant all on all tables in schema public to anon, authenticated, service_role;
    grant execute on all functions in schema public to anon, authenticated;
  `);

  return db;
}

export type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>;

/** Runs one statement as a signed-in user (or anon when userId is null). */
export async function asUser<T = Record<string, unknown>>(
  db: TestDatabase,
  userId: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  await db.exec("begin");
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ""]);
    await db.exec(`set local role ${userId ? "authenticated" : "anon"}`);
    const result = await db.query<T>(sql, params);
    await db.exec("commit");
    return result.rows;
  } catch (err) {
    await db.exec("rollback");
    throw err;
  }
}

export const ORG = "00000000-0000-0000-0000-0000000000a1";
export const OTHER_ORG = "00000000-0000-0000-0000-0000000000a2";

/** One agency with every role, plus an agent of another agency. */
export const USERS = {
  owner: "10000000-0000-0000-0000-000000000001",
  admin: "10000000-0000-0000-0000-000000000002",
  agent1: "10000000-0000-0000-0000-000000000003",
  agent2: "10000000-0000-0000-0000-000000000004",
  outsider: "10000000-0000-0000-0000-000000000005",
} as const;

export async function seedAgency(db: TestDatabase) {
  const u = USERS;
  await db.exec(`
    insert into public.organizations (id, name) values ('${ORG}', 'Agentūra'), ('${OTHER_ORG}', 'Kita');
    insert into auth.users (id, email) values
      ('${u.owner}', 'owner@x.lt'), ('${u.admin}', 'admin@x.lt'), ('${u.agent1}', 'agent1@x.lt'),
      ('${u.agent2}', 'agent2@x.lt'), ('${u.outsider}', 'outsider@y.lt');
    update public.profiles set org_id = '${ORG}', role = 'owner' where id = '${u.owner}';
    update public.profiles set org_id = '${ORG}', role = 'admin' where id = '${u.admin}';
    update public.profiles set org_id = '${ORG}', role = 'agent' where id in ('${u.agent1}', '${u.agent2}');
    update public.profiles set org_id = '${OTHER_ORG}', role = 'agent' where id = '${u.outsider}';
    insert into public.org_memberships (user_id, org_id, role) values
      ('${u.owner}', '${ORG}', 'owner'), ('${u.admin}', '${ORG}', 'admin'),
      ('${u.agent1}', '${ORG}', 'agent'), ('${u.agent2}', '${ORG}', 'agent'),
      ('${u.outsider}', '${OTHER_ORG}', 'agent')
    on conflict do nothing;
  `);
}
