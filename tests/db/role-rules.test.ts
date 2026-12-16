import { beforeAll, describe, expect, it } from "vitest";
import { ORG, USERS, asUser, createTestDatabase, seedAgency, type TestDatabase } from "./harness";

// The business rules agreed on 2026-09-10 (see README "Teisės"), checked
// against the real migrations rather than the UI.
let db: TestDatabase;
let privateClientId: string;

beforeAll(async () => {
  db = await createTestDatabase();
  await seedAgency(db);
  const [client] = await asUser<{ id: string }>(
    db,
    USERS.agent1,
    `insert into public.clients (org_id, created_by, first_name, last_name)
     values ($1, $2, 'Slaptas', 'Klientas') returning id`,
    [ORG, USERS.agent1],
  );
  privateClientId = client.id;
});

const count = async (userId: string | null, sql: string, params: unknown[] = []) =>
  (await asUser(db, userId, sql, params)).length;

describe("clients", () => {
  it("are private to their broker; the owner sees all, the admin doesn't", async () => {
    const sql = `select id from public.clients`;
    expect(await count(USERS.agent1, sql)).toBe(1);
    expect(await count(USERS.agent2, sql)).toBe(0);
    expect(await count(USERS.admin, sql)).toBe(0);
    expect(await count(USERS.owner, sql)).toBe(1);
    expect(await count(USERS.outsider, sql)).toBe(0);
    expect(await count(null, sql)).toBe(0);
  });

  it("only the creator may edit", async () => {
    const rows = await asUser(db, USERS.owner, `update public.clients set comment = 'x' where id = $1 returning id`, [
      privateClientId,
    ]);
    expect(rows).toHaveLength(0);
  });

  it("can't be shared with someone outside the agency", async () => {
    await expect(
      asUser(db, USERS.agent1, `update public.clients set shared_with = array[$1]::uuid[] where id = $2`, [
        USERS.outsider,
        privateClientId,
      ]),
    ).rejects.toThrow();
  });
});

describe("activity log", () => {
  it("doesn't reveal a private client, its comments or private tasks to colleagues", async () => {
    await asUser(
      db,
      USERS.agent1,
      `insert into public.comments (org_id, entity_type, entity_id, created_by, body)
       values ($1, 'client', $2, $3, 'Skolingas bankui')`,
      [ORG, privateClientId, USERS.agent1],
    );
    await asUser(
      db,
      USERS.agent1,
      `insert into public.tasks (org_id, created_by, assigned_to, title, start_time)
       values ($1, $2, array[$2]::uuid[], 'Privati užduotis', now())`,
      [ORG, USERS.agent1],
    );

    const labels = async (userId: string) =>
      (await asUser<{ entity_label: string | null }>(db, userId, `select entity_label from public.activity_log`))
        .map((r) => r.entity_label)
        .join("|");

    expect(await labels(USERS.agent2)).not.toMatch(/Slaptas|Skolingas|Privati/);
    expect(await labels(USERS.admin)).not.toMatch(/Slaptas|Skolingas/);
    expect(await labels(USERS.admin)).toMatch(/Privati/); // admin sees every task
    expect(await labels(USERS.owner)).toMatch(/Slaptas[\s\S]*Skolingas[\s\S]*Privati/);
    expect(await labels(USERS.agent1)).toMatch(/Slaptas/);
    // Another agency only ever sees its own log (here, its own profile row).
    expect(await labels(USERS.outsider)).not.toMatch(/Slaptas|Skolingas|Privati|agent1/);
  });
});

describe("task groups", () => {
  it("only take members of the same agency, and only from owner or admin", async () => {
    const [group] = await asUser<{ id: string }>(
      db,
      USERS.admin,
      `insert into public.groups (org_id, name, created_by) values ($1, 'Komanda', $2) returning id`,
      [ORG, USERS.admin],
    );
    await asUser(db, USERS.admin, `insert into public.group_members (group_id, user_id) values ($1, $2)`, [
      group.id,
      USERS.agent1,
    ]);
    await expect(
      asUser(db, USERS.admin, `insert into public.group_members (group_id, user_id) values ($1, $2)`, [
        group.id,
        USERS.outsider,
      ]),
    ).rejects.toThrow();
    await expect(
      asUser(db, USERS.agent2, `insert into public.group_members (group_id, user_id) values ($1, $2)`, [
        group.id,
        USERS.agent2,
      ]),
    ).rejects.toThrow();
  });
});

describe("contact photos", () => {
  it("follow the contact's visibility", async () => {
    const path = `${ORG}/${privateClientId}-1.jpg`;
    await asUser(db, USERS.agent1, `insert into storage.objects (bucket_id, name) values ('contact-photos', $1)`, [
      path,
    ]);
    const sql = `select name from storage.objects where bucket_id = 'contact-photos'`;
    expect(await count(USERS.agent1, sql)).toBe(1);
    expect(await count(USERS.owner, sql)).toBe(1);
    expect(await count(USERS.agent2, sql)).toBe(0);
    expect(await count(USERS.admin, sql)).toBe(0);
    await expect(
      asUser(db, USERS.agent2, `insert into storage.objects (bucket_id, name) values ('contact-photos', $1)`, [
        `${ORG}/${privateClientId}-2.jpg`,
      ]),
    ).rejects.toThrow();
  });
});

describe("profile pictures", () => {
  it("can only point into the user's own avatars folder", async () => {
    await expect(
      asUser(db, USERS.agent1, `select public.update_own_avatar_url('https://evil.example/p.gif')`),
    ).rejects.toThrow();
    await asUser(db, USERS.agent1, `select public.update_own_avatar_url($1)`, [
      `https://abc.supabase.co/storage/v1/object/public/avatars/${USERS.agent1}/a.jpg`,
    ]);
  });
});

describe("amounts", () => {
  it("can't be negative", async () => {
    await expect(
      asUser(db, USERS.agent1, `insert into public.listings (org_id, created_by, title, price) values ($1, $2, 'x', -1)`, [
        ORG,
        USERS.agent1,
      ]),
    ).rejects.toThrow();
  });
});
