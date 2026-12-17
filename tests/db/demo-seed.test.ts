// The demo seed (supabase/demo/seed.sql) on a fresh database: it must load,
// be safe to run again (it is the nightly reset), keep the role rules
// meaningful, and refuse to touch a database that holds a real agency.
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestDatabase, type TestDatabase } from "./harness";

const SEED = fs.readFileSync(path.join(__dirname, "../../supabase/demo/seed.sql"), "utf8");

const DEMO = {
  owner: "20000000-0000-0000-0000-000000000001",
  admin: "20000000-0000-0000-0000-000000000002",
  broker: "20000000-0000-0000-0000-000000000003",
  broker2: "20000000-0000-0000-0000-000000000004",
};

async function count(db: TestDatabase, table: string) {
  const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from public.${table}`);
  return rows[0].n;
}

describe("demo seed", () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
    await db.exec(`
      insert into auth.users (id, email) values
        ('${DEMO.owner}', 'savininkas@demo.example.com'),
        ('${DEMO.admin}', 'administratorius@demo.example.com'),
        ('${DEMO.broker}', 'brokeris@demo.example.com'),
        ('${DEMO.broker2}', 'brokere@demo.example.com');
    `);
    await db.exec(SEED);
  }, 60_000);

  it("creates the agency with data in every main section", async () => {
    expect(await count(db, "organizations")).toBe(1);
    expect(await count(db, "org_memberships")).toBe(4);
    expect(await count(db, "listings")).toBe(8);
    expect(await count(db, "clients")).toBe(10);
    expect(await count(db, "tasks")).toBe(10);
    expect(await count(db, "deals")).toBe(3);
    expect(await count(db, "buyer_requirements")).toBe(3);
    expect(await count(db, "partners")).toBe(4);
  });

  it("can run again as the reset without duplicating anything", async () => {
    await db.exec(SEED);
    expect(await count(db, "organizations")).toBe(1);
    expect(await count(db, "listings")).toBe(8);
    expect(await count(db, "clients")).toBe(10);
    expect(await count(db, "org_memberships")).toBe(4);
  });

  it("keeps the role rules visible: owner sees every contact, a broker fewer", async () => {
    const ownerSees = await asUser(db, DEMO.owner, "select id from public.clients");
    const brokerSees = await asUser(db, DEMO.broker, "select id from public.clients");
    expect(ownerSees.length).toBe(10);
    expect(brokerSees.length).toBeGreaterThan(0);
    expect(brokerSees.length).toBeLessThan(10);
  });

  it("leaves no activity entries without an author", async () => {
    const { rows } = await db.query("select id from public.activity_log where actor_id is null");
    expect(rows.length).toBe(0);
  });

  it("has a public share link for one listing", async () => {
    const { rows } = await db.query("select id from public.listings where public_token is not null");
    expect(rows.length).toBe(1);
  });

  it("refuses to run on a database that holds another organization", async () => {
    await db.exec(`insert into public.organizations (id, name) values (gen_random_uuid(), 'Tikra agentūra')`);
    await expect(db.exec(SEED)).rejects.toThrow(/Not a demo database/);
    expect(await count(db, "listings")).toBe(8);
  });
});
