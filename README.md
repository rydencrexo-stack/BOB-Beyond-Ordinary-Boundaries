# BOB — Beyond Ordinary Boundaries

A secure Human and Vehicle Intelligence Database Management System for authorized record managers and investigators.

## Core Capabilities

1. **Human Intelligence** — Manually create, view, edit, delete, and search human records with structured physical descriptions, verification status, lawful basis, and multiple private photographs.
2. **Vehicle Intelligence** — Manually create, view, edit, delete, and search vehicle records with registration details, distinguishing features, optional linked human records, and categorized photographs (`Front View`, `Rear View`, `Left Side`, `Right Side`, `Interior`, `Registration Plate`, `Additional Images`).
3. **Search Database** — Database-side search across All, Human, or Vehicle records with expandable combined filters, sorting, and pagination.
4. **Reports** — Filter records or select entries manually, configure included sections, preview the full multi-page layout, persist report metadata in PostgreSQL, and download formatted PDF dossiers via `jsPDF`.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, Lucide React
- **Backend**: Express (`server.ts` via `tsx`), Zod validation, Multer image uploads
- **Database**: PostgreSQL (Cloud SQL) via Drizzle ORM (`src/db/schema.ts`)
- **Authentication**: Firebase Authentication (Google Sign-In) verified server-side via `firebase-admin`
- **PDF Export**: `jsPDF` with embedded authenticated photographs

## Database Schema

Defined in `src/db/schema.ts` and pushed with Drizzle Kit (`src/db/drizzle.config.ts`):

- `organizations` & `organization_members` — Multi-workspace isolation with `owner`, `investigator`, `analyst`, and `viewer` roles.
- `users` — Synced from verified Firebase Auth tokens.
- `human_records` & `human_record_images` — Structured human entries and private authenticated images.
- `vehicle_records` & `vehicle_record_images` — Structured vehicle entries and categorized private images.
- `reports` — Persisted report configuration, filters, and counts for history & re-export.
- `audit_logs` — Action history for record creations, updates, deletions, reports, and membership changes.

## Security Safeguards

- Every API route (except `/api/health`) cryptographically verifies the Firebase ID token.
- All queries filter strictly by the caller's active `organization_id`.
- Role-based permissions (`owner`, `investigator`, `analyst`, `viewer`) are enforced on the server.
- Uploaded images are checked for allowed MIME types, 5 MB max size, and file magic bytes, then served only through authenticated `/api/media/:kind/:imageId` endpoints.
- All database access uses parameterized Drizzle ORM queries.

## Environment Variables

See `.env.example`:

- `SQL_HOST` — PostgreSQL host / Cloud SQL Unix socket path
- `SQL_DB_NAME` — Database name
- `SQL_USER` / `SQL_PASSWORD` — Runtime read/write credentials
- `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` — Schema migration credentials (dev only)
- `APP_URL` — Hosting URL
- `PORT` — HTTP port (default `3000`)

## Scripts

- `npm run dev` — Starts Express + Vite middleware on port 3000
- `npm run build` — Builds the frontend production bundle into `dist/`
- `npm start` — Starts the production Express server serving `dist/` and `/api/*`
- `npm run lint` — Runs TypeScript type checking (`tsc --noEmit`)
