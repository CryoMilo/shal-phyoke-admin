# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Staff (primary).** The shop's staff take and run orders during service on their own **Android phones**: new orders (dine-in, takeaway, delivery), active orders, payment (cash or QR), delivery trips, day expenses from the drawer, and the session cash counts. Any employee can take a delivery trip; there is no "rider" role, and the word isn't used.
- **Admins: Damian and his girlfriend**, on **iPhones**. They manage the menu, combos, customers, employees and payslips, expenses, overheads, cash control, settings and staff access. They also take orders. His girlfriend holds the shop bank account.
- **Device accounts:** sign-in accounts limited to modules (POS, Menu) for shared screens. They exist and are supported, but no shared tablet or laptop is the main till today (Damian, 2026-12-12).
- **Customers** never sign in. They only see the order status link page (`src/track/`).

## Product Purpose
Shal Phyoke POS runs Shal Phyoke, a small Burmese food shop in Bangkok: two sessions a day (morning 9:30–18:00 and evening 18:00–21:30, each with its own menu), dine-in, takeaway and delivery (in-house trips, Bolt and Grab). It takes orders, prints kitchen tickets on a thermal printer through print-bridge, tracks payments, and gives the owners the shop's money, menu and staff in one place.

The overhaul (2026-12, Phases 1–4) rebuilds a working but fragile app that Damian made with AI tools a year ago. **Success, in Damian's words (2026-12-12):** fewer mistakes at the till; money that adds up (cash, sales and costs can be trusted daily); a professional-looking shop tool, not one that reads as AI-generated; and an app that is secure and stable enough to run for years.

## Positioning
Built for this one shop's real workflow rather than a generic POS: Burmese dish names and kitchen notes, combos as steps, delivery fees and trips that flow into payslips, the shop's own two-session cash routine (rolled income with a paper, a separate ฿2,200 change bag), and Thai/Myanmar staff paperwork (passport, visa, work permit, pink card).

## Operating Context
- **Devices:** phones in one hand during a busy service. Staff use Android, the admins use iPhones. Wide screens (tablet or desktop) get the same app with a fixed sidebar.
- **Kitchen tickets:** print-bridge, a Node script on the shop's Windows laptop, reads `print_jobs` from Supabase and prints to a USB thermal printer. Any change to `print_jobs` or `src/services/printerService.js` must be checked against the bridge.
- **Money:** two pots, described in `docs/overhaul/2026-12-12-cash-control-design.md`.
  - The shop bank account receives QR sales and delivery fees, and pays groceries (Makro and three suppliers), rent, utilities, ads, Bolt and Grab, and salaries paid by transfer.
  - Cash (two drawer sections) covers change, small top-ups, gas and salaries paid in cash.
- **Time:** all dates are Asia/Bangkok. The shop is closed on Sundays; production changes happen only after 22:00 Mon–Sat or on Sunday.
- **Records:** `docs/overhaul/` holds the dated log, the handoff and every design doc. `docs/overhaul/legacy-ui.md` records the old layouts so any page can be walked back.

## Capabilities and Constraints
- **Stack (existing):** React 19, Vite, TanStack Router and Query, Tailwind 4 with daisyUI 5, vaul sheets, lucide icons, vitest, Supabase (Postgres 17, RLS, Realtime, Storage, Edge Functions), Netlify, and a service worker.
- **Security rules:** roles come only from `app_metadata`, never `user_metadata`. Only `src/api/` imports supabase-js. Every money or order change goes through database functions, not multi-step browser writes.
- **Process rules:** production database changes only with Damian's explicit go, tested first on the local Supabase stack. PRs go into `develop`; nothing reaches `main` until Damian says so. Damian checks by hand on his iPhone and a staff Android.
- **Language:** today the labels are English and dish names are Burmese. **Direction (Damian, 2026-12-12):** both languages, switchable per phone. *Undecided:* when it's built and which strings come first.
- **Terminology:** "Orders" (POS), "Active orders", "History", "Combos", "Quick notes", "Daily expenses", "Monthly overheads", "Cash", "Employees", "Payslip", "Trips". Never "rider".

## Brand Commitments
- **Name and identity:** "Shal Phyoke", with the round logo in the sidebar and on login.
- **Binding constraints Damian set for every screen,** recorded here as product facts. The visual system itself belongs in DESIGN.md.
  - A professional shop tool with taste: clean and minimal like macOS, never glass, blur, gradients or glow.
  - No emoji in the admin UI.
  - Bumblebee yellow for actions.
  - Soft red text is fine; harsh reds are out.
  - Pop-ups are bottom sheets on phones and centred panels on wide screens.
  - Pages use the full width on desktop.
  - Every page redesign goes through Impeccable, with one brainstorm and mockup per page.
- **Voice:** plain, short, friendly labels ("Saved", "Couldn't load the expenses").

## Evidence on Hand
- Real production data: orders since June 2026 (about 14k paid orders, about ฿1.94M, 79% paid by QR), menu, customers, employees, expenses and overheads in Supabase. Read it only, never change it.
- Research and designs in `docs/overhaul/`, including the finance research and the cash control design.
- No testimonials, metrics claims or marketing copy exist. Don't invent any.

## Product Principles
1. **The till comes first.** Nothing slows or blocks taking an order during service; checks and reminders nudge rather than block.
2. **Money must reconcile.** Every baht has a source, a time and a person. Staff counts are blind, and admins see the variance.
3. **Fit the shop's real routine.** Build on what staff already do (the paper roll, the change bag, the ledger book) instead of adding new rituals.
4. **Safe by default.** The database enforces who can do what. Old devices and print-bridge keep working through every release.
5. **One way to do each thing.** Shared kit components and one pattern per job, so screens don't drift apart.

## Accessibility & Inclusion
- Staff read English UI labels and Burmese dish names, and a per-phone language switch is the direction. Burmese text uses the phone's own font, with Noto Sans Myanmar bundled only for printed payslips.
- Touch targets around 48 px, used one-handed on phones. Nothing sits under the iPhone home bar or Android's navigation buttons. All motion respects `prefers-reduced-motion`.
