---
name: "Shal Phyoke Admin"
description: "Burmese restaurant POS and operations admin built on DaisyUI Bumblebee"
colors:
  bumblebee-gold: "oklch(85% 0.199 91.936)"
  espresso-ink: "oklch(42% 0.095 57.708)"
  burnt-amber: "oklch(75% 0.183 55.934)"
  roasted-sienna: "oklch(40% 0.123 38.172)"
  stark-black: "oklch(0% 0 0)"
  pure-white: "oklch(100% 0 0)"
  warm-alabaster: "oklch(97% 0 0)"
  stone-divider: "oklch(92% 0 0)"
  charcoal-body: "oklch(20% 0 0)"
  warm-slate: "oklch(37% 0.01 67.558)"
  cerulean-info: "oklch(74% 0.16 232.661)"
  emerald-success: "oklch(76% 0.177 163.223)"
  saffron-warning: "oklch(82% 0.189 84.429)"
  crimson-error: "oklch(70% 0.191 22.216)"
typography:
  display:
    fontFamily: "system-ui, Avenir, Helvetica, Arial, sans-serif"
    fontSize: "clamp(1.5rem, 4vw, 2rem)"
    fontWeight: 700
    lineHeight: 1.1
  headline:
    fontFamily: "system-ui, Avenir, Helvetica, Arial, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "system-ui, Avenir, Helvetica, Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "system-ui, Avenir, Helvetica, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, Avenir, Helvetica, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.05em"
  myanmar-display:
    fontFamily: "Myanmar Moe, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.4
rounded:
  field: "0.5rem"
  box: "1rem"
  selector: "1rem"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.bumblebee-gold}"
    textColor: "{colors.espresso-ink}"
    rounded: "{rounded.field}"
    padding: "0 16px"
    height: "40px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.charcoal-body}"
    rounded: "{rounded.field}"
    padding: "0 12px"
    height: "32px"
  card-surface:
    backgroundColor: "{colors.warm-alabaster}"
    textColor: "{colors.charcoal-body}"
    rounded: "{rounded.box}"
    padding: "24px"
  menu-item-card:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.charcoal-body}"
    rounded: "{rounded.field}"
    padding: "20px"
  input-field:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.charcoal-body}"
    rounded: "{rounded.field}"
    padding: "0 12px"
    height: "40px"
  badge-status:
    backgroundColor: "{colors.bumblebee-gold}"
    textColor: "{colors.espresso-ink}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
---

# Design System: Shal Phyoke Admin

## Overview

**Creative North Star: "The Warm Kitchen Ledger"**

Shal Phyoke Admin is a tactile, brisk, high-contrast operations and POS workspace designed for fast counter and kitchen execution. Built on Tailwind CSS v4 and DaisyUI v5 (`bumblebee`), the interface pairs crisp ledger-like financial and order clarity with warm honey-gold accents and bilingual Myanmar/English legibility.

Every surface prioritizes immediate scannability during peak service. Touch targets are firm and responsive (with subtle active scale-down feedback on menu tiles and buttons), while decorative glassmorphism, slow animations, and low-contrast gray-on-gray text are intentionally avoided so staff can read totals, order statuses, and Burmese dish names at a glance.

**Key Characteristics:**
- Tactile, brisk, and high-contrast POS controls with immediate press feedback
- High-visibility `bumblebee` daylight ledger palette with warm honey-gold accents
- Bilingual Myanmar (`Myanmar Moe`) and English (`system-ui`) typographic hierarchy
- Flat-by-default tonal layering with 1px structural borders and state-driven shadows
- Mobile-first PWA ergonomics (`touch-action: manipulation`, safe-area insets, no text-selection clutter outside inputs)

## Colors

The palette anchors neutral ledger surfaces in high-contrast monochrome while reserving Bumblebee Gold and Burnt Amber for primary actions, active navigation, and profit/status highlights.

### Primary
- **Bumblebee Gold** (`bumblebee-gold`): Used for primary CTA buttons, active sidebar navigation pills, combo item badges, and positive net-profit highlights. Paired with **Espresso Ink** (`espresso-ink`) for high-contrast text on gold surfaces.

### Secondary
- **Burnt Amber** (`burnt-amber`): Supporting warm accent for secondary actions and emphasis, paired with **Roasted Sienna** (`roasted-sienna`) foreground text.

### Tertiary
- **Stark Black** (`stark-black`): High-contrast accent token used sparingly for stark emphasis and dark-on-light contrast anchors.

### Neutral
- **Pure White** (`pure-white`): Primary page canvas (`base-100`) and interactive menu tile background.
- **Warm Alabaster** (`warm-alabaster`): Elevated container and sidebar background (`base-200`) for summary cards, tab bars, and form panels.
- **Stone Divider** (`stone-divider`): Hairline 1px borders (`base-300`), mobile navbar background, and section dividers.
- **Charcoal Body** (`charcoal-body`): Primary body and heading ink (`base-content`), stepped to 70% opacity for descriptions and 50% opacity for metadata captions.
- **Warm Slate** (`warm-slate`): Neutral badge and secondary UI chrome (`neutral`).

### Semantic Status
- **Cerulean Info** (`cerulean-info`), **Emerald Success** (`emerald-success`), **Saffron Warning** (`saffron-warning`), and **Crimson Error** (`crimson-error`): Used in dashboard KPI icon wells (20% tinted circular backgrounds with full-saturation icons), status badges, and unavailable/loss indicators.

### Named Rules
**The High-Contrast Ink Rule.** Never pair Bumblebee Gold with pure white text; always pair it with Espresso Ink (`espresso-ink`) so primary buttons and active nav items remain effortless to read under bright kitchen lighting.

## Typography

**Display Font:** `system-ui, Avenir, Helvetica, Arial, sans-serif`
**Body Font:** `system-ui, Avenir, Helvetica, Arial, sans-serif`
**Myanmar Script Font:** `Myanmar Moe` (self-hosted `/fonts/u_moe.ttf`, with `system-ui` fallback)
**Handwritten / Receipt Accent Fonts:** `Caveat`, `Dancing Script`, `Patrick Hand` (loaded in `index.html` for specialized note/receipt contexts)

**Character:** Clean, zero-latency system sans-serif for rapid numeric scanning in tables, KPIs, and order tickets, paired with `Myanmar Moe` for authentic, legible Burmese dish titles.

### Hierarchy
- **Display** (700, `clamp(1.5rem, 4vw, 2rem)`, 1.1 line-height): Page titles inside `PageHeader` across all admin views.
- **Headline** (700, 1.875rem / 30px, 1.2 line-height): Primary KPI figures (Today's Income, Login title).
- **Title** (600, 1.125rem / 18px, 1.35 line-height): Card titles, Burmese menu item names (`line-clamp-4`), and modal headers.
- **Body** (400, 1rem / 16px, 1.5 line-height): Standard form labels, navigation links (500 weight), and table cells.
- **Label** (600, 0.75rem / 12px, 1.25 line-height, 0.05em tracking): Uppercase sidebar section headers, status pills, and English menu subtitles (`text-base-content/70`).

### Named Rules
**The Bilingual Stack Rule.** Menu item cards always lead with the Burmese dish name in Title scale (`1.125rem`, semibold) followed immediately by the truncated English name in Label scale (`0.75rem`, 70% opacity) so counter staff and kitchen printers align without ambiguity.

## Layout

The application uses a persistent responsive drawer shell (`drawer lg:drawer-open`): a collapsible sidebar (`240px` expanded, `72px` collapsed) on desktop and a slide-over drawer with a `base-300` top navbar on mobile/tablet viewports.

Main content areas use `16px` (`p-4`) outer padding on `base-100`, opening with a `PageHeader` (left-aligned fluid title + right-aligned action buttons, `24px` bottom margin). Dashboard metrics arrange in a 4-column responsive grid (`grid-cols-1 md:grid-cols-4 gap-4`), while POS order tabs use boxed tab strips (`bg-base-200 p-1 rounded-lg`) above dense card grids.

Safe-area environment insets (`env(safe-area-inset-*)`) wrap `body` for iPad/iOS PWA standalone mode, with overscroll bounce disabled (`overscroll-behavior: none`) and hidden scrollbars for clean touch-screen framing.

## Elevation & Depth

Surfaces are **flat-by-default with tonal layering**. Structure at rest comes from stepping between `pure-white` (`base-100`), `warm-alabaster` (`base-200`), and 1px `stone-divider` (`base-300`) borders rather than drop shadows. Shadows are reserved strictly for interactive state transitions (hover lift on menu cards), pressed feedback (`active:shadow-inner`), and floating overlays (login card, modals, and rotated "Unavailable" stamps).

### Named Rules
**The Flat-By-Default Rule.** Rest-state dashboard cards and sidebar panels carry zero box-shadow; depth is communicated by `base-200` tonal fill on `base-100`, and shadows appear only on hover, focus, or modal elevation.

## Shapes

The system uses a disciplined two-step radius scale derived from DaisyUI theme variables:
- **Crisp Control Corners (8px / `0.5rem`):** Applied to buttons, inputs, sidebar navigation links, and interactive menu item cards (`--radius-field`).
- **Generous Container Corners (16px / `1rem`):** Applied to dashboard summary cards, modals, and floating panels (`--radius-box`, `--radius-selector`).
- **Full Pill (9999px):** Applied to status badges and circular KPI icon wells.

## Components

Components are brisk, tactile, and grounded in DaisyUI v5 primitives with targeted Tailwind utilities for POS speed.

### Buttons
- **Shape:** Gently rounded control corners (`8px` / `0.5rem` radius).
- **Primary:** Bumblebee Gold fill with Espresso Ink text, `40px` height (`btn-md`) or `32px` (`btn-sm`), `16px` horizontal padding, and crisp spinner replacement during async loading.
- **Hover / Focus:** Subtle background darkening and `scale-[1.02]` on outlined action buttons; `active:scale-95` on tactile POS tiles.
- **Ghost / Outline:** Transparent fill for sidebar collapse/sign-out actions (`btn-ghost`), or `btn-outline btn-primary` for secondary header actions like Sound Alerts.

### Cards / Containers
- **Corner Style:** `16px` (`1rem`) on dashboard `card bg-base-200` containers; `8px` (`0.5rem`) on interactive `MenuItemCard` tiles.
- **Background:** `warm-alabaster` (`base-200`) for summary/analytics cards; `pure-white` (`base-100`) for clickable menu tiles.
- **Shadow Strategy:** Flat at rest; `hover:shadow-md` and `active:scale-95 active:shadow-inner` on available menu tiles.
- **Border:** 1px `stone-divider` (`base-300`) on interactive tiles; `border-primary/30 ring-1 ring-primary/10` on combo items.
- **Internal Padding:** `24px` (`card-body`) on dashboard cards; `20px` (`p-5`) on menu tiles.

### Inputs / Fields
- **Style:** `pure-white` (`base-100`) surface, 1px bordered (`input-bordered`), `8px` (`0.5rem`) radius, `40px` height, with `user-select: text` explicitly re-enabled inside inputs/textareas and number spinners hidden.
- **Focus:** Transitions smoothly to `focus:input-primary` ring/border highlight.
- **Error / Disabled:** `alert-error` banner for form-level auth errors; `grayscale opacity-50 cursor-not-allowed` for unavailable items.

### Chips & Badges
- **Style:** Full-pill (`9999px`) or tight corner-pinned ribbons (`rounded-bl-lg` for `Combo` corner tags), using `badge-sm` or `badge-xs` with semantic fills (`badge-primary`, `badge-error`).
- **State:** Rotated `-12deg` `Unavailable` stamp (`bg-error text-error-content`) centered over disabled menu cards.

### Navigation
- **Style:** Collapsible `240px` / `72px` `base-200` sidebar with `border-base-300` header/footer dividers, uppercase section labels (`0.75rem`, 50% opacity), and `8px`-rounded nav links (`bg-primary text-primary-content` when active, `hover:bg-base-300` at rest). Mobile viewports collapse into a `base-300` top navbar with drawer toggle.

## Do's and Don'ts

### Do:
- **Do** use DaisyUI semantic color classes (`bg-base-100`, `bg-base-200`, `text-primary`, `border-base-300`) so the `bumblebee` theme stays consistent across every screen.
- **Do** pair `Myanmar Moe` dish names with truncated English subtitles on POS menu tiles for fast bilingual scanning.
- **Do** keep rest-state cards flat (`bg-base-200` or 1px `border-base-300`) and reserve shadows for hover, active press, and modals.
- **Do** provide immediate tactile feedback (`active:scale-95`, `duration-100`) on high-frequency POS buttons and menu cards.

### Don't:
- **Don't** use decorative glassmorphism, slow ornamental animations, or low-contrast gray-on-gray text that slows down kitchen and counter scanning.
- **Don't** place white text on Bumblebee Gold (`bumblebee-gold`) surfaces; always use Espresso Ink (`espresso-ink`).
