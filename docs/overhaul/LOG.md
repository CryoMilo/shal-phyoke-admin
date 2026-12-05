# Overhaul log

## 2026-12-05: codebase map
- Read-only survey of repo + live Supabase (project ref wazdjgkqktpujssfnsht). See `2026-12-05-codebase-map.md`.
- Top risks: roles trusted from `user_metadata` (privilege escalation), anon access to customers / print_jobs / order_requests, RLS off on delivery_trips + delivery_pager_jobs, public payment-slips bucket, repo migrations far behind live DB.

## 2026-12-06: cleanup + tooling setup (requested by Damian)
- Cleanup: delete old merged git branches; remove `.cursor/`, `.gemini/`, `supabase/migrations/` (3 files, outdated vs live DB; functions still exist in production), committed `dist/` and `.DS_Store` files.
- Unmerged branches (backup/documentation, backup/subscription, feat/procurement-engine, fix/pos) and 10 stashes: pending Damian's decision.
- Tooling to verify/install: Impeccable, Superpowers, untangle (caldoai/skills), ponytail, Supabase skill + MCP (project scope), Playwright plugin, security-guidance plugin.
- Next (after Damian says proceed): untangle pass, check untangle vs ponytail overlap, then prioritise fix list items 1-14.

### Fix list as given (2026-12-06)
1. Redesign Login screen UI
2. Staff auth accounts bound to employees (add employee creates account, delete removes it)
3. Fix drawer animation
4. Fix or remove combo manager logic
5. Fix high image egress (menu images removed for now)
6. Remaster dashboard like a commercial POS
7. Central employee management page merged with delivery trip data
8. Remove bonus tracker / penalty / pooling, procurement, inventory, daily cash (UI, logic, tables); document each in `removed-features/` first; check FKs with remaining tables
9. Professional POS UX on order tab
10. Clean design system on DaisyUI
11. Other critical checks
12. Page-by-page UI improvements with Impeccable
13. Shop logo instead of "SHAL PHYOKE" text on print tickets
14. Thai, Myanmar, English on all print tickets
- Rule: take extra care with anything feeding print-bridge (`print_jobs` columns, `services/printerService.js`).
