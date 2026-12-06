# Shal Phyoke POS

Before doing anything, read these in order:
1. `docs/overhaul/CONVERSATION.md`: the session handoff (what was discussed, decided and done).
2. `docs/overhaul/LOG.md`: the dated log and the fix list.
3. `docs/overhaul/2026-12-05-codebase-map.md`: the map of the code, the database and print-bridge.

Rules:
- Log every discussion, decision and action in `docs/overhaul/`. Append to CONVERSATION.md in the same conversational summary style, and to LOG.md.
- Anything touching the `print_jobs` columns or `src/services/printerService.js` can break the shop's thermal tickets via print-bridge. Before changing it, check the bridge: `print-bridge-code-for-ref.js` here, or the real repo at /Users/damianaung/Code/print-bridge.
- Use the installed skills: superpowers (brainstorming and plans), untangle, ponytail, impeccable and supabase.
- Never trust `user_metadata` for roles.
- Do not change the production Supabase database without Damian's explicit OK.
- Production changes (migrations, Auth settings, Netlify deploys of DB-dependent code) only after 22:00 Mon–Sat or anytime Sunday, Asia/Bangkok (shop closed), and only with Damian's explicit go.
- No paid Supabase branches. Test migrations on the local stack (`supabase start`, `supabase db reset`) before any production change.
- Use `grep -E` for alternation; macOS BSD grep reads `\|` literally.
