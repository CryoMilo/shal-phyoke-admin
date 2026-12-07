# Phase 4 UI foundations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `shal` DaisyUI theme and a small set of shared components (sheet, buttons, fields, list rows, money, skeleton, error state, date picker, toasts) that projects 3–4 build every screen from.

**Architecture:** The theme lives in `src/index.css` and restyles the whole app at once. Components live in `src/components/ui/`, thin wrappers over DaisyUI classes; `Sheet` uses `vaul` below 768 px and a centred panel above. One `DatePicker` replaces the two old pickers at their five call sites. A hidden `/ui-preview` page shows everything for a manual phone check.

**Tech Stack:** React 19, Vite 7, Tailwind 4, DaisyUI 5, vaul 1.1.x (new, peer React ^19), date-fns 4, lucide-react, react-toastify 11, vitest 5 + @testing-library/react + jsdom.

**Spec:** `docs/overhaul/phase4-ui-foundations-design.md` (approved 2026-12-07).

## Global Constraints

- Frontend only: no database, migration, print-bridge or `print_jobs` change.
- Theme values exactly as the spec's table: primary `#f5c518`, primary-content `#2b1f00`, base-100 `#ffffff`, base-200 `#f5f5f7`, base-300 `#e3e3e8`, base-content `#1d1d1f`, neutral `#1d1d1f`, success `#1a7f3c`, error `#e5484d`, warning `#7a5a00`, muted text `#86868b`.
- Radius: fields/buttons 12 px, cards/sheets 14 px (sheet top 20 px), small controls 10 px. Shadows: only `card`, `raised`, `overlay` as in the spec. DaisyUI `--depth` 0, `--noise` 0.
- Button heights: md 48 px, sm 36 px. Inputs 46 px. ChoiceTile ≥ 44 px. ListRow ≥ 56 px.
- Motion ≤ 300 ms; press `scale(.97)` 120 ms; everything off under `prefers-reduced-motion`.
- Fixed/portalled UI adds its own `env(safe-area-inset-*)` (sheet footer: `calc(16px + env(safe-area-inset-bottom))`).
- Dates are Bangkok dates (`toBangkokDateString` in `src/utils/dateUtils`).
- Night **menu** stays (`isNightMode` in `orderStore`, the filter in `NewOrderTab`, both 🌙 switches). Only the `dim` theme goes.
- Component tests start with `// @vitest-environment jsdom` (vitest default env is node).
- Gate every task on `npm run lint && npm test`; final task adds `npm run build`. No browser/Playwright checks (Damian checks by hand). Never Fable.
- PR into `develop` only.

## Review Focus

1. Sheet with the on-screen keyboard open on Android (a MoneyInput inside): the footer buttons stay visible above the keyboard. Manual check only; noted on the preview page (Task 9).
2. Sheet whose content is taller than the screen: body scrolls, title and footer stay put. Test in Task 5.
3. DatePicker on a device whose clock is not Bangkok, near midnight: "today" and steps follow the Bangkok date. Test in Task 7.
4. DatePicker month mode from 31 January: next month is February, not March. Test in Task 7.
5. Money with null, undefined, negative (refund) and fractional values. Test in Task 2.

---

### Task 1: The `shal` theme, dark theme removed

**Files:**
- Modify: `src/index.css` (plugin block, root font, motion/shadow variables)
- Modify: `index.html` (`data-theme="shal"`), `src/App.jsx:20-27` (remove the theme effect and its `isNightMode` read)
- Modify: `src/components/Sidebar.jsx:188-210`, `src/components/orders/NewOrderTab.jsx:533-545` (night switch styling only)
- Test: `src/__tests__/theme.test.js`

**Interfaces:**
- Produces: CSS variables `--shadow-card`, `--shadow-raised`, `--shadow-overlay`, `--ease-press` and utility classes `.shadow-card`, `.shadow-raised`, `.shadow-overlay`, `.press` (active scale .97, 120 ms, none under reduced motion). Later tasks use these class names.

- [ ] **Step 1: Write the failing test** (reads `src/index.css` and `index.html` as text with `fs`)

```js
it("ships only the shal theme, as the default", () => {
	expect(css).toMatch(/@plugin "daisyui\/theme"\s*{[^}]*name:\s*"shal"[^}]*default:\s*true/s);
	expect(css).not.toMatch(/\bdim\b/);
	expect(css).toContain("--color-primary: #f5c518");
	expect(html).toContain('data-theme="shal"');
});
it("defines the three shadows and the press feedback", () => {
	for (const v of ["--shadow-card", "--shadow-raised", "--shadow-overlay"]) expect(css).toContain(v);
	expect(css).toMatch(/prefers-reduced-motion/);
});
```

- [ ] **Step 2: Run it** — `npx vitest run src/__tests__/theme.test.js` → FAIL (`dim` present, no `shal`).
- [ ] **Step 3: Implement.** `@plugin "daisyui" { themes: false; }` plus `@plugin "daisyui/theme" { name: "shal"; default: true; color-scheme: light; … }` with the Global Constraints' colours (hex is accepted; oklch is the builder's choice), radii, `--depth: 0; --noise: 0`. Root font stack from the spec. Remove the `App.jsx` effect that sets `dim`/`bumblebee`. The two 🌙 buttons keep their behaviour; replace the slate/indigo "on" classes with `bg-primary/15 text-base-content ring-1 ring-primary` and the "off" classes with `btn-ghost`.
- [ ] **Step 4: Run** — `npm run lint && npm test` → PASS.
- [ ] **Step 5: Commit** — `feat(ui): shal theme; dark theme removed, night menu kept`.

### Task 2: Money and Badge

**Files:**
- Create: `src/utils/money.js`, `src/components/ui/Money.jsx`, `src/components/ui/Badge.jsx`
- Test: `src/utils/__tests__/money.test.js`, `src/components/ui/__tests__/Badge.test.jsx`

**Interfaces:**
- Produces: `formatBaht(value: number|string|null|undefined) -> string`; `<Money value className? />` (renders `formatBaht`, `tabular-nums`); `<Badge tone="warning"|"success"|"neutral"|"error">children</Badge>`.

- [ ] **Step 1: Failing tests**

```js
expect(formatBaht(385)).toBe("฿385");
expect(formatBaht(385.5)).toBe("฿385.50");
expect(formatBaht(1234)).toBe("฿1,234");
expect(formatBaht("65")).toBe("฿65");
expect(formatBaht(-120)).toBe("-฿120");
expect(formatBaht(null)).toBe("฿0");
expect(formatBaht(undefined)).toBe("฿0");
expect(formatBaht(0.1 + 0.2)).toBe("฿0.30");
// Badge: render(<Badge tone="success">Paid</Badge>) → text "Paid", class contains "badge"
```

- [ ] **Step 2: Run** → FAIL (module missing).
- [ ] **Step 3: Implement** with `Intl.NumberFormat("en-US")`; whole numbers (after rounding to 2 dp) show no decimals, others exactly two. Badge tones map to the soft tints from the kit (warning `#fff7d6`/`#7a5a00`, success `#e9f8ee`/`#1a7f3c`, neutral `base-200`/muted, error `#fff0ef`/`#c4291c`).
- [ ] **Step 4: Run** `npm run lint && npm test` → PASS.
- [ ] **Step 5: Commit** — `feat(ui): Money and Badge`.

### Task 3: Button, Segmented, ChoiceTile, ListRow

**Files:**
- Create: `src/components/ui/Button.jsx`, `Segmented.jsx`, `ChoiceTile.jsx`, `ListRow.jsx`
- Test: `src/components/ui/__tests__/controls.test.jsx`

**Interfaces:**
- Consumes: `Badge`, `.press`.
- Produces:
  - `<Button variant="primary"|"secondary"|"danger"|"outline"|"ghost" size="md"|"sm" loading? block? type="button" {...rest}>` (default variant primary, size md, type "button").
  - `<Segmented options={[{value,label}]} value onChange(value) />` — `role="radiogroup"`, each option `role="radio"` + `aria-checked`.
  - `<ChoiceTile selected onToggle(!selected) children />` — `aria-pressed`.
  - `<ListRow title subtitle? value? badge? onClick? />` — renders a `<button>` when `onClick`, else a `<div>`; chevron only with `onClick`.

- [ ] **Step 1: Failing tests**

```js
it("a loading button is disabled and can't be tapped twice", …); // onClick not called, disabled attr set
it("Segmented reports the tapped option", …); // click "Takeaway" → onChange("takeaway"); aria-checked on value
it("ChoiceTile toggles", …); // selected=false, click → onToggle(true); aria-pressed="false"
it("ListRow is a button only when it has onClick", …); // getByRole("button") present / absent
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** on DaisyUI `btn` (`btn-primary`, etc.), heights from Global Constraints, `.press` on all four.
- [ ] **Step 4: Run** `npm run lint && npm test` → PASS.
- [ ] **Step 5: Commit** — `feat(ui): Button, Segmented, ChoiceTile, ListRow`.

### Task 4: Field and MoneyInput

**Files:**
- Create: `src/components/ui/Field.jsx` (exports `Field`, `MoneyInput`)
- Test: `src/components/ui/__tests__/Field.test.jsx`

**Interfaces:**
- Produces: `<Field label hint? error? id? children? {...inputProps} ref>` — with no `children` it renders an `<input>` and forwards `ref` and props to it (works with `{...register("name")}`); with `children` it renders them as the control (for selects, DatePicker field variant). `<MoneyInput {...Field props} />` — `฿` prefix, `inputMode="decimal"`.

- [ ] **Step 1: Failing tests**

```js
it("shows the error and links it to the input", …); // error="Enter a full phone number" → input aria-invalid="true", aria-describedby → element with that text
it("forwards react-hook-form's ref and onChange", …); // useForm in a probe; type "Mohinga"; getValues("name") === "Mohinga"
it("MoneyInput opens the number pad", …); // input inputMode "decimal", "฿" visible
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with `useId()` for ids, `forwardRef`, 46 px input, yellow focus ring (`focus:ring-3 ring-primary/25 border-primary`), red border on error.
- [ ] **Step 4: Run** `npm run lint && npm test` → PASS.
- [ ] **Step 5: Commit** — `feat(ui): Field and MoneyInput`.

### Task 5: Sheet

**Files:**
- Modify: `package.json` (`npm i vaul@^1.1.2`)
- Create: `src/hooks/useMediaQuery.js`, `src/components/ui/Sheet.jsx`
- Test: `src/hooks/__tests__/useMediaQuery.test.js`, `src/components/ui/__tests__/Sheet.test.jsx`

**Interfaces:**
- Produces: `useMediaQuery(query: string) -> boolean` (`matchMedia`, updates on change; false when `matchMedia` is missing). `WIDE = "(min-width: 768px)"` exported from `Sheet.jsx`. `<Sheet open onOpenChange(bool) title description? footer? children />`.

- [ ] **Step 1: Failing tests** (stub `window.matchMedia` per test to narrow/wide)

```js
it("on a phone it is a bottom drawer with a grab handle", …); // narrow: title visible, element with [data-vaul-drawer] present
it("on a wide screen it is a centred panel", …); // wide: role="dialog", no [data-vaul-drawer]
it("Escape asks to close", …); // fireEvent.keyDown(Escape) → onOpenChange(false)
it("long content scrolls while title and footer stay", …); // body wrapper has overflow-y-auto; footer is outside it
it("the footer clears the home bar", …); // footer style/class contains "safe-area-inset-bottom"
it("useMediaQuery follows the screen", …); // fires change listener → re-renders true
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Narrow: `Drawer.Root open onOpenChange repositionInputs` → `Drawer.Portal` → overlay (`bg-black/30`) + `Drawer.Content` (rounded-t-[20px], `max-h-[90dvh]`, flex column, `shadow-overlay`) with `Drawer.Handle`, `Drawer.Title`, optional `Drawer.Description`, scrolling body, footer. Wide: a portalled `role="dialog" aria-modal` panel, `max-w-[480px]`, centred, same three parts, fades 200 ms, closes on Escape and backdrop tap. If vaul needs `ResizeObserver`/`matchMedia` in jsdom, stub them in the test file only.
- [ ] **Step 4: Run** `npm run lint && npm test` → PASS.
- [ ] **Step 5: Commit** — `feat(ui): Sheet (vaul on phones, centred panel on wide screens)`.

### Task 6: Skeleton and ErrorState

**Files:**
- Create: `src/components/ui/Skeleton.jsx`, `src/components/ui/ErrorState.jsx`
- Modify: `src/components/common/Loading.jsx` (theme look only)
- Test: `src/components/ui/__tests__/ErrorState.test.jsx`

**Interfaces:**
- Produces: `<Skeleton lines={3} />` and `<SkeletonRows count={4} />` (ListRow-sized, `aria-busy`); `<ErrorState title="Couldn't load orders" message? onRetry />` with default message "Check the connection and try again." and a secondary sm Button "Try again".

- [ ] **Step 1: Failing test** — "Try again" click calls `onRetry` once; title text visible; `SkeletonRows count={4}` renders 4 rows.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** on DaisyUI `skeleton`.
- [ ] **Step 4: Run** `npm run lint && npm test` → PASS.
- [ ] **Step 5: Commit** — `feat(ui): Skeleton and ErrorState`.

### Task 7: DatePicker, old pickers replaced

**Files:**
- Create: `src/components/ui/DatePicker.jsx`
- Modify: `src/components/orders/OrderHistoryTab.jsx:84`, `src/pages/DailyExpenses.jsx:210`, `src/pages/Dashboard.jsx:211`, `src/components/employees/AbsenceTab.jsx:75,183`, `src/components/employees/EmployeeTab.jsx:314`
- Delete: `src/components/common/BangkokDatePicker.jsx`, `src/components/common/ShalPhyokeDatePicker.jsx`
- Test: `src/components/ui/__tests__/DatePicker.test.jsx`

**Interfaces:**
- Consumes: `Sheet`, `Field`, `toBangkokDateString`.
- Produces: `<DatePicker value: Date onChange(Date) mode="date"|"month" variant="stepper"|"field" minDate? maxDate? label? />`. `onChange` gets a Date at 12:00 local of the chosen Bangkok day (month mode: the 1st), so callers' existing `format(date, …)` keeps working.
- Call sites: stepper — OrderHistoryTab, DailyExpenses, Dashboard (`maxDate={today}`), AbsenceTab month (`mode="month"`); field — AbsenceTab absence date, EmployeeTab hire date. History and Daily Expenses keep today's `maxDate` default of "today".

- [ ] **Step 1: Failing tests**

```js
it("won't step past maxDate", …); // value = maxDate → "next day" button disabled; click → onChange not called
it("steps back one Bangkok day", …); // value 2026-12-07 → prev → toBangkokDateString(arg) === "2026-12-06"
it("today follows Bangkok, not the phone's clock", …); // vi.setSystemTime("2026-12-06T23:30:00Z") (06:30 on the 7th in Bangkok); default maxDate → label shows 7 Dec
it("month mode from 31 January goes to February", …); // value 2027-01-31, mode month → next → month 1 (Feb), year 2027
it("the field variant opens its calendar inline, not as a second pop-up", …); // click field → grid of days visible, no role="dialog"
it("tapping a day picks it and closes the calendar", …); // click "15" → onChange(date with day 15), grid gone
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with date-fns (`addDays`, `addMonths`, `startOfMonth`, `eachDayOfInterval`, `startOfWeek` Monday). Stepper: `‹ label ›` with 44 px arrow buttons; tapping the label opens the calendar in `Sheet`. Field: `Field` look, calendar renders inline below. Days outside min/max are disabled. Then swap the six call sites, keeping their value conversions, and delete the two old files.
- [ ] **Step 4: Run** `npm run lint && npm test` → PASS; `grep -rE "BangkokDatePicker|ShalPhyokeDatePicker" src` → no output.
- [ ] **Step 5: Commit** — `feat(ui): one DatePicker replaces both old pickers`.

### Task 8: Toasts

**Files:**
- Modify: `src/components/common/ToastContainer.jsx`, `src/index.css` (toast overrides)

**Interfaces:**
- Consumes: `useMediaQuery`, `WIDE`. `showToast` API unchanged.

- [ ] **Step 1:** Set `position` to `"top-right"` when wide, else `"top-center"`; `autoClose={3000}`, `hideProgressBar`, `closeOnClick`, `draggable`, `newestOnTop`, `theme="dark"`, no `pauseOnFocusLoss`. In `index.css` override `.Toastify__toast` to `neutral` background, 14 px radius, `--shadow-overlay`, 14 px text, and `.Toastify__toast-container--top-center` to `top: calc(8px + env(safe-area-inset-top))`. Config only, no test (trivial).
- [ ] **Step 2: Run** `npm run lint && npm test` → PASS.
- [ ] **Step 3: Commit** — `feat(ui): toasts in the new style`.

### Task 9: Preview page, docs

**Files:**
- Create: `src/pages/UiPreview.jsx`
- Modify: `src/router.jsx` (route `/ui-preview`, `<ProtectedRoute requiredRole="admin">`, not in the sidebar)
- Modify: `docs/overhaul/2026-12-05-codebase-map.md` (a "UI kit" section), `docs/overhaul/LOG.md`, `docs/overhaul/CONVERSATION.md`
- Test: `src/__tests__/router.test.js`

**Interfaces:**
- Consumes: every component above.

- [ ] **Step 1: Failing test** — the router's route tree has a route with path `/ui-preview`; its component renders `ProtectedRoute` with `requiredRole="admin"` (mock `ProtectedRoute` to record props).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the page: each component in each state (buttons incl. loading, tiles, fields incl. error, MoneyInput, Segmented, ListRows with badges, Skeleton, ErrorState, both DatePicker variants, toast buttons) and a "Take payment" button opening the mockup's sheet (amount, Cash/QR switcher, MoneyInput "Received", change, Cancel/Paid). A note on the page: "Check on a phone: open the payment sheet, tap Received, the Paid button must stay above the keyboard."
- [ ] **Step 4: Run** `npm run lint && npm test && npm run build` → PASS.
- [ ] **Step 5: Commit** — `feat(ui): /ui-preview page; docs`.
