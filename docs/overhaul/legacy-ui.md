# Legacy layouts (before the Phase 4 page redesigns)

What every screen looked like and how it was built before project 4 started redesigning pages one by one. Use it to compare, or to walk a page back.

## How to walk back

Two git tags hold the old code exactly:

| Tag | Commit | Holds |
|---|---|---|
| `legacy-shell-2026-12-08` | `4175eb9` | The old sidebar (`src/components/Sidebar.jsx`) and the old login (`src/pages/Login.jsx`), before project 3 replaced them. The UI foundations theme is already in. |
| `legacy-ui-2026-12-08` | `bd9a42c` | Every page below as it was when the redesigns started (`develop` after the app shell merged). |

To restore one page, check out its files from the tag on a branch, then run the tests:

```bash
git checkout legacy-ui-2026-12-08 -- src/components/orders/NewOrderTab.jsx
```

A page's files are listed in its section. Old files still use the shared data layer (`src/api`, `src/queries`) and the `shal` theme, so they should run as they are. If a later project changes something they call, the tests will say so.

Shared look at the time: the warm `shal` theme (cream background, white cards, yellow actions, brown secondary, teal accent, rust errors), mostly DaisyUI classes (`btn`, `modal`, `table`, `tabs`) with a few UI-kit parts. Most pages start with `PageHeader` (a title and description on the left, buttons on the right). Pop-ups are DaisyUI `modal modal-open` boxes centred on every screen size, not sheets. Tables scroll sideways on phones.

---

## App shell (sidebar and login), replaced in project 3

**Sidebar**, `src/components/Sidebar.jsx` (tag `legacy-shell-2026-12-08`)
- **Layout:** a DaisyUI `drawer lg:drawer-open` driven by a hidden checkbox. On phones there's a grey navbar: ☰ on the left, the logo and "Shal Phyoke", and the 🌙/☀️ night-menu button on the right. The drawer slides in from the left.
- **Desktop:** a 240px sidebar with a collapse button (shrinks to icons). The header shows the logo, "Shal Phyoke" and a role badge.
- **Groups**, filtered by `allowedPathsFor`:
  - Dashboard;
  - Operations (Orders, Customers, Combo Manager);
  - Menu (Regular Menu Items);
  - Finance (Daily Expenses, Monthly Overheads);
  - Employees (Employee Management, Trip Summary, Delivery Trips);
  - Settings (Quick Note Settings);
  - Admin (Staff Access).
- **Bottom:** Change PIN (PIN accounts) and Sign Out.

**Login**, `src/pages/Login.jsx` (tag `legacy-shell-2026-12-08`)
- **Look:** a full-screen photo (`public/splash_bg.jpg`) under a dark tint, with a frosted glass card. In the card: a round logo, "Shal Phyoke" in large yellow, "Admin & Staff Portal".
- **Fields:** Username and 6-digit PIN, or Email and Password, switched by a link button. Errors show in a red `alert-error` box.
- **Footer:** "© year Shal Phyoke / Written and Maintained by Oak".

## Orders, `/orders`

`src/pages/Orders.jsx` has three DaisyUI tabs, New, Active and History. A Sound alerts button sits next to the tabs while Active is showing.

**New order**, `src/components/orders/NewOrderTab.jsx` (973 lines)
- **Grid:** below 1024px one column; from 1024px, 3/5 menu and 2/5 order panel.
- **Menu column, top to bottom:**
  - an "Order Type" box: Takeaway and Delivery buttons (Dine in is the hidden default, chosen by turning both off), Drafts (with count), Sync Menu;
  - for Delivery, customer search with suggestions, then Name, Phone, Building info and Address;
  - for Takeaway, the customer name;
  - category buttons (the night-menu badge after them);
  - a 2/3/4-column grid of `MenuItemCard`.
- **Order panel**, sticky, grey box:
  - "Current Order" and Copy;
  - cart lines with quantity, a Split button (when the quantity is over 1) and a Note button;
  - Subtotal, a tiny Discount number box and a tiny Delivery fee box (delivery only), Total;
  - a Select Table button (dine in and takeaway);
  - Payment: Unpaid / Cash / QR;
  - a second copy of the Order Type buttons;
  - Order Notes textarea;
  - the kitchen waiting-time clock;
  - "Process Order - ฿total", Clear Order, Save to Draft.
- **Phones:** the order panel stacks under the whole menu grid.
- **Pop-ups**, all centred DaisyUI modals:
  - `ItemNoteModal` (Takeaway toggle, toppings with prices, taste levels, quick notes, custom field);
  - `AddonSelectionModal` (No add-on or extras with prices, quantity);
  - `TableSelectionModal` (tables 1–20 in a 5-column grid);
  - `common/PaymentModal` (cash received, quick bills, change; or the QR image);
  - an inline Drafts modal (list, open, delete).

**Active orders**, `src/components/orders/ActiveOrdersTab.jsx` (1201 lines)
- Active tables and buzzers as cards, with totals, payment and status actions, Bolt trip assignment, "Record Trip", and refresh/sync.
- Opens `DeliveryPagerModal` and `SoundAlertsModal`.
- `PrintKitchenTicketButton` reprints tickets.

**History**, `src/components/orders/OrderHistoryTab.jsx`
- Search ("Search order, name...") and refresh.
- A table: Order, Time, Table/Type, Customer, Payment, Status, Total, Actions.
- An order-details modal with Subtotal, Discount, Delivery Fee and Total.

## Dashboard, `/dashboard`

`src/pages/Dashboard.jsx` and `src/components/dashboard/`
- **Header:** `PageHeader` "Dashboard Analytics" with Export Report and Refresh, then one `DatePicker` (stepper) date bar.
- **Cards:**
  - `SummaryCards`;
  - `PerformanceCard` ("Today's Performance": total income, orders, average, cash and QR sales, delivery fees, items sold, cancelled and refunded orders);
  - `PieChartCard` ("Top Selling Items");
  - `TrafficAnalyticsCard` ("Customer Traffic Analytics");
  - `ExpenseBreakdownCard` (daily allocation, monthly total, pending).
- **Pop-up:** `ItemDetailsModal` (per-item quantity, gross, net, % of total).

## Customers, `/customers`

`src/pages/Customers.jsx` (696 lines)
- **Header:** "Customer Analytics" ("Customer loyalty, repeat purchase patterns, and delivery preferences") with Refresh.
- **Body:** a customer list and stats, opening a customer's order history table (Order #, Date & Time, Items, Amount, Status, Notes).

## Delivery trips, `/delivery-trips`

`src/pages/DeliveryTripTracker.jsx`
- **Header:** "Delivery Trips Tracker", with month arrows.
- **Body:** a per-staff table (Staff Member, Position, Total Trips, Orders Carried, Avg / Trip, Total Payout ฿) and a trips table (Date & Time, Staff, Order Count, Order Numbers, Fee, Action).
- **Pop-ups:** `ResetTripsModal`, `TransferTripModal`, `DeleteTripModal` (in `src/components/delivery/`).

## Trip summary, `/trip-summary`

`src/pages/StaffTripSummary.jsx`
- **Header:** "Staff Trip Summary", with month arrows.
- **Body:** the signed-in staff member's daily and monthly trips (Time / Date, Orders Carried, Order Numbers, Trip Fee, Notes) and their earnings.

## Menu items, `/regular-menu`

`src/pages/RegularMenu.jsx`, `src/components/menu/`
- **Header:** "Regular Menu" ("Always-available menu items") with Unavailable (n) and Add Item.
- **Body:** the Night menu switch (added in project 3), category filter buttons, and a grid of `RegularMenuCard`.
- **Pop-ups:** `MenuFormModal` (add/edit), an unavailable-items modal, and `DeleteConfirmationModal`.
- **Replaced** on `feat/phase4-menu-page` (2026-12-11): one list of dishes and combos with search and filters; a dish opens its own page.

## Combos, `/combo-manager`

`src/pages/ComboManager.jsx`
- **Header:** "Combo Manager" ("Manage combo meals") with New Combo.
- **Body:** combo cards.
- **Pop-up:** an inline create/edit modal for picking items and setting the price.
- **Replaced** on `feat/phase4-menu-page` (2026-12-11): the page is gone (the path redirects to Menu); the pop-up opens from the Menu list.

## Quick notes, `/quick-note-settings`

`src/pages/QuickNoteSettings.jsx`
- **Header:** "Quick Note Library" ("Manage templates for taste profiles and frequent requests…") with Create.
- **Body:** template cards with Edit, Duplicate and Delete.
- **Pop-ups:** an inline edit modal and `DeleteConfirmationModal`.

## Daily expenses, `/daily-expenses`

`src/pages/DailyExpenses.jsx`
- **Header:** "Daily Expenses" ("Track daily operational expenses") with Add Expense, then a `DatePicker`.
- **Body:** a Category Breakdown, and a table (Date, Category, Amount, Paid By, Notes, Actions).
- **Pop-up:** an add/edit form with `common/Numpad`. Paid-by choices: Cash Drawer, Bank Account, Oak, Ei, Other.

## Monthly overheads, `/monthly-overheads`

`src/pages/MonthlyOverheads.jsx`
- **Header:** "Monthly Overheads" with Add Overhead and Duplicate from Last Month, plus Prev/Next Month.
- **Body:** a table (Category, Description, Amount, Due Date, Status, Actions) with Paid / Pending / Overdue badges and Mark as Paid/Unpaid. Categories: Rent, Salaries, Utilities, Gas, Other.
- **Pop-ups:** the "Add Monthly Overhead" modal and `DeleteConfirmationModal`.

## Employees, `/employee-management`

`src/pages/EmployeeManagement.jsx`
- **Header:** "Employee Management" ("Manage staff records and track absences").
- **Body:** two tabs, Employees (`employees/EmployeeTab`) and Absence Records (`employees/AbsenceTab`).

## Staff access, `/staff-access-settings` (admin)

`src/pages/StaffAccessSettings.jsx`
- **Header:** "Staff Access Settings" ("Configure sidebar tabs visibility, printer settings, and weekly opening days.").
- **Sections:**
  - Admin Role and Staff Role page checklists, with Reset to Default;
  - Printer Settings (Auto-Print Kitchen Ticket);
  - Weekly Opening Days (Mon–Sun);
  - `accounts/DeviceAccounts` (PIN device accounts).

## UI preview, `/ui-preview` (admin)

`src/pages/UiPreview.jsx` shows every UI-kit part from project 2. It's not a shop page.
