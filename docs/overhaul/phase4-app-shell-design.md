# Phase 4 project 3: app shell (sidebar and login) — design

Status: approved by Damian (2026-12-08). Branch `feat/phase4-app-shell` from `develop`.

## Why

Every page sits inside the sidebar and behind the login. Damian wants both in the warm `shal` style from his POS reference screenshot, built for the phone the shop runs on. PLAN items 3 (the drawer animation looked wrong) and 1 (login redesign).

## Decided with Damian (from mockups, 2026-12-07/08)

**Navigation on phones and tablets (below 1024 px)**
- A slim top bar: page name on the left, ☰ on the **right** (right thumb). Nothing else in it.
- ☰ opens the sidebar, which slides in **from the right** while the page dims. Close by tapping outside, swiping it back to the right, or tapping a page. No edge-swipe to open (it would fight Android's and iPhone Safari's own edge gestures).
- Built with `vaul` (already in the app), direction right (approach A; B, restyling the DaisyUI checkbox drawer, was dropped because it can't swipe-close and is what looked wrong).

**Navigation on computers (1024 px and wider)**
- The sidebar is always visible on the **left**, like the reference screenshot. No top bar, no ☰.

**Sidebar contents**
- Header: round logo, "Shal Phyoke" in brown, role (and name where known) under it.
- Pages in a new order, grouped by job, with short names. Scrollable part:
  - Orders, Dashboard (no group title)
  - **Service:** Customers, Delivery trips
  - **Menu:** Menu items, Combos, Quick notes
  - **Money:** Daily expenses, Monthly overheads
  - **Team:** Employees, Trip summary
- **Fixed at the bottom** (does not scroll): Staff access, Change PIN, Sign out.
- When a person can see **5 pages or fewer** in the scrollable part (the fixed bottom items don't count), the group titles disappear and it's one plain list. (Claude's call on what counts.)
- Current page: yellow pill. The desktop collapse-to-icons button goes; the reference sidebar has none (Claude's call). **Icons: the same lucide icons as today** (Orders `ShoppingBasket`, Dashboard `Home`, Customers `UserCheck`, Delivery trips `Bike`, Menu items `Menu`, Combos `Layers2`, Quick notes `Settings2`, Daily expenses `TrendingDown`, Monthly overheads `FileText`, Employees `Users`, Trip summary `Bike`, Staff access `ShieldCheck`, Change PIN `KeyRound`, Sign out `LogOut`). **No emoji anywhere in the shell.**
- **Who sees what does not change:** each page shows only if `allowedPathsFor(role, modules, permissions)` includes its path, exactly as today (Staff Access settings for admin and staff, modules for device accounts). Staff access shows only for admins. Change PIN shows only for PIN accounts (staff and device), as today; admins sign in with email and have no PIN. The forced PIN change (`mustChangePin`) still opens from the shell.

**Night menu**
- The switch leaves the top bar and the POS order screen and moves into **Menu items** (`RegularMenu.jsx`), as a switch with the lucide `Moon` icon, no emoji. It stays a **per-phone** setting (`isNightMode` in `orderStore`) and still only filters the POS menu. Only people who can open Menu items can switch it; today that is every admin and staff account. A POS-only device account couldn't, which Damian accepted for now (2026-12-08) and may revisit.

**Login on phones and tablets (below 1024 px): "B"** — *dropped 2026-12-08 after Damian tried it: it felt laggy. Every screen size now uses "A" below.*
- No photo, no blurred glass card: cream page, round logo, "Shal Phyoke".
- **Returning person:** the phone remembers the last username. Shows a name card ("Not you?"), a clear gap, six PIN dots, and a big 3×4 keypad (1–9, Admin, 0, ⌫). **The phone's keyboard never appears for the PIN**: digits only come from the keypad (or a hardware keyboard's digit keys). It signs in by itself on the 6th digit. A wrong PIN shakes the dots, clears them and shows the server's message under them (not in red).
- **"Not you?"** forgets the remembered username on this phone; **signing out keeps it**, so the same person comes back to the name card (Claude's call).
- **First time on this phone, or after "Not you?":** a username field (the phone's keyboard shows on this step only, letters are needed), Next, then the keypad. A successful sign-in remembers the username.
- "Admin" on the keypad (and a small link on the username step) switches to the email sign-in.

**Login on every screen size: "A"** (was computers only until 2026-12-08)
- A plain white card on the cream page: Username, PIN (typed), Sign in; "Admin? Sign in with email" link. Email mode: Email, Password, Sign in.

## Goals

1. New `AppShell` replacing `Sidebar.jsx`'s drawer: top bar + right-hand `vaul` drawer below 1024 px, fixed left sidebar from 1024 px, one shared `SidebarNav`.
2. The new grouping, names, icons, fixed bottom section and the ≤5-pages rule, with today's visibility rules unchanged and pinned by tests.
3. Night switch moved to Menu items; removed from the shell and `NewOrderTab`.
4. New login: B below 1024 px, A from 1024 px, same sign-in calls as today.

## Non-goals

- Redesigning any page's content (project 4, one brainstorm per page).
- Changing who can see which page, Staff Access, roles, PIN rules or the staff-login function.
- Merging Employees / Trip summary / Delivery trips (Phase 5).
- A shop-wide night menu.

## Anti-goals

- A page appearing for someone who couldn't open it before, or disappearing for someone who could.
- The phone keyboard covering the keypad on the PIN step.
- Emoji, red text, glass/blur.

## Constraints

- `shal` theme and `src/components/ui/` kit from project 2; `vaul` 1.1.2; lucide-react.
- `WIDE` (768 px) is the sheet breakpoint; the shell and login use **1024 px** (`lg`). Add `DESKTOP = "(min-width: 1024px)"` beside `WIDE` in `src/hooks/useMediaQuery.js`.
- Sign-in calls unchanged: `signInWithPin(username, pin)` and `signIn(email, password)` from `useAuth`; after sign-in, `navigate({ to: homePathFor(role, modules) })` as today.
- Safe areas: top bar pads by `env(safe-area-inset-top)`; drawer and the login keypad pad by `env(safe-area-inset-bottom)`.
- Tests: vitest + jsdom; no browser checks (Damian checks by hand). PR into `develop`.

## Approaches

- **A. `vaul` drawer from the right on phones, fixed sidebar on computers.** Chosen.
- B. Keep and restyle the DaisyUI checkbox drawer. Smallest change; no swipe-to-close; the drawer that looked wrong.
- (A hand-built drawer would redo what `vaul` already does; dropped.)

## Left to the builder

- File layout (`AppShell`, `SidebarNav`, `PinPad`, login sub-screens), as long as `App.jsx` keeps one shell around every signed-in page.
- Where the nav structure lives (a plain array of groups with paths, names, icons is enough), and the top bar's title for pages not in the nav (e.g. `/ui-preview`: "Shal Phyoke").
- The localStorage key for the remembered username.
- The shake animation (off under reduced motion).
