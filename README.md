# Shal Phyoke POS (admin)

The point-of-sale and back office for the Shal Phyoke shop: orders, menu, combos, customers, delivery trips, staff and absences, daily expenses, monthly overheads and the dashboard.

It is being overhauled. The current state, decisions and plan are in [`docs/overhaul/`](docs/overhaul/README.md). Start with `CONVERSATION.md`.

## Stack

- React 19, Vite 7, TanStack Router, Zustand, Tailwind 4 with daisyUI. Vitest for tests.
- Supabase (Postgres, Auth, Realtime, Storage, Edge Functions). The schema lives in `supabase/migrations/`.
- Hosted on Netlify (`netlify.toml`). Merging to `main` deploys.
- Kitchen tickets: the POS writes `print_jobs` rows, and the separate print-bridge app on the shop laptop prints them. Don't change `print_jobs` or `src/services/printerService.js` without checking the bridge.

## Sign-in

- **Admins:** email and password.
- **Staff and shared devices:** username and 6-digit PIN, through the `staff-login` Edge Function.
- Roles come from `app_metadata`, set only by the server.

## Local development

Needs Node 20.19+ (or 22.12+) and Docker for the local Supabase stack.

```bash
npm install
```

```bash
supabase start
```

```bash
npm run dev
```

`.env.development.local` points `npm run dev` at the local stack. Builds use `.env` (production): `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

| Script | What it does |
|---|---|
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests |
| `npm run test:db` | Resets the local database from the migrations, then runs the pgTAP and account end-to-end tests |
| `npm run build` | Production build into `dist/` (not committed; Netlify builds its own) |
| `npm run types:gen` | Regenerates `src/types/database.types.ts` from production |

Database changes go in a new migration, are tested with `npm run test:db`, and reach production only during shop-closed hours with Damian's OK (see `CLAUDE.md`).
