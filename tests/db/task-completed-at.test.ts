import { beforeAll, describe, expect, it } from "vitest";
import { ORG, USERS, asUser, createTestDatabase, seedAgency, type TestDatabase } from "./harness";

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
  await seedAgency(db);
});

async function completedAt(taskId: string) {
  const { rows } = await db.query<{ completed_at: string | null }>(
    `select completed_at from public.tasks where id = $1`,
    [taskId],
  );
  return rows[0].completed_at;
}

describe("tasks.completed_at", () => {
  it("is stamped when a task is done, kept while it stays done, and cleared when reopened", async () => {
    const [task] = await asUser<{ id: string; completed_at: string | null }>(
      db,
      USERS.agent1,
      `insert into public.tasks (org_id, created_by, assigned_to, title, start_time)
       values ($1, $2, array[$2]::uuid[], 'Paskambinti', now()) returning id, completed_at`,
      [ORG, USERS.agent1],
    );
    expect(task.completed_at).toBeNull();

    await asUser(db, USERS.agent1, `select public.update_task_quick_fields(p_task_id => $1, p_status => 'done')`, [task.id]);
    const stamped = await completedAt(task.id);
    expect(stamped).not.toBeNull();

    // Another edit — or an attempt to move the date — leaves it as it was.
    await asUser(
      db,
      USERS.agent1,
      `update public.tasks set title = 'Paskambinti Jonui', completed_at = '2000-01-01' where id = $1`,
      [task.id],
    );
    expect(await completedAt(task.id)).toEqual(stamped);

    await asUser(db, USERS.agent1, `select public.update_task_quick_fields(p_task_id => $1, p_status => 'todo')`, [task.id]);
    expect(await completedAt(task.id)).toBeNull();
  });

  it("is stamped on a task created already done", async () => {
    const [task] = await asUser<{ completed_at: string | null }>(
      db,
      USERS.agent1,
      `insert into public.tasks (org_id, created_by, assigned_to, title, start_time, status)
       values ($1, $2, array[$2]::uuid[], 'Jau padaryta', now(), 'done') returning completed_at`,
      [ORG, USERS.agent1],
    );
    expect(task.completed_at).not.toBeNull();
  });
});
