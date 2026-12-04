# Console Center (`dev-console-center`)

Personal DevOps Monitoring Console built as a single **Next.js (App Router + TypeScript + Tailwind CSS)** application — clone and run immediately with a single `npm run dev`.

Monitors **Live Websites**, **GitHub Repositories (public & private)**, **Vercel Deployments**, and **Neon PostgreSQL Databases** with an interactive 90° Orthogonal Architectural Mind Map, 7 operational views, Role-Based Access Control (Admin / Operator / Monitor Only), and Excel (`.xlsx`) export.

## Quick Start (Demo Version)

```bash
npm install
npm run dev
```

Open **http://localhost:3000** and sign in with the Demo Admin account:

- **Username:** `admin`
- **Password:** `@min122241233612448`

*(No `.env.local` required for Demo Mode — sample data and local JSON state `.data/console_state.json` initialize automatically.)*

## Enabling TOTP MFA & Production Providers

Copy `.env.example` to `.env.local` when switching from Demo to Production:

```bash
cp .env.example .env.local
```

- Set `MFA_ENABLED=true` to enable optional Authenticator (TOTP) MFA enrollment & login (`Username + 6-digit TOTP` + Recovery Codes).
- Set `DEMO_MODE=false` and configure `GITHUB_TOKEN`, `VERCEL_TOKEN`, `NEON_API_KEY`, `DATABASE_URL` (Neon Postgres), and a strong `AUTH_SECRET`.

## Database Schema (Neon Postgres)

Tables (`project_links`, `console_users`, `project_runtime_states`) auto-initialize on first request when `DATABASE_URL` is configured, or apply manually:

```bash
psql "$DATABASE_URL" -f migrations/001_init.sql
```

## Scripts

```bash
npm run dev        # Start local dev server on http://localhost:3000
npm run typecheck  # TypeScript strict check
npm run lint       # ESLint
npm run build      # Production Next.js build
```
