# Overhaul handoff: read this first in a new chat

Damian and Claude kept this summary of the overhaul conversation so far. A new Claude Code chat can pick up from here. Update it at the end of each working session and keep the detail in `LOG.md`.

_Last updated: 2026-12-06_

## What this project is

- **shal-phyoke-admin** (this repo): the Shal Phyoke POS admin app. It is a Vite + React 19 app hosted on Netlify. The backend is Supabase Pro (project ref `wazdjgkqktpujssfnsht`). It is live in production at the shop. Damian built it about a year ago with DeepSeek and Gemini CLI and is now overhauling it.
- **print-bridge** (separate repo): a Node script on the shop's Windows laptop that runs 24/7. It listens to the `print_jobs` table and prints tickets on the thermal printer. `print-bridge-code-for-ref.js` in this repo is a local, untracked reference copy only. It is gitignored and ignored by eslint, and must never be deployed.
- **damian-devlog** (separate repo): Damian's vlog project. Ideas from this overhaul may become videos. When he asks, cards go to his Notion Kanban.

## How Damian wants to work

- Log everything in `docs/overhaul/`. `LOG.md` is a dated running log, newest entry last. Removed features get one `.md` each in `removed-features/` before anything is deleted.
- Take extra care with anything that feeds print-bridge: the `print_jobs` columns and `src/services/printerService.js`. Breaking these breaks the shop's tickets.
- Use the installed skills: Impeccable for UI, Superpowers for brainstorming and planning, untangle, ponytail and Supabase.
- Wait for his explicit "proceed" before starting each big phase.
- Don't touch the production Supabase database without asking. When removing tables, check the foreign keys into the remaining tables and brainstorm the removal with him first.

## What has been done (2026-12-05 to 06)

1. **Codebase map** (read-only): `2026-12-05-codebase-map.md`. The biggest risks found:
   - Roles are trusted from the user-editable `user_metadata.role`.
   - The anon key can reach customers, print_jobs and order_requests.
   - RLS is off on delivery_trips and delivery_pager_jobs.
   - The payment-slips storage bucket is public.
   - The repo's migrations are far behind the live database.
   - Money flows are multi-step client writes that are not atomic.
2. **Git cleanup**:
   - Deleted 87 local branches and 52 remote branches that were already merged into main. Damian deleted the remote ones himself, by exact name.
   - Tagged the 4 unmerged branches and all 16 stashes, pushed the tags to origin, then deleted the originals and cleared the stashes. The tags are `archive/backup-documentation`, `archive/backup-subscription`, `archive/feat-procurement-engine`, `archive/fix-pos` and `archive/stash-<n>-<branch>` (n = 0 to 15).
   - To restore one: `git checkout -b <name> archive/<tag>`, or `git stash apply archive/stash-<n>-…`.
   - origin now has only `main` and `chore/overhaul-setup`.
3. **Stale files removed** on branch `chore/overhaul-setup`:
   - Stopped tracking `.cursor/`, `.gemini/`, `dist/` and the `.DS_Store` files. All are now gitignored; Netlify builds `dist` itself.
   - Deleted `supabase/migrations/` (3 outdated files; the functions still exist in production).
   - lint, the tests (59 of 59) and the build all pass.
4. **Tooling**:

   | Tool | Where |
   |---|---|
   | Superpowers | user plugin |
   | ponytail | user plugin, DietrichGebert/ponytail fork |
   | Impeccable | project skill in `.claude/skills` |
   | untangle-codebase | project skill in `.claude/skills` |
   | supabase + supabase-postgres-best-practices | project skills in `.claude/skills` |
   | supabase, playwright, security-guidance | project plugins, enabled in `.claude/settings.json` |
   | Supabase MCP | project scope, in `.mcp.json` |

   Skills are copied, not symlinked, because `.agents` and `skills-lock.json` are gitignored.
5. **Lessons**:
   - On Damian's Mac, `/usr/bin/grep` treats `\|` literally. Use `grep -E 'a|b'`, or better, `git for-each-ref` with exact names, for anything destructive.
   - The agent's permission checker blocks remote deletes, tag pushes and plugin installs. Damian runs those himself.

## Branch state

All of this work is on `chore/overhaul-setup`. It is pushed but not merged into main, and there is no PR yet.

## Still pending

- **Damian:** authenticate the Supabase MCP. Run `claude /mcp` in a terminal, choose supabase, then Authenticate.
- **Next phase (after "proceed"):**
  1. Run the untangle pass with the untangle-codebase skill.
  2. Check whether untangle and ponytail overlap or conflict, and whether both should stay in this project.
  3. Sort the fix list below, combined with the codebase-map risks, into a suggested order with a recommended starting point.

## Damian's fix list (may grow)

1. Redesign the Login screen UI.
2. Separate auth accounts for staff, bound to employee data. Adding an employee creates their account; deleting the employee deletes it.
3. Fix the drawer animation.
4. Fix the combo manager logic, or remove it if it's unnecessary.
5. Fix the high image egress. Menu images are currently removed, because loading them from about 12 devices raised egress.
6. Remaster the dashboard to look like a commercial POS, with data that is useful to admins.
7. Build one centralised employee management page that also merges in the delivery trip data.
8. Completely remove bonus tracker, bonus penalty, bonus pooling, procurement, inventory management and daily cash: their UI, logic and tables. Document each one in `removed-features/` first. Check foreign keys into the remaining tables and brainstorm the removal with Damian.
9. A professional POS experience on the order tab.
10. A clean, organised design system on top of DaisyUI.
11. Further checks for anything Claude considers critical.
12. Improve the UI of every page with Impeccable, one page at a time.
13. Print the shop logo instead of the "SHAL PHYOKE" text on tickets.
14. Thai, Myanmar and English on all print tickets.
