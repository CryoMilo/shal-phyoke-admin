# Phase 4 project 4, page 7: Daily expenses (design)

Status: locked in by Damian on 2026-12-12 ("Lock in and start building all three").
Mockup: `.superpowers/brainstorm/1506-1797011254/content/expenses-v2.html` (not committed).
It is built in the same run as Combos and Customers + note suggestions. Claude makes the open calls, and Damian checks them at the end.

## Why

The page exists, but nobody uses it.
- 66 expenses were entered between 29 June and 12 September, and none since.
- Those 66 rows have 31 different "categories", mostly item names typed in.
- The form is too much work for "bought ice, ฿60".
- The Dashboard's expense and profit figures read this table, so they have been missing day-to-day buying since September.

## Goals

1. **The Add sheet.** Amount comes first.
   - It's a plain input with `inputmode="decimal"` (no custom number pad), so phones open their number pad.
   - Then "What for", with a scrollable bar of the **10** most-used past expenses. Tapping one fills in the name, and also the amount it cost last time if the amount is still empty.
   - Then Paid from: **Cash drawer** or **Admin transfer**.
   - Then an optional note.
2. **No categories.** The suggestions replace them.
3. **Admin view.**
   - **Header:** title, then Expenses | Suggestions, then **+ Expense**.
   - **Tools row,** spread across the card so nothing is cramped: Day | Week | Month on the left, ‹ period › in the middle, Rows | Calendar on the right.
   - **Under the tools,** the total and the number of expenses for the range.
4. **Rows view.** Expenses are grouped by day, newest first.
   - Each day header shows its total and count ("Today · ฿733 · 2 expenses").
   - Each row shows what, the amount, paid from, and who entered it.
5. **Calendar view.** This is a month view; picking it switches the range to Month.
   - Every day is a square with rounded corners, and the whole square can be clicked. Today has a filled circle around its number.
   - **On desktop,** a day shows its total, then the names as pills, cut off with an ellipsis. With more than 3, it shows 2 pills plus a "See n more" pill.
   - **On phones,** a day shows only its total and count.
   - Clicking a day lists that day's rows under the calendar.
6. **Detail sheet.** Tapping a row or a pill opens it read-only: amount, date, paid from, entered by, and note.
   - **Edit** sits in the top-right corner. It turns the same sheet into the form, with Cancel, Save changes, and "Delete expense" with a confirm.
   - Only admins see the date field.
7. **Suggestions tab** (admins). This is the library: each name, how many times it was used, and its last amount, with Hide / Show again.
8. **Staff view.** For ease of use and to protect the financial data, staff see only:
   - today's total;
   - **+ Expense**;
   - today's and yesterday's rows.

   There are no other buttons and no calendar. Staff can open their rows to fix a mistake, but can't change the date.
9. **Desktop full width,** as on every page.

## Data

**`daily_expenses`:**
- "What for" goes in `description`. It's empty today on every row.
- `notes` holds the note.
- `paid_by` is `cash_drawer` or `admin_transfer`.
- New column `recorded_by_name text`: the staff name, set the same way orders set `created_by_name`.

**Migrating the old rows:**
- `description = category`, since the old categories were really names.
- `paid_by`: `bank`, `oak` and `ei` all become `admin_transfer`.
- `category` drops NOT NULL. It is no longer written, and stays for the old page until stage 3 drops it.
- Claude's call: there's no CHECK on `paid_by`. Pages still running the old version write `bank` until devices reload, so the screens show any unknown value as Admin transfer.

**Access (RLS), enforced in the database:**
- An admin can do everything.
- Other staff can read, insert, update and delete only rows dated today or yesterday (Bangkok time), and can't write a date outside those two days.
- This replaces `daily_expenses: staff all`.

**`expense_suggestions()`** is a `security definer` RPC open to anyone who can open the page. It returns `[{ name, uses, last_amount }]`: every past name, ranked by uses and then by most recent, with hidden names marked. Staff get the names and last amounts only, never the rows.

**Hidden suggestions** share one table with the note suggestions:
- `suggestion_hidden (kind text, text text, hidden_at timestamptz default now(), primary key (kind, text))`.
- `kind` is `expense`, `order_note` or `item_note`.
- This replaces `note_suggestion_hidden` in the Customers design.
- Writes: admins for `expense`, and Quick-notes editors for the note kinds.

**Dashboard.** The daily breakdown that grouped by category now groups by name (`description`): the top 5, then "Other".

## Non-goals

- Receipt photos (storage cost).
- A "should be in the drawer" figure, because no one counts the drawer.
- Expenses in POS. Damian said not on that screen.
- Monthly overheads. That's its own page.

## Constraints

As in the other two designs:
- The database is tested on the local stack first. Production changes only with Damian's go, in the closed-shop window. This migration is part of stage 2 night, before stage 3.
- Only `src/api` uses supabase-js.
- Kit components only, no emoji, soft reds only.
- Vitest covers the range maths, grouping, the pill overflow and the role gate. pgTAP covers the RLS (today and yesterday for staff) and the RPC.

## Left to the builder

- File layout. Claude's call: `src/components/expenses/`.
- How the desktop calendar decides how many pills fit. Claude's call: a fixed 2 plus "See n more" when there are more than 3.
- Empty states.
