# Order status link (side quest, 2026-12-08) — design

Approved by Damian in chat ("That settles it. Start building") after the mockup
`.superpowers/brainstorm/56499-1796718828/content/track-link.html`.

## Intent
Staff copy an expiring, read-only link from a takeaway or delivery order in Active orders and send it to the
customer on Messenger. The customer sees where the order is, live, without asking the shop. Staff can attach
a proof photo from the order pop-up.

## Decisions (Damian)
- Lives in this repo. Takeaway pickups are ordinary Takeaway orders; Grab Express / Bolt Send rides are Delivery
  orders. Dine-in gets no link.
- Statuses: a new order is "Cooking" (pending) by default; no extra cooking button. Staff tap **Out for
  delivery** (delivery) or **Ready** (takeaway). Add `ready` to the status enum.
- The page updates in real time, but must not build up egress.
- Neo-brutalist design from the mockup, logo at the top, emoji illustrations for now.
- Burmese by default; English and Thai from a switch at the top right.
- Unpaid at Out for delivery / Ready: a "Pay ฿X" step joins the progress. No separate payment card.
- Messenger icon left of "Message us on Messenger".
- Proof photos: upload a file or use the camera, from the admin order pop-up only. In-house delivery: proof of
  delivery. Grab/Bolt: proof of pickup. Deleted 20 minutes after the order completes; a Supabase bucket.

## Design
- **Steps.** Delivery: Cooking → Out for delivery (Grab/Bolt: Picked up by rider) → [Pay ฿X] → Delivered.
  Takeaway: Cooking → Ready to collect → [Pay ฿X] → Collected. Cancelled shows its own screen.
  While cooking, an estimate from the same kitchen-load maths the POS uses.
- **Link.** `order_links(order_id, token)`: 24 random bytes, base64url, made on first copy. Valid while the order is
  open (at most 24 h from creation), and until 20 min after it completes. A cancelled order's link ends at once.
- **Read path.** `get_order_status(token)`: security definer, callable by anon, returns one JSON object for a valid
  token (or `{expired:true}` / null). The orders table stays closed to anon.
- **Real time without egress.** A trigger sends an empty broadcast on the public topic `track:<token>` when the
  status, payment, proof or ride link changes. The page refetches the RPC on a message (merged within 1 s), when it
  becomes visible again, and never polls. It stays on the channel until the link expires (so a removed photo shows), then leaves it.
- **Photos.** Public bucket `order-proofs`, path `<order_id>/<uuid>.jpg`, resized in the browser (1280 px JPEG) before
  upload. Only POS accounts can write. `set_order_proof` stores the path. `orders.closed_at` records completion or
  cancellation; a pg_cron job (every 5 min, only when something is due) calls the `purge-proofs` edge function via
  pg_net, which deletes the files through the Storage API and clears the path. The SQL itself can't delete storage files.
- **Grab vs Bolt.** `delivery_provider` keeps `bolt` for any outside ride (no Grab value). The pasted share link
  (`set_ride_link`) decides the "Track your Grab/Bolt rider" button. Rider name for in-house trips comes from the trip.
- **Page.** A second Vite entry `track.html` (`src/track/`), served at `/track/<token>` (Netlify redirect, dev
  middleware), with its own small bundle: supabase-js, React, its own CSS. No login.
- **Staff.** In the takeaway/delivery pop-up: Ready / Out for delivery button, Copy status link, ride link field
  (Bolt orders), proof photo (Take photo / Choose photo, thumbnail, Replace, Remove). Card badges show Ready /
  On the way. Ready orders stay in Active orders and leave the kitchen load.

## Production
New migrations (enum value, columns, table, functions, bucket, pg_net, cron) and the edge function are tested on
the local stack only. Production needs Damian's go, after 22:00 Mon–Sat or Sunday, plus two vault secrets
(`project_url`, `purge_proofs_secret`) and the function secret `PURGE_PROOFS_SECRET`.

## Build order
1. Migration A: `ready` enum value. Migration B: columns, `order_links`, functions, broadcast, bucket, cron. pgTAP.
2. `purge-proofs` edge function.
3. Admin: api/queries, pop-up sections, card badges, tests.
4. Customer page: steps logic (unit tests), i18n, page, entry, redirects.
5. Full suite, Opus review of the branch, docs, PR.
