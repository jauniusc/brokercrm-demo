# Broker CRM

A multi-tenant CRM for real estate agencies: contacts, property listings,
buyer requirements with listing matching, tasks and a calendar, deals,
documents, a partner directory and an AI assistant. One deployment serves
many agencies, each with its own data and three roles (owner, admin,
broker).

### 👉 [Live demo: brokercrm-demo.vercel.app](https://brokercrm-demo.vercel.app)

Sign in with one click as the owner, the admin or a broker. All data is fake
and is reset every night.

> This is the public demo edition of a system that a real estate agency uses
> in production. In demo mode the AI features, e-mail and Google Calendar
> are switched off. The interface is in Lithuanian.

| | |
|---|---|
| ![Login with one-click demo accounts](docs/screenshots/login.png) | ![Contacts as the agency owner](docs/screenshots/contacts.png) |
| One-click sign-in for each role | Contacts: the owner sees all 10, a broker only their own and shared ones (5) |
| ![Week calendar with viewings and calls](docs/screenshots/calendar.png) | ![Listings on a map](docs/screenshots/map.png) |
| Calendar with viewings, calls and notary appointments | Listings on an OpenStreetMap map |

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
  a public page may show
  ([example](https://brokercrm-demo.vercel.app/l/a0000000-0000-4000-8000-00000000d001)).
- Rate limits for AI calls and password-reset e-mails kept in the database,
  security headers (CSP, HSTS), upload type and size limits per bucket.

## Running it yourself

You need Node.js 22+ and an empty Supabase project.

```bash
npm install
cp .env.example .env.local        # Supabase URL and keys, NEXT_PUBLIC_DEMO_MODE=true
DATABASE_URL='postgresql://...' npm run demo:migrate   # applies supabase/migrations
npm run demo:reset                # demo accounts + fake data (needs the env vars in scripts/demo-reset.mjs)
npm run dev
```

Both scripts refuse to run against a database that already holds a real
agency. `.github/workflows/demo-reset.yml` runs the reset every night.

## Checks

```bash
npm run typecheck
npm run lint
npm test        # unit tests + row-level security tests on PGlite
npm run build
```

## How it was built

Built by Jaunius Čibiras with AI coding agents (Claude Code, Cursor). I
defined the product and its features together with the agency that uses
it, directed and reviewed the implementation, and run it in production.
