# Phase 3: rulings and deferred minors

Decisions Claude made on Damian's behalf while building Phase 3 (from the execution ledger), each with what it costs if wrong, then the review findings left for later.

## Rulings

- Ruling: run Task 14 before Tasks 1–13 — it has no DB dependency and the local stack is down — none if wrong; order of independent work only.
- Task 1: Ruling: cut-over for the unique index = the moment the migration runs, written into the index by a DO block — a fixed literal would fail if shipped later than the literal (duplicates after it) — none if wrong; it only widens/narrows which old rows are exempt.
- Task 1: Ruling: duplicate test forced by UPDATE — the trigger overwrites order_number on insert — none.
- Task 2: Ruling: OrderHistoryTab relabels payment_status 'refunded' rows as status 'refunded' for display only (one map at fetch) instead of rewriting every badge — Task 18 rewrites this screen anyway — none.
- Task 2: Ruling: normaliser also coalesces delivery_fee to 0 so the new NOT NULL can't reject an old page's write — none.
- Task 3: Ruling: `notes` kept in both trigger column lists, with WHEN … is distinct — the sync copies notes into customers.default_notes and the recalc reads latest notes; dropping it would silently stop those — slightly more recalcs if wrong.
- Task 3: Ruling: sentinel test uses total_orders and a full-row unchanged save (old edit screen) — plain pay updates never fired the old trigger, so the first test passed RED — none.
- Task 4: Ruling: no updated_at trigger on customers — trg_sanitize_customer_before_write already sets it on every write — none.
- Task 4: Ruling: search_path functions altered in place (alter function … set search_path = '') — every body already qualifies its tables; db lint clean — a function would error at runtime if one unqualified table was missed (tests call search_customers/normalize via triggers).
- Task 5: Ruling: no live fake-printer run for stage 1 — print-bridge has no node_modules on this Mac (native usb/canvas) and stage 1 changes no print_jobs column or value except the order number — a ticket regression would show at Damian's step-6 smoke test before opening.
- Task 5: Ruling: PR #10 (feat/phase3-stage1) opened and work continues on stage 2 locally; production push waits for Damian's go — stage 2 builds on stage 1 migrations, which are identical either way — none.
- Task 6: Ruling: the JSON-backfill test asserts the resulting rows (quantity 1, ordered positions) on a fixture, not the backfill itself — the migration has already run when pgTAP starts — the backfill's own SQL is checked on the seed's 4 real combos (rows exist after reset).
- Task 6: Ruling: seed.sql gets the same menu data steps appended — it is a pre-Phase-3 snapshot loaded after migrations — seed must be regenerated in stage 3 (combo JSON columns dropped); noted in the seed.
- Task 7: Ruling: added helpers apply_order_fields(order_id, p) and current_actor_name() (internal, not granted) — shared by create_order and update_order_lines (Task 9) — none.
- Task 7: Ruling: an extra is available only when its menu_item_extras link is active AND the extra menu item is active and not archived — same as the app's fetchMenuItemExtras filter — an extra staff can see but the server refuses if the app's filter differs.
- Task 7: Ruling: max_quantity of an extra is not enforced server-side — not in the spec; the UI enforces it today — a tablet could save more than max.
- Task 7: Ruling: live bridge render not run (no bridge deps on this Mac); instead every key the bridge reads (job.*, item.*) checked present in the golden row; item.discount/item_extra_price absent today too — first real ticket at the stage 2 smoke test is the live check.
- Task 8: Ruling: favourites for a create_order order appear after the next recalculation (completion), not at creation — the insert-time recalc runs before the lines exist; spend only changes at completion anyway — a just-placed order missing from favourites until completed.
- Task 8: Ruling: legacy note falls back to e.note when item_notes has no entry for the cart_id — older rows stored the note on the item — none.
- Task 8: Ruling: the sync trigger fires on update OF order_items/item_notes/item_extra_prices only; status/payment updates leave lines alone (tested) — none.
- Task 7 follow-up: Ruling: access.test.sql fixture now inserts its signed-in user into auth.users — attribution sets orders.created_by = auth.uid(), FK to auth.users; real sign-ins always exist — none.
- Task 9: Ruling: added orders.cancel_reason to store cancel_order's reason — the spec's signature takes a reason and nothing stored it — none.
- Task 9: Ruling: update_order_lines doesn't change payment; the edit screen calls pay_order separately when a method is chosen (Task 16) — keeps one path for payment — an edit that also pays makes two calls.
- Task 9: Ruling: cancel_order on an already-cancelled order returns it (idempotent); pay_order on a cancelled/refunded order is refused — none.
- Task 9: Ruling: set_out_for_delivery keeps an existing trip when called without one (Bolt or already linked) — none.
- Task 10: Ruling: create_staff_trip refuses non-delivery orders (whole call rolls back) — the plan's atomicity test needed a refusal case; the UI only offers delivery orders — none.
- Task 11: Ruling: the 'completed at 17:30 UTC' case is set on created_at — the spec defines day as the Bangkok date of created_at and orders have no completed_at — none.
- Task 12: Ruling: trigger function is security definer (realtime.send writes realtime.messages, which POS callers can't insert into) and the test also pins private=true and the policy set — none.
- Task 13: Ruling: the test creates its own pos and menu devices through staff-accounts (the seed has none) and counts tickets with the local service key (print_jobs has no read policy; only print-bridge reads it) — none.
- Task 15: Ruling: Tasks 15 and 16 done as one commit — the modals' new output (structured extras) needs the new cart shape, so neither works alone — none; one reviewable diff instead of two.
- Task 15: Ruling: archived items are kept out of menuStore.allMenuItems and held in archivedMenuItems (RegularMenu's Archived filter, with Restore) — every selling/editing screen excludes them without its own filter — none.
- Task 15: Ruling: RegularMenu now uses fetchAllMenuItems; fetchRegularMenuItems deleted (no other callers) — the regular fetch had no extras, so the new requires_addon rule would mark items unavailable — none.
- Task 15: Ruling: isBaseItemAvailable: requires_addon with no active extras = unavailable (was: available when it had no linked extras at all) — the brief's test; such an item can't be ordered anyway, the add-on picker can't submit — staff see it greyed until an extra is linked.
- Task 15: Ruling: ComboManager keeps writing combo_note_summary (old pages still read it in stage 2) and stops writing the combo_members JSON — none.
- Task 16: Ruling: loadOrder kept and tested but nothing in the UI calls it (no edit-order entry point exists today) — the plan assumed one — no edit flow to check by hand.
- Task 16: Ruling: a payment chosen while editing goes through pay_order after update_order_lines (which leaves payment alone) — none.
- Task 16: Ruling: manual check used a throwaway Vite proxy config (workspace, port 5180) because the browser pane only reaches the page's origin; fake-printer not run (print-bridge has no node_modules) — the print_jobs row was checked instead: T-4, unpaid, extra first in the note; reprint wrote a second row.
- Task 17: Ruling: subscribeShopOrders (plain function, shared channel with a listener set) plus useShopOrdersChannel (hook wrapper) in one module — the waiting-time store isn't a component, and two joins of one topic per page would double traffic — none.
- Task 17: Ruling: active orders show open statuses pending and out_for_delivery (was pending/preparing/ready; the last two are unused) — out_for_delivery is the new status set_out_for_delivery writes — none.
- Task 17: Ruling: the channel test stubs document with an EventTarget instead of adding jsdom — no new dependency for one test — none.
- Task 17: Ruling: delivery badges and the Bolt button use needsTrip instead of delivery_fee_paid — one rule for screen and server (plan call 10) — none.
- Task 17: Ruling: the manual check's proxy config also serves an empty service worker — public/sw.js caches same-origin GETs cache-first, which only bites when Supabase is proxied same-origin (not in production, where it's cross-origin) — none.
- Task 18: Ruling: order history pages with a "Load more" button (50 a page via .range) instead of numbered pages — keeps the existing list UI, smallest change — if wrong, a busy day needs many clicks to reach old orders.
- Task 18: Ruling: dashboard totalItems = sum of quantity_sold over kind 'item' rows of sales_by_item (extras and combo members are not dishes) — matches "items sold" as staff count it — if wrong, the number shown differs from the old per-line count.
- Task 18: Ruling: per-item order count and cash/QR split dropped from the item report and CSV (sales_by_item has no per-order data); CSV now has Kind, Gross, Net — the day-level cash/QR split stays on the dashboard — if wrong, someone relying on per-item payment split loses it.
- Task 18: Ruling: item report lists extras and combo members as their own rows with a badge; % of total is by quantity over all rows — shows everything sold — if wrong, the chart's percentages include extras.
- Task 18: Ruling: trip writes go through RPCs (create_staff_trip, mark_bolt, unmark_bolt, delete_trip, transfer_trip, reset_all_trips) via one runTripWrite helper — design moves writes server-side — if wrong, none.
- Task 19: Ruling: tested the pure checkVersion(buildId, fetchFn) instead of the hook (vitest runs in node, no jsdom); useVersionCheck shares one poller and one flag via a tiny zustand store so App and NewOrderTab don't poll twice — if wrong, none.
- Task 19: Ruling: public/sw.js lets /version.json bypass the service worker (its cache-first rule would store one entry per poll) — if wrong, the SW change ships to every device on next load; it only adds an early return.
- Task 19: Ruling: the order button reads "Reload to place orders" and is disabled when a new version is out; no browser check of the banner itself (it needs two deploys) — if wrong, the banner markup has a bug only seen after the first real deploy.
- Task 20: Ruling: the "old page" is feat/phase3-stage1 (what the shop runs when stage 2 ships), not main — if wrong, main differs from stage 1 only in status values, which stage 1's own check covered.
- Task 20: Ruling: found and fixed a blocker — orders_sync_legacy_lines lacked security definer, so every old-page order failed with 42501; edited the stage 2 migration in place (not in production) and added device-written pgTAP tests (backfill 16/16) — if wrong, none: stage 2 would have stopped the shop taking orders until reload.
- Task 20: Ruling: old page's live updates don't work, but the cause predates stage 2 (postgres_changes subscription joins as anon; Phase 2 RLS hides orders from anon); production shows the same today. Not fixed in this branch (new frontend already calls setAuth); raised to Damian as a production hotfix decision — if wrong, staff keep pressing Refresh until stage 2 ships.
- Task 20: Ruling: security review of 243dfd1 (definer trigger) — (a) fixed: placeholder menu items only from the backfill (p_allow_placeholders); a live old-page order with an unknown item is refused with "reload" (pgTAP RED→GREEN, test:db green); (b) JSON prices and (c) rewriting completed orders not changed: a POS device already writes order_items/subtotal/total_amount directly under its update policy, so the definer path adds no power; stage 3 removes direct writes — if wrong, a device could skew lines on its own orders until stage 3, as it already can skew totals.
- Task 21: Ruling: Damian (2026-12-06): build all of Phase 3, test against production data afterwards; develop holds the overhaul, main only gets it once done. So no stage 2 PR or production push now: one PR feat/phase3-order-core → develop after stage 3, and the runbook gains a shipping order (S1 push, S2 push, develop→main, devices reload, S3 push) — if wrong, stage 2 waits for stage 3 to be built.
- Task 21: Ruling: stage 1 frontend was merged to main before its migrations; it writes payment_status 'refunded', which production rejects, so refunds would fail. Reverted on main (PR #12, live); develop = main + "Reapply stage 1"; feature branch merged develop (kept Phase 3 versions of the two hotfix files). Runbook now says frontend after push — if wrong, none.
- Task 22: Ruling: kept orderStore's old-draft conversion (brief says remove) — with develop→main the stage 2 frontend and stage 3 frontend ship as one deploy, which is when tablets' old drafts/carts first meet the new format — if wrong, a few dead lines.
- Task 22: Ruling: the frontend stops reading/writing combo_type, combo_slots and combo_note_summary now (combos = is_combo; "Includes:" from combo_members rows), because the frontend goes live before the stage 3 push and must work on both schemas — if wrong, none.
- Task 22: Ruling: found that create_order/update_order_lines wrote discount and fee before the subtotal, which the new CHECKs refuse; write_order_lines now takes the payload and sets all four money columns in one update (edited stage 2 migrations in place, not in production) — if wrong, none: without it every discounted order would fail after stage 3.
- Task 22: Ruling: also dropped orders_protect_attribution (it existed only for direct writes); attribution.test.sql removed, backfill/order_status tests trimmed to what survives stage 3 — if wrong, none: the functions set attribution themselves.
- Task 22: Ruling: enums migration refuses to run if any order holds preparing/ready/refunded or any item Discontinued/Other/Combo, instead of mapping them (production read-only 2026-12-06: none) — if wrong, the push stops cleanly and needs a mapping step.
- Task 22: Ruling: regenerated seed.sql here, not in Task 23 — the old seed can't load once the columns and categories are gone — if wrong, none.
- Task 23: Ruling: no stage 3 PR or production window now (Damian: test after everything is built); Phase 3 marked built, not shipped; one PR feat/phase3-order-core → develop after the final review — if wrong, none.
- Final: Ruling: old page prints unpaid as Cash and loses refunds on a stage 1 DB — no code change; runbook now ships steps 1–3 in one shop-closed window ending with device reloads — if the window overruns, one night of tickets may say Cash for unpaid orders
- Final: Ruling: Ruling 83 (% of total includes extras and combo members) kept despite reviewer — it's the share of all sold lines; switching to dish-only is a one-line change if Damian prefers — dish percentages read lower on days with many extras
- Final: Ruling: Ruling 90 (old page = stage 1 frontend) superseded by the one-window rule above — the old-page check was run against the wrong page — covered by the one-window rule

## Deferred minors

- a retried create_order skips an order number (number trigger runs before ON CONFLICT)
- backfill loop would spin on non-array order_items JSON (production has none: 13,828 arrays)
- reset_all_trips sends one broadcast per order, so every Active tab refetches each one
- reprinting a backfilled order shows "Unrecorded extra (before 2026-12)" ahead of its note
- saveComboMembers deletes then inserts in two calls; deleting a combo member shows "has sales history"
- stage 3 gate also trips on new-frontend writes to old JSON orders (runbook note added)
