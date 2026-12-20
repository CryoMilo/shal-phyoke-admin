# Messenger flow test: plan

Spec: `2026-12-21-messenger-flow-test-design.md`. Branch `feat/messenger-bot`. Executed inline (Native).

## Global constraints
- Local stack only; no production change. Telegram texts start with `[TEST]`, all to `ADMIN_CHAT_ID` via Cocoa.
- Prices and totals come from the database, never from Gemini.
- Never print secrets. Never say "rider".

## Task 1: database (`20261221110000_messenger_flow.sql`, `messenger_flow.test.sql`)
- `customers.messenger_psid text unique`, `messenger_name text`.
- `bot_orders` (see spec), RLS on, no policies, revoked from anon/authenticated; partial unique index: one open draft per psid (status not in placed/delivered/handover).
- `bot_place_order(p_draft uuid) returns jsonb {order_id, order_number, token}`: service role only (revoke from public/anon/authenticated). Finds or creates the customer by psid, inserts the order (`client_request_id` = draft id, paid, method qr, `created_by_name` 'Messenger bot'), `apply_order_fields`, `write_order_lines` (lines from draft items, delivery_fee), `enqueue_kitchen_ticket`, `order_links` token; sets draft placed + order_id. Second call returns the same order.
- Trigger on `orders` after update of `delivered_at` (null → set) where a `bot_orders` row has that order: `net.http_post` to `/functions/v1/messenger/event` with `x-telegram-secret`, body `{kind:'delivered', order_id}`.
- pgTAP: anon/authenticated can't call `bot_place_order` or read `bot_orders`; place creates order + lines + total incl. fee + token + customer; repeat returns same order; delivered queues one request.

## Task 2: `flow.ts` + `flow.test.ts`
- `matchItems(read, dishes) -> { items, unknown, soldOut }` (exact name_burmese / name_english / alias match, trimmed, case-insensitive).
- `mergeItems(current, add)`.
- `nextStep(draft, dishes) -> 'need_items' | 'need_fulfilment' | 'need_address' | 'stock_check' | 'fee' | 'summary'`.
- `summaryText(draft) -> string` (lines with ฿, fee, total).
- `tg` texts: stockQuestion, feeQuestion, slipPost, paidDone (all `[TEST]`); `parseCallback(data)` for `s:<draft>:<item>:y|n`, `f:<draft>:<fee>`, `p:<draft>`.

## Task 3: Gemini read (`gemini.ts`)
- `readMessage(history, menu, draft) -> { intent, items, fulfilment, address, reply }` with `responseSchema`; 30 s limit; null on failure.

## Task 4: Telegram (`telegram.ts`)
- `cocoa(method, body)`; `/messenger/telegram` route: secret-token check, callback queries (stock y/n, fee, paid), replies to the fee question (number → fee).

## Task 5: wire `index.ts`
- Customer text: Gemini read → update draft → act on `nextStep`. Photo in `pay_wait` → slip flow. Messenger sends: text, image (QR via Mint's photo, uploaded as attachment), status link (`APP_URL` env, default `http://localhost:5173`).
- `/messenger/event` delivered → message (+ proof photo).

## Task 6: run it
- Local vault `project_url`/`telegram_secret` present; `TELEGRAM_WEBHOOK_SECRET` in .env; set Cocoa's webhook to the tunnel with that secret; Damian runs the flow; afterwards delete Cocoa's webhook.
