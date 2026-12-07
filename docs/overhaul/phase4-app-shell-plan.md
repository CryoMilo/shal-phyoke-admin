# App Shell (Sidebar and Login) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the DaisyUI sidebar with a new app shell (top bar plus right drawer below 1024px, fixed sidebar at 1024px and up), rebuild the login (keypad on phones and tablets, card on desktop), and move the night-menu switch into Menu items.

**Architecture:** The nav list and its visibility rules are plain data and functions in `src/components/shell/nav.js`, tested in node. `SidebarNav` renders that list. `AppShell` puts it in a fixed aside or in a vaul drawer from the right. The login splits into `PinPad` (dots plus keypad, no text input), `LoginKeypad` (phones and tablets) and `LoginForm` (desktop); `Login.jsx` picks one by width and keeps today's sign-in calls.

**Tech Stack:** React 19, Tailwind 4 + DaisyUI 5 (`shal` theme), TanStack Router, vaul 1.1.2 (`direction="right"`), lucide-react, zustand, vitest + @testing-library/react (jsdom per file).

**Spec:** `docs/overhaul/phase4-app-shell-design.md`

## Global Constraints

- Breakpoint: `DESKTOP = "(min-width: 1024px)"`, exported from `src/hooks/useMediaQuery.js` next to `WIDE`.
- Visibility is exactly `allowedPathsFor(role, modules, permissions)` with `permissions = useStaffAccess().data?.permissions ?? DEFAULT_PERMISSIONS`. No new rules.
- Staff access shows only when `isAdmin`. Change PIN shows only when `role` is `"staff"` or `"device"`. Sign out shows for everyone.
- The forced PIN change still opens from the shell: `ChangePinModal` when `hasPin && (showChangePin || mustChangePin)`, with `forced={mustChangePin}`, `onClose`, `onChanged={adoptSession}`.
- Sign-in calls are unchanged: `signInWithPin(username.trim().toLowerCase(), pin)` or `signIn(email, password)`; on success `navigate({ to: homePathFor(role, modules) })` with `roleOf(data.user)`. Errors show `error.message`.
- No emoji. No red text (errors use `text-base-content` or `text-muted`, never `text-error`). Icons are lucide, the same as today (table in Task 1).
- Safe areas: top bar pads `env(safe-area-inset-top)`; drawer bottom and the keypad pad `env(safe-area-inset-bottom)`.
- Component files export components only (lint `react-refresh/only-export-components`); helpers go in `.js` files.
- jsdom tests start with `// @vitest-environment jsdom`. The pre-commit hook runs lint and vitest.
- Damian checks the screens by hand. No Playwright or screenshot tests.

## Review Focus

1. A staff account whose Staff Access list is empty, or holds only paths not in the nav: the shell must render (no crash, no empty group title), with only the bottom items. Test in Task 1 (`visibleNav([])`).
2. The drawer must close after a page is tapped, even when the tapped page is the current one. Test in Task 2.
3. Typing on a hardware keyboard while the login keypad shows: digits fill dots, Backspace deletes, letters do nothing, and nothing fires after the 6th digit until the call returns. Test in Task 4.
4. A slow or failing `signInWithPin`: the 6th digit must submit once, keep the dots disabled while waiting, then clear on error and show the message. Test in Task 5.
5. localStorage blocked (private mode throws on `setItem`): the login must still work, just without remembering. Test in Task 4 (`lastUsername` swallow).

---

### Task 1: Nav data and visibility rules

**Files:**
- Modify: `src/hooks/useMediaQuery.js` (add `DESKTOP`)
- Create: `src/components/shell/nav.js`
- Test: `src/components/shell/__tests__/nav.test.js`

**Interfaces:**
- Produces:
  - `NAV_GROUPS: Array<{ title: string|null, items: Array<{ name, path, icon }> }>`, in this order:

    | Group title | Items (name, path, lucide icon) |
    |---|---|
    | `null` | Orders `/orders` ShoppingBasket; Dashboard `/dashboard` Home |
    | Service | Customers `/customers` UserCheck; Delivery trips `/delivery-trips` Bike |
    | Menu | Menu items `/regular-menu` Menu; Combos `/combo-manager` Layers2; Quick notes `/quick-note-settings` Settings2 |
    | Money | Daily expenses `/daily-expenses` TrendingDown; Monthly overheads `/monthly-overheads` FileText |
    | Team | Employees `/employee-management` Users; Trip summary `/trip-summary` Bike |

  - `visibleNav(allowedPaths: string[]) -> { groups: same shape, showTitles: boolean }`: drops items whose path is not allowed, drops empty groups, `showTitles` is `false` when 5 or fewer items remain.
  - `pageTitle(pathname: string) -> string`: the nav item's name, `"Staff access"` for `/staff-access-settings`, otherwise `"Shal Phyoke"`.

- [ ] **Step 1: Write the failing tests**

```js
import { describe, it, expect } from "vitest";
import { NAV_GROUPS, visibleNav, pageTitle } from "../nav";

const names = (r) => r.groups.flatMap((g) => g.items.map((i) => i.name));

describe("visibleNav", () => {
	it("keeps the approved order for an admin who sees everything", () => {
		const all = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.path));
		const r = visibleNav(all);
		expect(names(r)).toEqual(["Orders", "Dashboard", "Customers", "Delivery trips", "Menu items", "Combos", "Quick notes", "Daily expenses", "Monthly overheads", "Employees", "Trip summary"]);
		expect(r.groups.map((g) => g.title)).toEqual([null, "Service", "Menu", "Money", "Team"]);
		expect(r.showTitles).toBe(true);
	});
	it("hides group titles at 5 pages or fewer", () => {
		const r = visibleNav(["/orders", "/customers", "/regular-menu", "/combo-manager", "/daily-expenses"]);
		expect(r.showTitles).toBe(false);
	});
	it("shows group titles at 6 pages", () => {
		expect(visibleNav(["/orders", "/customers", "/regular-menu", "/combo-manager", "/daily-expenses", "/trip-summary"]).showTitles).toBe(true);
	});
	it("drops groups with nothing allowed", () => {
		expect(visibleNav(["/regular-menu", "/combo-manager"]).groups.map((g) => g.title)).toEqual(["Menu"]);
	});
	it("gives an empty list when nothing is allowed", () => {
		expect(visibleNav([])).toEqual({ groups: [], showTitles: false });
	});
	it("ignores allowed paths that are not in the nav", () => {
		expect(names(visibleNav(["/staff-access-settings", "/orders"]))).toEqual(["Orders"]);
	});
});

describe("pageTitle", () => {
	it("names nav pages", () => expect(pageTitle("/combo-manager")).toBe("Combos"));
	it("names Staff access", () => expect(pageTitle("/staff-access-settings")).toBe("Staff access"));
	it("falls back to the shop name", () => expect(pageTitle("/ui-preview")).toBe("Shal Phyoke"));
});
```

Also add to `src/hooks/__tests__/useMediaQuery.test.js`: `expect(DESKTOP).toBe("(min-width: 1024px)")`.

- [ ] **Step 2: Run** `npx vitest run src/components/shell src/hooks` — Expected: FAIL, module `../nav` not found / `DESKTOP` undefined.
- [ ] **Step 3: Implement** `DESKTOP` and `nav.js` per the Interfaces block.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): nav groups and visibility rules`

### Task 2: SidebarNav and AppShell

**Files:**
- Create: `src/components/shell/SidebarNav.jsx`, `src/components/shell/AppShell.jsx`
- Modify: `src/App.jsx` (import and render `AppShell` in place of `Sidebar`)
- Delete: `src/components/Sidebar.jsx`
- Test: `src/components/shell/__tests__/AppShell.test.jsx`

**Interfaces:**
- Consumes: `visibleNav`, `pageTitle` (Task 1); `DESKTOP`, `useMediaQuery`; `useAuth()` → `{ profile, signOut, isAdmin, role, modules, mustChangePin, adoptSession }`; `useStaffAccess`, `DEFAULT_PERMISSIONS`; `allowedPathsFor`; `ChangePinModal`.
- Produces:
  - `SidebarNav({ onNavigate?: () => void, onChangePin: () => void })`: a flex column of full height. Header (round `/logo.svg`, "Shal Phyoke" in `text-secondary`, then role and `profile.full_name ?? profile.email` in `text-muted`). A scrollable `<nav aria-label="Main">` with the groups (titles as small headings only when `showTitles`). A fixed footer: Staff access (`/staff-access-settings`, ShieldCheck, `isAdmin` only), Change PIN (KeyRound, `hasPin` only, a button calling `onChangePin`), Sign out (LogOut, calls `signOut`). The current page's link has `aria-current="page"` and the yellow pill (`bg-primary text-primary-content`). Every link and the two buttons call `onNavigate` on click.
  - `AppShell()`: holds `showChangePin` and the ChangePinModal rule from Global Constraints. At `DESKTOP`: `<aside>` 256px wide, sticky full height, with `SidebarNav`, plus `<main>` with `<Outlet />`. Below: a top bar (page title left, a `Menu`-icon button labelled "Open menu" right, `pt-[env(safe-area-inset-top)]`), `<main>` with `<Outlet />`, and a vaul `Drawer.Root direction="right"` (open state in AppShell) whose content is `SidebarNav onNavigate={() => setOpen(false)}`, width `min(320px, 85vw)`, `Drawer.Title` "Menu" as sr-only. No collapse button.

- [ ] **Step 1: Write the failing tests.** Mock `@tanstack/react-router` (`Link` → `<a href={to} onClick>`, `useLocation` → `{ pathname }` from a test variable, `Outlet` → `<div>page</div>`), `../../../contexts/AuthContext` (`useAuth` returns a test object), `../../../queries/settings` (`useStaffAccess` → `{ data: { permissions } }`, real `DEFAULT_PERMISSIONS` re-exported), and `../../accounts/ChangePinModal` (renders `<div>change pin forced={String(forced)}</div>`). Set `window.matchMedia` per test like `Sheet.test.jsx`.

Tests (names and assertions):
  - `admin on desktop sees every page, Staff access and Sign out, no Change PIN`: role admin, isAdmin true, wide true → 11 nav links + "Staff access" + "Sign out"; `queryByText("Change PIN")` null; no "Open menu" button.
  - `staff sees only the pages Staff Access allows`: role staff, permissions `{ staff: ["/orders", "/daily-expenses"] }` → links exactly "Orders", "Daily expenses"; no group titles; "Change PIN" present; "Staff access" absent.
  - `a menu device sees Menu items and Combos`: role device, modules ["menu"] → links "Menu items", "Combos" only.
  - `marks the current page`: pathname "/orders" → the Orders link has `aria-current="page"`.
  - `on a phone the menu opens from the right and closes on a tap`: wide false → top bar shows `pageTitle` ("Orders"); click "Open menu"; `document.querySelector('[data-vaul-drawer-direction="right"]')` not null; click the "Orders" link (current page) → drawer content gone.
  - `the forced PIN change opens without a tap`: role staff, mustChangePin true → text "change pin forced=true".

- [ ] **Step 2: Run** `npx vitest run src/components/shell` — Expected: FAIL, `../AppShell` not found.
- [ ] **Step 3: Implement** `SidebarNav.jsx` and `AppShell.jsx` per Interfaces; switch `App.jsx`; delete `Sidebar.jsx` (its night toggle goes with it, Task 3 adds the new one).
- [ ] **Step 4: Run** `npx vitest run src/components/shell && npm run lint` — Expected: PASS, no lint errors, `grep -rn "components/Sidebar" src` prints nothing.
- [ ] **Step 5: Commit** `feat(shell): app shell with right drawer and fixed sidebar`

### Task 3: Night menu switch moves to Menu items

**Files:**
- Create: `src/components/menu/NightMenuSwitch.jsx`
- Modify: `src/pages/RegularMenu.jsx` (render the switch under the `PageHeader`), `src/components/orders/NewOrderTab.jsx` (delete `toggleNightMode` at 152–160 and the button at ~533–543; keep the night filter at 205–247)
- Test: `src/components/menu/__tests__/NightMenuSwitch.test.jsx`

**Interfaces:**
- Consumes: `useOrderStore` with `isNightMode` and `toggleNightMode()` (already in `src/stores/orderStore.js:104-121`).
- Produces: `NightMenuSwitch()`: a `<label>` row with the lucide `Moon` icon, the text "Night menu", a muted line "Only night items show in POS on this phone", and an `<input type="checkbox" role="switch" className="toggle toggle-primary">` bound to `isNightMode` that calls `toggleNightMode`.

- [ ] **Step 1: Write the failing tests**
  - `shows the phone's night menu state`: `useOrderStore.setState({ isNightMode: true })` → `getByRole("switch", { name: /night menu/i }).checked` is true.
  - `switching changes the store`: start false, click the switch → `useOrderStore.getState().isNightMode` is true.
- [ ] **Step 2: Run** `npx vitest run src/components/menu` — Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the switch, add it to `RegularMenu.jsx`, remove the toggle from `NewOrderTab.jsx`.
- [ ] **Step 4: Run** `npx vitest run src/components/menu && npm run lint && grep -rnE "🌙|☀️" src` — Expected: PASS, lint clean, grep prints nothing.
- [ ] **Step 5: Commit** `feat(menu): night menu switch lives in Menu items`

### Task 4: Remembered username and PinPad

**Files:**
- Create: `src/utils/lastUsername.js`, `src/components/login/PinPad.jsx`
- Test: `src/utils/__tests__/lastUsername.test.js`, `src/components/login/__tests__/PinPad.test.jsx`

**Interfaces:**
- Produces:
  - `getLastUsername() -> string`, `rememberUsername(name: string) -> void`, `forgetUsername() -> void`. Key `"shal:last-username"`. Each wraps localStorage in try/catch (a blocked store reads as `""` and writes do nothing).
  - `PinPad({ length = 6, onComplete: (pin: string) => void, disabled: boolean, error: string, onAdmin: () => void })`: six dots (`role="img"`, `aria-label="{n} of 6 digits entered"`), the error text in `text-base-content` under them, and a 3×4 grid of `<button type="button">` 1–9, "Admin", 0, Backspace (`aria-label="Delete"`, lucide `Delete` icon). No `<input>` anywhere, so no system keyboard. A `keydown` listener on `window` accepts `0`–`9` and `Backspace`. On the 6th digit it calls `onComplete(pin)` once. While `disabled`, taps and keys do nothing. When `error` changes to a non-empty value, the dots clear and the row shakes (`animate-shake`, a 300ms keyframe added to `src/index.css`, off under `prefers-reduced-motion`). Keypad wrapper pads `pb-[env(safe-area-inset-bottom)]`.

- [ ] **Step 1: Write the failing tests**
  - lastUsername: `remembers and forgets`; `reads "" and does not throw when storage throws` (stub `Storage.prototype.getItem`/`setItem` to throw).
  - PinPad (jsdom): `has no text input` (`container.querySelector("input")` null); `taps fill the dots and the 6th submits once` (tap 1,2,3,4,5,6 then 7 → `onComplete` called once with "123456"); `hardware digits and Backspace work, letters do not` (`fireEvent.keyDown(window, { key: "1" })`, then "a", "2", "Backspace", "3" → label "2 of 6 digits entered"); `does nothing while disabled`; `an error clears the dots` (rerender with `error="Wrong PIN"` → label "0 of 6", text "Wrong PIN" shown); `Admin calls onAdmin`.
- [ ] **Step 2: Run** `npx vitest run src/utils/__tests__/lastUsername.test.js src/components/login` — Expected: FAIL, modules not found.
- [ ] **Step 3: Implement** both files and the `shake` keyframe.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(login): PIN keypad and remembered username`

### Task 5: Login page, keypad below 1024px and card above

**Files:**
- Create: `src/components/login/LoginKeypad.jsx`, `src/components/login/LoginForm.jsx`
- Modify: `src/pages/Login.jsx` (becomes the width switch plus the shared submit)
- Test: `src/pages/__tests__/Login.test.jsx`

**Interfaces:**
- Consumes: `PinPad`, `getLastUsername`/`rememberUsername`/`forgetUsername` (Task 4); `DESKTOP`; `useAuth().signIn/signInWithPin`; `roleOf`, `homePathFor`; `Button`, `Field` from `src/components/ui`.
- Produces:
  - `Login()`: owns `submitPin(username, pin)` and `submitEmail(email, password)`. Both set `loading`, call today's functions, on error set `error = error.message` and stop loading, on success call `rememberUsername(username)` (PIN only) and navigate to `homePathFor`. Renders `LoginForm` at `DESKTOP`, otherwise `LoginKeypad`. No background photo or glass card; page background `bg-base-200`.
  - `LoginKeypad({ submitPin, submitEmail, loading, error })`: step "name" when no remembered username (Username field with `autoCapitalize="none"`, a Next button, enabled when the trimmed name is not empty), else step "pin": a card with the name and a "Not you?" link (calls `forgetUsername`, returns to step "name"), at least 32px gap, then `PinPad` with `onComplete={(pin) => submitPin(name, pin)}`, `disabled={loading}`, `error`. "Admin" on the keypad switches to email mode: Email and Password fields with a Sign in button and a "Back to PIN" link.
  - `LoginForm({ submitPin, submitEmail, loading, error })`: a white card (`bg-base-100 shadow-raised`), logo and "Shal Phyoke"; PIN mode with Username and PIN (`type="password" inputMode="numeric" maxLength={6}`) fields and Sign in; the link "Admin? Sign in with email" swaps to Email and Password, and "Staff? Sign in with username and PIN" swaps back. The error shows above the button in `text-base-content` with an `AlertCircle` icon, never `alert-error`.

- [ ] **Step 1: Write the failing tests.** Mock `useAuth`, `useNavigate` (spy), and `window.matchMedia`; clear localStorage in `afterEach`.
  - `phone, first time: username, Next, keypad`: type "Mya " → Next → keypad visible, "Mya" shown; no PIN `<input>` on screen.
  - `phone: the 6th digit signs in and remembers the name`: `signInWithPin` resolves `{ data: { user: { app_metadata: { role: "staff" } } }, error: null }` → called once with `("mya", "123456")`; navigate called with `{ to: "/orders" }`; `getLastUsername()` is "mya".
  - `phone: a wrong PIN clears the dots and shows the message`: resolves `{ data: null, error: { message: "Wrong username or PIN" } }` → text shown, label "0 of 6 digits entered", the message's element has no `text-error` class.
  - `phone: a remembered name skips straight to the keypad, Not you? forgets it`: preset "mya" → keypad shown; click "Not you?" → Username field shown, `getLastUsername()` is "".
  - `phone: Admin switches to email`: click Admin → Email field shown; submit calls `signIn("a@b.c", "pw")`.
  - `desktop: card with Username and PIN, and the email link`: wide true → fields "Username", "PIN"; click "Admin? Sign in with email" → "Email", "Password".
- [ ] **Step 2: Run** `npx vitest run src/pages/__tests__/Login.test.jsx` — Expected: FAIL.
- [ ] **Step 3: Implement** the three files.
- [ ] **Step 4: Run** `npm run lint && npm test` — Expected: all green.
- [ ] **Step 5: Commit** `feat(login): keypad login on phones, card login on desktop`

### Task 6: Docs

**Files:** `docs/overhaul/LOG.md`, `docs/overhaul/CONVERSATION.md`, `docs/overhaul/2026-12-05-codebase-map.md`

- [ ] **Step 1:** LOG entry for the build; CONVERSATION entry for the brainstorm and build; codebase map: `src/components/shell/` (nav.js, SidebarNav, AppShell), `src/components/login/`, `NightMenuSwitch`, `Sidebar.jsx` removed, `DESKTOP` breakpoint.
- [ ] **Step 2: Run** `npm run lint && npm test` — Expected: green.
- [ ] **Step 3: Commit** `docs: app shell build log and map`
