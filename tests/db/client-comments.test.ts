import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ORG, USERS, asUser, createTestDatabase, seedAgency, type TestDatabase } from "./harness";

// The thread → comment merge is applied by createTestDatabase with every
// other migration, before any comments exist; here it's re-run on data.
const MERGE_SQL = fs.readFileSync(
  path.join(__dirname, "../../supabase/migrations/20261018000000_merge_client_comment_threads.sql"),
  "utf8",
);

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
  await seedAgency(db);
});

describe("merging a contact's comment thread into its comment", () => {
  it("keeps every note, once, after the existing comment", async () => {
    const [client] = await asUser<{ id: string }>(
      db,
      USERS.agent1,
      `insert into public.clients (org_id, created_by, first_name, comment)
       values ($1, $2, 'Jonas', 'Domina butas centre') returning id`,
      [ORG, USERS.agent1],
    );
    for (const body of ["Paskambinti po savaitės", "Nori apžiūros šeštadienį"]) {
      await asUser(
        db,
        USERS.agent1,
        `insert into public.comments (org_id, entity_type, entity_id, created_by, body) values ($1, 'client', $2, $3, $4)`,
        [ORG, client.id, USERS.agent1, body],
      );
    }

    await db.exec(MERGE_SQL);
    await db.exec(MERGE_SQL);

    const { rows } = await db.query<{ comment: string }>(`select comment from public.clients where id = $1`, [client.id]);
    const comment = rows[0].comment;
    expect(comment.startsWith("Domina butas centre")).toBe(true);
    expect(comment.match(/Paskambinti po savaitės/g)).toHaveLength(1);
    expect(comment.match(/Nori apžiūros šeštadienį/g)).toHaveLength(1);
    expect(comment).toMatch(/\d{4}-\d{2}-\d{2} · agent1@x\.lt: Paskambinti/);

    const { rows: left } = await db.query(`select id from public.comments where entity_id = $1`, [client.id]);
    expect(left).toHaveLength(2);
  });
});
