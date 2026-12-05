# Overhaul conversation log (handoff)

A summary of Damian and Claude's conversation about overhauling Shal Phyoke POS, written so a new Claude Code chat can pick up where we left off. The newest entry is at the bottom. Times are Asia/Bangkok.

## Context
- **This repo:** Shal Phyoke POS is a production POS that Damian built about a year ago with DeepSeek and Gemini CLI.
  - Frontend: Vite + React on Netlify (this repo, `shal-phyoke-admin`).
  - Backend: Supabase Pro, project ref `wazdjgkqktpujssfnsht` ("Shal Phyoke", ap-southeast-1, Postgres 17).
- **Related folders on Damian's Mac:**
  - `/Users/damianaung/Code/print-bridge`: a Node script on the shop's Windows laptop that runs 24/7. It pulls `print_jobs` from Supabase and prints to a USB thermal printer.
  - `/Users/damianaung/Devlog/damian-devlog`: Damian's vlog project. The overhaul will become devlog videos.
- Damian wants everything we discuss logged in `docs/overhaul/`.

## 2026-12-06 00:16 - Codebase map (read-only)
Claude surveyed the repo and the live Supabase database without changing anything. The full write-up is `docs/overhaul/2026-12-05-codebase-map.md`. Key points:

**Stack**
- React 19, Vite 7, TanStack Router, Zustand, Tailwind 4 + daisyUI, Vitest, GitHub Actions CI, Husky.
- About 25.6k lines in `src/`. The biggest files are ActiveOrdersTab.jsx (1401 lines) and NewOrderTab.jsx (1027 lines).

**Security is the urgent issue**
- Roles come from `user_metadata.role`, which users can edit themselves. Both the UI and the RLS helpers `is_admin()`/`is_staff()` trust it.
- With the anon key, anyone can read and write `customers`, and read and update `print_jobs` and `order_requests`.
- RLS is off on `delivery_trips` and `delivery_pager_jobs`.
- All 3 storage buckets are public, including `payment-slips`.
- Anon can call 8 SECURITY DEFINER functions.

**The repo is not the source of truth for the database.** It had only 3 migration files; the live database has about 30 tables.

**Order flow**
1. The POS inserts a row into `orders`.
2. `sendToKitchenPrinter()` in `src/services/printerService.js` inserts a denormalised `print_jobs` row with status `pending`.
3. print-bridge (using the service-role key) picks up new jobs through Realtime INSERT events and also drains any pending ones.
4. It marks each job `printing`, then `done` or `failed`.

Completing an order (payment update, `monthly_sales` inserts, status change) is several separate browser writes, not one transaction.

**Open question:** a customer-facing QR ordering site shares these tables but is not in this repo. Where it lives is still unknown.

**Suggested order:** capture the schema as migrations, fix security, make order completion atomic with RPCs, harden print-bridge, then refactor the UI.

## 2026-12-06 01:18 - Damian's plan: cleanup, tooling, then fixes
Damian asked for these, in this order:

1. Clean up old git branches.
2. Remove stale files: `.cursor`, `.gemini` and the old migration files.
3. Get these skills and plugins ready:
   - Impeccable (design)
   - Superpowers (brainstorming + coding)
   - untangle (`npx skills add caldoai/skills`; untangling + token reduction)
   - ponytail plugin + skill (code audit + token reduction)
   - Supabase skill + Supabase MCP
   - Playwright plugin
   - security-guidance plugin

   The Supabase MCP goes at project scope:
   `claude mcp add --scope project --transport http supabase "https://mcp.supabase.com/mcp?project_ref=wazdjgkqktpujssfnsht&features=docs%2Caccount%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching%2Cfeedback%2Cnotebooks"`
   Then authenticate with `claude /mcp` in a regular terminal.
4. Only after Damian says "proceed":
   - Run the untangle skill on the codebase.
   - Check whether untangle and ponytail overlap or collide. Damian only wants to know whether both should stay.
   - Sort the fix list below and recommend where to start. More fixes may come.

**Fix list**
1. Redesign the Login screen UI.
2. Give staff their own auth accounts, bound to the employees table. Adding an employee creates their account automatically; deleting the employee deletes it.
3. Fix the drawer animation.
4. Fix the combo manager logic, or remove it if it's unnecessary.
5. Fix the high egress from images. Damian has removed menu images for now, because egress rose fast with about 12 devices.
6. Remaster the dashboard to look like a real commercial POS, with admin data that is actually useful.
7. One centralised, improved employee management page that also merges in the delivery trip data.
8. Completely remove the bonus tracker, bonus penalty and bonus pooling, procurement, inventory management and daily cash: their UI, logic and tables.
   - Before removing anything, write one .md per feature in a folder describing its purpose and everything about it.
   - Expect foreign keys and dependent columns on tables that stay. Double-check those and brainstorm them with Damian.
9. A professional, better POS experience on the order tab.
10. A clean, well-organised design system on top of daisyUI.
11. Anything else Claude judges necessary or critical.
12. Page-by-page UI improvements using Impeccable.
13. Replace the "SHAL PHYOKE" text on print tickets with the shop logo.
14. Thai, Myanmar and English support on all print tickets.

**Damian's hard rules**
- Install and use the skills above.
- Take extra care with frontend code that feeds print-bridge; a mistake there can break the tickets.
- Log everything in a folder.

## 2026-12-06 01:20 - Cleanup and setup done (branch chore/overhaul-setup)

**Branches and stashes**
- Deleted 87 local branches that were already merged into main.
- For unmerged work, Damian chose "archive as tags, then delete". There are 20 `archive/*` tags:
  - 4 for the unmerged branches: backup/documentation, backup/subscription, feat/procurement-engine and fix/pos.
  - 16 for the stashes (not 10, as first counted).
- Claude created the tags, but its permission checker blocked the push. Damian pushed them and checked they were on GitHub, then deleted those branches and cleared the stashes.
- Tag names are listed in LOG.md. To restore one: `git checkout -b <name> archive/<tag>`, or `git stash apply archive/stash-<n>-<branch>`.

**Merged remote branches**
- Claude's suggested one-liner for deleting the 52 merged remote branches was wrong on macOS. BSD grep reads `\|` literally, so `main` would have been selected too.
- Damian noticed, and deleted them safely by exact name with `git for-each-ref`. GitHub now has only `main` and `chore/overhaul-setup`.
- Lesson: use `grep -E 'a|b'`.

**Files removed** (commit e46b439)
- No longer tracked, and now gitignored: `.cursor/`, `.gemini/`, the committed `dist/` and 5 `.DS_Store` files.
- Deleted: `supabase/migrations/` (3 outdated files; the functions still exist in production).
- `print-bridge-code-for-ref.js` stays untracked, gitignored and eslint-ignored. Its 11 lint errors were the only lint failures.
- Lint, the tests (59 of 59) and the build pass.

**Tools**
- Installed as project skills in `.claude/skills/` (commit 460a8a0): Impeccable, untangle (`untangle-codebase`), and the Supabase skills (`supabase` and `supabase-postgres-best-practices`). They are copied, not symlinked, because `.agents` and `skills-lock.json` are gitignored.
- Already installed at user level: Superpowers (v7.0.2) and ponytail (DietrichGebert fork, v5.3.3).
- Supabase, Playwright and security-guidance plugins: Claude's permission checker blocked the install, so Damian installed them himself. They are enabled in the committed `.claude/settings.json`.
- The Supabase MCP is configured in `.mcp.json`.

**Follow-up commits**
- Claude pushed small follow-up commits with log notes and the plugin settings: a52b411, cc6bcf2, 027e684 and f91d37b.
- They show Damian's name because they used his git config.

## 2026-12-06 01:38 - Handoff file
- Damian asked for this conversation to be logged in the repo, so that a fresh Claude Code chat knows everything.
- Claude added this file and a root `CLAUDE.md`. Claude Code loads `CLAUDE.md` automatically, and it points here.
- A first draft named `HANDOFF.md` (commit 6fa3485) was replaced by this file.

## 2026-12-06 01:42 - Supabase MCP authenticated
- Damian signed in to the project Supabase MCP, and it now shows as connected.
- The supabase plugin's own MCP still says "Needs authentication". It's optional, because the project MCP covers everything we need.

## 2026-12-06 01:43 - "Proceed": untangle pass, tool check and plan (analysis only)
Damian said "proceed". I did analysis only. No app code and no database data changed; the database was only read.

### Untangle (`docs/overhaul/untangle/`)
- I followed the untangle skill through step 3 (listing the problems and redesigning).
- I did not start step 4, the actual refactor. It should wait until the four features are removed.
- Three subagents scanned the orders, admin and menu areas.
- I also scripted an import graph and checked git co-change history. For example, the Sidebar and the router changed together in 19 commits.

Headline findings:
- **Navigation is copied in 4 files**, and staff can open hidden pages by typing the URL.
- **Completing an order is copied twice and isn't atomic**, and the two copies have already drifted.
- **The line-price formula exists about 10 times**, and 2 of those copies are wrong in NewOrderTab.
- **The category list has 5 copies that disagree.** The trip fee of 20 is hard-coded about 17 times.
- **The menu store gets overwritten** depending on which page was opened first.
- **The `requires_addon` guard can never fire.**

The redesign is 10 fixes. Each one is written above the problems it solves, in `untangle/README.md`.

### untangle vs ponytail
**Keep both, with one rule** (`untangle/untangle-vs-ponytail.md`):
- untangle runs only when you type the command, one area at a time, after feature removal.
- ponytail stays always on.
- Switch ponytail to `lite` during untangle runs, because its "smallest diff" rule pulls against untangle's restructuring.
- They don't share any files or hooks.

### Read-only database findings
- **Two cron jobs fail every run.** `daily_order_maintenance()` doesn't exist. The payment-slip purge fails hourly because it deletes from storage tables directly, so slips are never purged.
- **Bonus is still in active use**: there's a log entry from today.
- **Combos are used**: 4 are active, with 223 sold in 90 days. So I'm recommending fixing combos, not removing them.
- **Menu images:** the files are gone from storage, but 44 menu items still point at them.
- **Revenue:** `monthly_sales` revenue ignores discounts, and 416 orders had one.
- **Thai names:** only 21 of 86 items have one.
- **Bridges:** both bridges use the service-role key, so tightening RLS won't break printing.
- **`generate_order_number()` is dead.** It refers to a table that doesn't exist. Orders are numbered by the separate trigger `set_order_number`.

### Plan and removal docs
- I wrote `docs/overhaul/PLAN.md`. It covers all 14 items (what each touches, print risk, dependencies, size, risk), the `print_jobs` contract, the egress options and 12 open questions.
- **Recommended start:** Phase 0, a safety net (schema into migrations, a Supabase test branch, data exports). Then Phase 1, security together with the staff-account design.
- I drafted `docs/overhaul/removed-features/` with one file per feature, listing its tables, foreign keys, functions, policies and the code links.

## Where we are now
- The project Supabase MCP is authenticated and connected (since 2026-12-06 01:42).
- **Analysis is done:** the untangle problem list and redesign, the tool comparison, `PLAN.md`, and draft `removed-features/` docs. No changes have been made to `src/` or the database.
- **Waiting on Damian:**
  - the 12 open questions in `PLAN.md`. The most important are the QR site's location, whether to remove bonus (it is still used), how staff will sign in, and what the broken cron job was for.
  - the untangle step-1 choice: Comments and/or Tests.
  - an OK to start Phase 0, the safety net: schema into migrations, a Supabase test branch, and data exports.
- `chore/overhaul-setup` is pushed and not merged. No PR has been opened.
