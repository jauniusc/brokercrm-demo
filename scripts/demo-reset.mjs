// Resets the public demo: demo accounts, fake data, uploaded files.
//
//   npm run demo:reset
//
// Needs (from the DEMO Supabase project, never production):
//   NEXT_PUBLIC_SUPABASE_URL    Project Settings → API
//   SUPABASE_SERVICE_ROLE_KEY   Project Settings → API (secret)
//   DATABASE_URL                Project Settings → Database → connection string (session pooler)
//   DEMO_PASSWORD               the shared password shown on the demo login page
//
// Before touching anything it checks that the database holds no
// organization other than the demo agency, so pointing it at the real
// system by mistake stops here with nothing changed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

const DEMO_ORG_ID = "d0000000-0000-4000-8000-000000000001";
const ACCOUNTS = [
  "savininkas@demo.example.com",
  "administratorius@demo.example.com",
  "brokeris@demo.example.com",
  "brokere@demo.example.com",
];
const BUCKETS = ["listing-images", "listing-documents", "task-attachments", "avatars", "contact-photos"];

const here = path.dirname(fileURLToPath(import.meta.url));
const seedSql = fs.readFileSync(path.join(here, "../supabase/demo/seed.sql"), "utf8");

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. See the header of scripts/demo-reset.mjs.`);
    process.exit(1);
  }
  return value;
}

const supabaseUrl = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
const databaseUrl = requireEnv("DATABASE_URL");
const password = process.env.DEMO_PASSWORD || requireEnv("NEXT_PUBLIC_DEMO_PASSWORD");

const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(databaseUrl);
const db = new pg.Client({
  connectionString: databaseUrl,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});
const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function assertDemoDatabase() {
  const { rows } = await db.query(
    "select count(*)::int as n from public.organizations where id <> $1",
    [DEMO_ORG_ID],
  );
  if (rows[0].n > 0) {
    throw new Error(
      `This database holds ${rows[0].n} organization(s) besides the demo agency — ` +
        "it is not the demo project. Nothing was changed.",
    );
  }
}

async function ensureAccounts() {
  const existing = new Map();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const user of data.users) existing.set(user.email, user.id);
    if (data.users.length < 1000) break;
  }

  for (const email of ACCOUNTS) {
    const id = existing.get(email);
    // Resetting the password every time undoes a visitor who changed it.
    const { error } = id
      ? await admin.auth.admin.updateUserById(id, { password, email_confirm: true, ban_duration: "none" })
      : await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw new Error(`${email}: ${error.message}`);
    console.log(`${id ? "reset" : "created"} ${email}`);
  }
}

async function seed() {
  await db.query("begin");
  try {
    await db.query(seedSql);
    await db.query("commit");
  } catch (err) {
    await db.query("rollback");
    throw err;
  }
  console.log("demo data loaded");
}

// Every file a visitor uploaded goes; the demo starts without files.
async function listFiles(bucket, prefix = "") {
  const paths = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 100, offset });
    if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
    for (const entry of data) {
      const full = prefix ? `${prefix}/${entry.name}` : entry.name;
      // Folders come back without an id.
      if (entry.id === null) paths.push(...(await listFiles(bucket, full)));
      else paths.push(full);
    }
    if (data.length < 100) break;
  }
  return paths;
}

async function clearStorage() {
  for (const bucket of BUCKETS) {
    const paths = await listFiles(bucket);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (error) throw new Error(`${bucket}: ${error.message}`);
    }
    console.log(`${bucket}: removed ${paths.length} file(s)`);
  }
}

try {
  await db.connect();
  await assertDemoDatabase();
  await ensureAccounts();
  await seed();
  await clearStorage();
  console.log("Demo reset done.");
} catch (err) {
  console.error("Demo reset failed:", err.message ?? err);
  process.exitCode = 1;
} finally {
  await db.end();
}
