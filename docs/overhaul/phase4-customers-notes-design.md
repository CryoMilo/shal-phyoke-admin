# Phase 4 project 4, page 6: Customers, the last delivery fee, and note suggestions (design)

**Status:** locked in by Damian on 2026-12-12 ("Yes this works", plus suggestions personal to a linked customer).
- Mockup: `.superpowers/brainstorm/17566-1797006423/content/note-suggestions-v1.html` (not committed).
- The build waits for Damian's go, together with Combos and the third page. They are built in one run without questions; Claude makes the calls and Damian checks them at the end.

## Why

**Customers.** Damian rarely opens the Customers page. Its real value is the saved customer that POS links for deliveries. The page is a report that can't fix anything: a wrong address or phone number stays wrong.

**The last delivery fee.** Damian's daily pain is pricing deliveries: find the address in Google Maps, drop a pin, copy the location code into Bolt, then quote the customer. Production data for the last 90 days:
- 861 deliveries went to returning customers. 81% of them paid exactly their last fee, and 86% paid within ฿5 of it.
- Damian ruled out predicting fees ("No more predictions"). Showing a customer's last fee covers most deliveries anyway.

**Note suggestions.** Staff often type the same free text. Damian wants Apple-style suggestion buttons (not a dropdown) for order notes and item notes, working alongside quick notes. Production data for the last 90 days:
- Order notes: 397, of which 17 were written 3 or more times. The top ones are "will pick up" (32) and "same as the earlier order" (15).
- Item notes: 455 different, of which 81 were written 3 or more times. Most of the top ones are already quick notes.

## Goals

### 1. The Customers page becomes the delivery address book

**The list.**
- It uses the kit style that History and Quick notes use: SearchFilterBar, plus ListRow rows on phones and a full-width table on desktop.
- Search matches name, phone or building.
- Sort by most recent (the default), most orders, or name. Filter "Repeat only".
- Each row shows the name, building, phone, number of orders, last order date and last fee.

**The summary line.** One quiet line replaces the four stat cards: "995 customers · 42% come back · 243 this month".
- Claude's call: the money cards are dropped. The Dashboard already shows revenue, so they would only repeat it.
- `get_customer_dashboard_overview` stays and feeds the line.

**The customer sheet.** Tapping a customer opens a kit Sheet. Editable fields:
- name (required), phone, building, address, usual notes;
- a read-only "Last fee ฿X". It changes only when a new delivery is saved.

The sheet also shows the customer's last 15 orders (as now), their favourite dishes and their common notes. It has two actions:
- Save, which updates the customer. The `pos` update policy already allows it.
- "New delivery for this customer", which opens POS New Order set to Delivery with the name, phone, building, address and fee filled in, and the customer linked.

**Deleting.** Claude's call: no delete. An admin can already delete in the database, and orders keep their own copy of the customer's details.

**Who can open it.** Whoever can open Customers today; the module permissions don't change.

### 2. The last delivery fee

- Add `customers.last_delivery_fee numeric(10,2) null`.
- The existing order-to-customer sync sets it whenever a delivery order for that customer is saved with a fee above 0.
- It's backfilled from each customer's latest delivery order that had a fee.
- `search_customers` returns it.
- In POS, when a delivery links a customer:
  - the hint reads "Last time ฿40";
  - the delivery fee is filled in if it's still empty. Staff can change it.
- Orders keep storing `delivery_fee` as now.

### 3. Note suggestions

**What staff see.** Under the free Note field in the item note sheet (NoteForm), and under Order notes in the POS order panel, there's a bar of 3 buttons:
- equal width, in one rounded strip, with thin dividers between them, like the iPhone keyboard's bar;
- tapping one replaces the comma-separated piece being typed and adds ", ";
- before anything is typed, the bar shows the top notes for that context;
- while typing, it shows notes containing the typed text, with the match in bold;
- when nothing matches, it reads "No suggestions".

**Order of suggestions.**
1. A **linked customer's** own notes come first, ranked by uses then recency. They are the customer's order notes for the Order notes field, and their notes for this dish for an item note.
2. The shop's top notes fill the rest, up to 3.
3. With no linked customer (dine-in, takeaway, or a new customer), only the shop's top 3.

**What is never suggested:**
- a quick-note option or a taste note made from one (those are already chips);
- "Takeaway";
- a note already in the field;
- a note that's only numbers, or "Takeaway <number>";
- a note equal to a saved customer's name;
- a hidden note.

For the shop's list, a note must also have been written at least 3 times in 90 days. A customer's own notes count even if they wrote them once.

**The hide list.** The Quick notes page gets a "Suggested notes" section listing what the bar currently offers from the shop's list, with the number of uses and Hide / Show again.
- Hidden notes are kept in `suggestion_hidden (kind, text)`, shared with expenses (see phase4-expenses-design.md), with kinds `order_note` and `item_note`.
- Anyone who can open the Quick notes page can write to it. Everyone on the POS can read it.

## Data and API cost (Damian asked)

**One RPC, `note_suggestions(p_customer_id uuid default null)`,** `security invoker` with the `pos` read policies. It returns:

```
{ general: [{text, uses}],              -- shop, top 30
  items:   {menu_item_id: [{text, uses}]}, -- shop, top 10 per dish
  customer: { general: [...], items: {...} } | null }
```

It works from the last 90 days of `orders.notes` and `order_lines.note`. The item notes are split on ", ", which is how the note form joins them.

**Load.**
- POS calls the RPC once, with no customer, when it opens. TanStack Query caches it for an hour.
- It calls again with the customer's id only when a delivery links a customer.
- Filtering as staff type happens on the device, so there are **no requests per keystroke**.
- On the database it means a few thousand short text rows per call. That's milliseconds, and a payload of a few KB.
- Compared with today's traffic, this is far smaller than one menu image, and the menu list already loads on every POS start.

**No new realtime channel and no cron job.** Claude's call: no precomputed table. It can be added later if the RPC ever shows up as slow.

**Before release.** `order_lines` exists only after stage 2. The RPC reads order lines only, and the stage 2 backfill copies the old JSON notes into lines, so the history is there from the first day.

## Non-goals

- Predicting fees, maps, coordinates or location codes. Damian ruled them out.
- Suggestions inside the quick-note chips themselves.
- Merging duplicate customers. Production has none by name or phone.

## Anti-goals

- **A bar that gets in the way of typing.** It never steals focus and never opens a list.
- **A bar that suggests a customer's name or a table or takeaway number to another customer.**
- **A fee filled over a value staff already typed.**

## Constraints

Same as the combos design:
- The database is changed on the local stack first. Production changes only with Damian's go, in the closed-shop window, as part of the release. This migration runs on stage 2 night, after `order_lines` exists.
- Only `src/api` uses supabase-js.
- Kit components only, no emoji, soft reds only.
- On desktop the pages fill the width beside the sidebar (Damian's rule from the combos lock-in).
- Every piece of logic gets a vitest test: the filter, ranking, piece replacement and fee fill. There's also a pgTAP test for the RPC's exclusions.

## Left to the builder

- File layout. Claude's call: `src/components/customers/`, `src/components/notes/SuggestionBar.jsx`, `src/queries/noteSuggestions.js`.
- How "recency" breaks ties.
- The empty state of the Customers list.
