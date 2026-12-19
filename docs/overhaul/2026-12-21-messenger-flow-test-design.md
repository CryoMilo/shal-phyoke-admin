# Messenger bot: order flow test (design)

Approved by Damian 2026-12-21 (approach A, scope below). Builds on the first working test (`supabase/functions/messenger`, `bot_messages`).

## Why
Damian wants to see the agreed order flow run end to end, Telegram included, before deciding more. It runs on the local stack through the ngrok tunnel; only Damian can talk to the bot (Meta app unpublished).

## Approaches
- **A (chosen): the code drives the steps, Gemini reads and writes.** One draft order per chat moves through fixed steps in the database. Gemini turns the customer's text into dishes, quantities, pickup/delivery and address (structured JSON), and phrases replies. Code checks names against the menu and decides the next step. Predictable, testable, Gemini can't skip the stock check or the Paid button.
- B: Gemini decides each step with tool calls. More flexible, harder to test, can go out of order. Rejected.

## Scope
In:
1. Customer orders; bot reads it against the live menu (names + aliases). Unknown dish or unclear text → "staff will reply" (handover; the bot stops for that draft).
2. Sold-out dish (`is_active = false`) → tell the customer, ask for a swap, stay collecting.
3. "Check stock first" dish (`requires_stock_check`) → Cocoa posts to the **Admins group** (stand-in for Staff in this test) with ✅/❌ per dish. ❌ switches the dish off (`is_active = false`) and the customer is asked to swap.
4. Pickup → fee 0. Delivery → Cocoa asks the Admins group "Delivery fee for <address>?" with ฿20 / ฿29 buttons, or an admin replies to that message with a number.
5. Bot sends the summary (dishes, prices from the menu, fee, total) and the QR image (placeholder: Mint's Telegram profile photo).
6. Customer sends a photo → bot says "slip received"; Cocoa posts the slip to the Admins group with a **Paid** button.
7. Paid → the order is created on the POS (paid by QR, delivery or takeaway, ticket queued), the customer is found or created by Messenger ID, and the bot sends the status link.
8. When the order is marked Delivered, the bot tells the customer (with the proof photo when there is one).

Every Telegram message in this test starts with `[TEST]`.

Out (later): Staff group, speaker, learning loop, Settings screens, closed hours, quiet-when-a-person-types, automatic fee for nearby regulars, cancelling/changing after paying (handover only).

## Data
- `customers.messenger_psid` (unique) and `messenger_name`.
- `bot_orders`: psid, status (`collecting`, `stock_wait`, `fee_wait`, `pay_wait`, `slip_wait`, `placed`, `delivered`, `handover`), items (jsonb: menu_item_id, name, quantity, price, note), fulfilment (`delivery`/`pickup`), address, fee, pending stock ids, Telegram message id for the fee question, slip url, order_id. One open draft per psid. Service role only.
- `bot_place_order(draft_id)`: service-role-only SQL function. Creates the order like `create_order` does (same `apply_order_fields`, `write_order_lines`, `enqueue_kitchen_ticket`), paid by QR, `created_by_name` "Messenger bot", makes the status-link token, links the draft. Idempotent per draft.
- Delivered: an `orders` trigger calls the messenger function through pg_net (like `telegram_post`), reusing the vault `project_url` and `telegram_secret`.

## Function
- `messenger` keeps the Meta webhook and gains two internal routes: `/messenger/telegram` (Cocoa's webhook: button taps and replies, checked with Telegram's secret-token header) and `/messenger/event` (from the database, `x-telegram-secret`).
- Pure step logic in `flow.ts` (tested): matching Gemini's dish names to menu rows, what the next step is, summary text, Telegram texts.
- Gemini returns JSON (response schema): intent, items [{name, quantity, note}], fulfilment, address, reply.

## Done when
Damian, from his own account, can go: order → stock ✅ in Admins → fee button → summary + QR → slip → Paid → order visible in the local POS + status link → mark Delivered locally → "delivered" message. Unit + pgTAP tests pass.
