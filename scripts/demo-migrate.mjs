// One-time setup of a NEW, empty Supabase project for the demo: applies
// every file in supabase/migrations in order.
//
//   DATABASE_URL=postgresql://... npm run demo:migrate
//
// Refuses to run if the database already has the app's tables, so it can't
// re-run old migrations against an existing (or production) database.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("Missing DATABASE_URL (Supabase → Project Settings → Database → Session pooler).");
  process.exit(1);
}

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../supabase/migrations");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(databaseUrl);
const db = new pg.Client({
  connectionString: databaseUrl,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

try {
  await db.connect();
  const { rows } = await db.query("select to_regclass('public.organizations') is not null as exists");
  if (rows[0].exists) {
    throw new Error("public.organizations already exists — this is not an empty project. Nothing was changed.");
  }

  for (const file of files) {
    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    await db.query("begin");
    try {
      await db.query(sql);
      await db.query("commit");
    } catch (err) {
      await db.query("rollback");
      throw new Error(`${file}: ${err.message}`);
    }
    console.log(`applied ${file}`);
  }
  console.log(`Done: ${files.length} migrations. Next: npm run demo:reset`);
} catch (err) {
  console.error("Migration failed:", err.message ?? err);
  process.exitCode = 1;
} finally {
  await db.end();
}
