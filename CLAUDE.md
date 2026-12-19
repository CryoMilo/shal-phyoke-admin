# Shal Phyoke POS

Before doing anything, read `docs/overhaul/PROJECT-CONTEXT.md`: the compact project state (rules, production state, pending work). Read other docs it points to only when the task needs them.

Never read `docs/overhaul/CONVERSATION.md` or `docs/overhaul/LOG.md` unless Damian asks. They are write-only logs.

Rules:
- After every run, log every discussion, decision and action: append to CONVERSATION.md (conversational summary style) and LOG.md (dated lines) without reading them, and update PROJECT-CONTEXT.md so it stays a short, current summary.
- Anything touching the `print_jobs` columns or `src/services/printerService.js` can break the shop's thermal tickets via print-bridge. Before changing it, check the bridge: `print-bridge-code-for-ref.js` here, or the real repo at /Users/damianaung/Code/print-bridge.
- Use the installed skills: superpowers (brainstorming and plans), untangle, ponytail, impeccable and supabase.
- Never trust `user_metadata` for roles.
- Do not change the production Supabase database without Damian's explicit OK.
- Production changes (migrations, Auth settings, Netlify deploys of DB-dependent code) only after 22:00 Mon–Sat or anytime Sunday, Asia/Bangkok (shop closed), and only with Damian's explicit go.
- No paid Supabase branches. Test migrations on the local stack (`supabase start`, `supabase db reset`) before any production change.
- Use `grep -E` for alternation; macOS BSD grep reads `\|` literally.
