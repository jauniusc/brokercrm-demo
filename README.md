# Broker CRM

A multi-tenant CRM for real estate agencies: contacts, property listings,
buyer requirements with listing matching, tasks and a calendar, deals,
documents, a partner directory and an AI assistant. One deployment serves
many agencies, each with its own data and three roles (owner, admin,
broker).

**Live demo:** _[add the Vercel link here]_ — sign in with one click as any
role. All data is fake and is reset every night.

> This is the public demo edition of a system that a real estate agency uses
> in production. In demo mode the AI features, e-mail and Google Calendar
> are switched off.

<!-- Add 3–4 screenshots of the demo here: dashboard, listing, calendar, contacts. -->

## Tech stack

- **Next.js 16** (App Router, Server Actions), **React 19**, **TypeScript**
- **Supabase**: PostgreSQL with Row Level Security, Auth, Storage
- **Tailwind CSS 4**, **Leaflet + OpenStreetMap** for maps
- **Anthropic Claude** (assistant) and **Google Gemini** (form filling, flyers)
- **Vitest** + **PGlite** for tests, **GitHub Actions** CI, hosted on **Vercel**

## Highlights

- **Multi-tenancy and roles enforced in the database**, not only in the UI:
  every table has RLS policies, so a broker of one agency cannot read or
  change another agency's data even with a hand-crafted request.
- **Role rules are tested**: `tests/db` applies all migrations to an
  in-memory Postgres (PGlite) and checks what each role can see and change.
- **AI assistant with confirmation**: the assistant reads data freely, but
  every change it proposes (a task, a contact, a deal) waits for the
  broker's confirmation before anything is written.
- **Public share links** for listings, read server-side with only the fields
  a public page may show.
- Rate limits for AI calls and password-reset e-mails kept in the database,
  security headers (CSP, HSTS), upload type and size limits per bucket.

## Running locally

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev
```

Open <http://localhost:3000>. Database migrations are in
`supabase/migrations/`; apply them in order in the Supabase SQL editor
(or use `supabase/apply-pending-migrations.sql`).

## Checks

```bash
npm run typecheck
npm run lint
npm test        # unit tests + row-level security tests on PGlite
npm run build
```

## Demo mode

Set `NEXT_PUBLIC_DEMO_MODE=true` (see `.env.example` and `src/lib/demo.ts`).
`npm run demo:reset` recreates the demo accounts and the fake data in
`supabase/demo/seed.sql`; `.github/workflows/demo-reset.yml` runs it every
night. The reset refuses to run against a database that holds any agency
other than the demo one.

## How it was built

Built by Jaunius Čibiras with AI coding agents (Claude Code, Cursor). I
defined the product and its features together with the agency that uses
it, directed and reviewed the implementation, and run it in production.
