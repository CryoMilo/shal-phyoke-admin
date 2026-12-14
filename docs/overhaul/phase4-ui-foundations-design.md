# Phase 4 project 2: UI foundations — design

Status: approved by Damian (2026-12-07). Branch `feat/phase4-ui-foundations` from `develop`.

## Why

Damian: the app reads as AI-generated — odd button layouts, tables where they aren't needed, mismatched cards, corners too round. He wants it to look like a professional shop tool with taste: **clean and minimal like macOS, not glass**, consistent shadows, smooth animation. The daily device is a phone (staff on Android, Damian on iPhone).

This project builds the theme and the shared pieces. Projects 3 (sidebar, login) and 4 (page redesigns, POS order screen first) apply them screen by screen.

## Decided with Damian

- **Direction "calm layout, yellow actions"** (picked from two mockups): white, soft grey and near-black everywhere; Bumblebee yellow only for actions — the main button, selected choices, the focused field. Reference: a macOS/iOS confirm sheet (big amount, grouped grey rows, Cancel + primary button).
- **Bumblebee only; the night menu stays** (Damian, 2026-12-07). The 🌙 switch today does two things: the `dim` theme and a night menu (the POS shows only items and combos tagged `night`). Only the theme goes; the switch becomes a menu filter only.
- **Pop-ups on phones are bottom sheets** that slide up, with a grab handle to swipe down, responsive to every phone size, never under the iPhone home bar or Android's navigation buttons. Never a sheet on top of a sheet.
- **Building blocks agreed from the kit mockup:** 48 px buttons (primary yellow, secondary grey, danger soft red, outline), choice tiles for extras/notes, form fields with a yellow focus ring and inline error, the Dine in / Takeaway / Delivery switcher, list rows instead of tables, skeleton loading, an inline "couldn't load" state with Try again, dark short toasts.
- **Proposals Damian agreed to:** wider screens (tablet/desktop) show the same sheet as a centred panel; the phone's system font (SF on iPhone, Roboto on Android) plus Myanmar Moe; moderate corners around 12 px.
- **Approach A** (below).
- **Revision (Damian, 2026-12-07, after the first build):** match his POS reference screenshot: warm cream page, white cards, yellow actions and selected segments, brown for selected categories and totals, teal for table/info accents. **No red text anywhere** (danger and error use a pink tint with dark text, or deep rust). **No coloured dots inside buttons.** Myanmar Moe font removed. Smaller, varied corners instead of 12 px everywhere.

## Approaches

- **A. Keep DaisyUI 5; a custom "shal" theme; our own small component set; `vaul` for sheets; restyle react-toastify.** Chosen. Builds on what every screen already uses; `vaul` (~10 KB) gives swipe-to-close, the spring and keyboard/safe-area handling that are fiddly on Android.
- B. Same, but a hand-built sheet. One dependency fewer; swipe, spring and keyboard handling would be ours to debug.
- C. Replace DaisyUI with shadcn/Radix. Most control; rewrites every screen's classes for little visible gain.

## Goals

1. A DaisyUI theme `shal` (based on Bumblebee) that changes the whole app at once: colours, corners, one shadow scale, motion.
2. Components in `src/components/ui/`: `Button`, `Sheet`, `Field` (+ `MoneyInput`), `Segmented`, `ChoiceTile`, `ListRow`, `Badge`, `Money`, `Skeleton`, `ErrorState`, `DatePicker`.
3. Toasts restyled to the agreed look.
4. One date picker replaces `BangkokDatePicker` and `ShalPhyokeDatePicker` at all five call sites.
5. A hidden preview page to try every component on a phone.

## Non-goals (later projects)

- Converting the 29 pop-up files to `Sheet`, tables to `ListRow`, or redesigning any page (projects 3 and 4).
- Sidebar and login (project 3).
- The 122 toast calls: which ones stay is decided page by page in project 4.
- Any database or print-bridge change. This project is frontend-only.

## Anti-goals

- Glass, blur, gradients or glow as decoration.
- A different shadow, radius or button height per screen.
- Animation that slows staff down: nothing over 300 ms; respect `prefers-reduced-motion`.
- Anything that sits under the iPhone home bar or Android's buttons.

## Constraints

- Tailwind 4 + DaisyUI 5 (theme in `src/index.css` via `@plugin "daisyui/theme"`), React 19, Vite 7, lucide-react, date-fns, react-hook-form + zod (installed).
- `index.html` already has `viewport-fit=cover`; `body` pads by `env(safe-area-inset-*)`. Fixed and portalled elements (sheets, toasts) do not inherit that padding and must add their own insets.
- Dates are Bangkok dates (`toBangkokDateString` in `src/utils/dateUtils`).
- Tests: vitest (+ jsdom per file). No browser or Playwright checks; Damian checks by hand on his iPhone and a staff Android.
- PRs into `develop` only; nothing to `main` or production until Damian says so.

## The theme

One theme, `shal`, defined in `src/index.css`; `index.html` and `App.jsx` set `data-theme="shal"`.

| Token | Value | Used for |
|---|---|---|
| primary | `#f2c12e` | main button, selected segment, focus ring |
| primary-content | `#3b2a05` | text on yellow |
| base-100 | `#fffdf9` | cards, sheets |
| base-200 | `#f3eee6` | warm cream page background, segmented track |
| base-300 | `#e8e0d4` | borders, dividers, secondary button |
| base-content | `#2b2118` | text (warm near-black) |
| secondary | `#a4521c` | brown: selected category, totals, field error text |
| accent / info | `#2c8073` | teal: table row, night-menu outline |
| neutral | `#2b2118` | toasts |
| success / warning / error | `#3b7d3e` / `#b8661d` / `#8f3d1e` (deep rust, not red) | badges, tints, borders |
| muted text | `#8b7f71` | captions, subtitles |

- **Radius:** buttons and fields 8 px; chips, badges, segments and calendar days 6 px; cards and the wide panel 12 px; phone sheet top corners 16 px. DaisyUI `--radius-field`, `--radius-box`, `--radius-selector`.
- **Shadow** (three steps only, as CSS variables): `card` `0 1px 2px rgb(0 0 0/.05), 0 4px 14px rgb(0 0 0/.05)`; `raised` (segmented active, tiles) `0 1px 3px rgb(0 0 0/.10)`; `overlay` (sheets, toasts) `0 -8px 30px rgb(0 0 0/.12)` / `0 8px 24px rgb(0 0 0/.18)`. DaisyUI `--depth` 0 and `--noise` 0.
- **Font:** `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif` (Myanmar Moe removed, 2026-12-07; Burmese uses the phone's own font). Amounts use `tabular-nums`.
- **Motion:** press `scale(.97)` over 120 ms; fades 200 ms; sheets use `vaul`'s spring. All motion off under `prefers-reduced-motion`.
- **Dark theme removed, night menu kept:** `dim` leaves the plugin list and the theme effect in `App.jsx` goes, so the app is always `shal`. `isNightMode` in `orderStore`, the night filter in `NewOrderTab.jsx` and both 🌙 switches (POS and `Sidebar.jsx`) stay and only filter the menu. The switches lose their dark slate/indigo styling and take the theme's look (selected = yellow tint); where they live is decided in projects 3–4.

## Components (`src/components/ui/`)

- **Button** — `variant`: primary | secondary | danger | outline | ghost; `size`: md (48 px) | sm (36 px); `loading` (spinner, disabled); `block`. Thin wrapper over DaisyUI `btn` with the theme.
- **Sheet** — `open`, `onOpenChange`, `title`, `description`, `children`, `footer` (action buttons). Below 768 px: `vaul` bottom drawer with grab handle, swipe-to-close, backdrop, max height ~90 dvh with scrolling content, footer padded by `calc(16px + env(safe-area-inset-bottom))`, keyboard pushes the content up. From 768 px: centred panel (max-width 480 px) with the same title/body/footer. **One sheet at a time:** a multi-step flow switches the sheet's content (`step` state inside the caller), it never opens a second sheet.
- **Field** — label, the control, hint, error message; works with react-hook-form (`{...register()}` / `forwardRef`). 46 px input, 12 px radius, yellow focus ring, red border + message on error. **MoneyInput**: `฿` prefix, `inputMode="decimal"`.
- **Segmented** — 2–4 options, one selected (the Dine in / Takeaway / Delivery switcher).
- **ChoiceTile** — toggle tile for extras and notes, at least 44 px tall, ✓ and yellow outline when on.
- **ListRow** — title + subtitle on the left, value + `Badge` on the right, optional chevron/`onClick`, at least 56 px tall. Replaces tables in projects 3–4.
- **Badge** — `tone`: warning | success | neutral | error, soft tint.
- **Money** — `฿` + thousands separators; whole baht shows no decimals, otherwise two.
- **Skeleton** — lines/rows using DaisyUI `skeleton`, sized like the content they stand for.
- **ErrorState** — title, one line, Try again (calls the query's `refetch`). Used where a TanStack query has `isError` and no data.
- **DatePicker** — one component for both old pickers; `mode` date | month; `minDate`/`maxDate`; Bangkok dates. Two looks: `variant="stepper"` (page bars such as History, Daily Expenses, Dashboard, the absence month): `‹ date ›`, tapping the date opens the calendar in a `Sheet`; `variant="field"` (inside forms: hire date, absence date): looks like a `Field`, no arrows, and the calendar opens **inline** below it, so a form already in a pop-up or sheet never opens a second one (Claude's call, from the builder check). Replaces the old pickers in `OrderHistoryTab`, `DailyExpenses`, `AbsenceTab`, `EmployeeTab`, `Dashboard`; the old files are deleted.

## Toasts

`src/components/common/ToastContainer.jsx` restyled: dark (`neutral`), 14 px radius, `overlay` shadow, icon dot (green ✓ / red !), top-centre on phones (below `safe-area-inset-top`), top-right on wide screens, 3 s, no progress bar, swipe to dismiss. `showToast` keeps its API.

## Preview page

`/ui-preview`, admin-only, not in the sidebar: every component in every state, plus a sample "Take payment" sheet like the agreed mockup. Damian uses it to check on his iPhone and a staff Android.

## Testing

Vitest, jsdom per file: `Money` formatting; `Sheet` renders title/footer and closes on `onOpenChange(false)`; `Field` shows the error message and links it with `aria-describedby`; `DatePicker` won't step past `maxDate` and gives Bangkok dates; `ErrorState` calls retry. Lint, test and build green. Manual phone check by Damian.

## Left to the builder

- Exact DaisyUI variable names and oklch conversions of the hex values.
- Whether `Sheet` switches at 768 px with `matchMedia` or a CSS-only approach.
- Component file layout inside `src/components/ui/` and the preview page's arrangement.
- Restyling `Loading.jsx` (4 users) with the theme, or replacing it with `Skeleton` where it is a list.
