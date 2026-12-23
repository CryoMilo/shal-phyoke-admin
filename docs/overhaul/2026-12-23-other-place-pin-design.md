# Order App · Other place with a location pin

Approved by Damian 2026-12-23 (mockup: claude.ai artifact "Order App · Other place with location mockup").

## Why
For a place outside the nearby list, staff need the customer's exact point to check the Bolt price. Typed addresses are hard to turn into a point. Staff already paste plus codes (QJ8V+C2 Bangkok) into Bolt.

## What
- "New place" becomes **Other**, described "Deliver with Bolt/Grab · the shop works out the fee".
- Choosing Other folds the nearby places into one button (count and lowest fee); tapping it opens them again.
- Under Other: a small OpenStreetMap map with a pin and a "use my location" button. The pin can be dragged; the plus code under the map follows it, shown as `QJ8V+C2 Bangkok`.
- No location (refused, failed): the map starts at the shop and a note says to move the pin or write the address. The order still goes through with the typed address only.
- The address box stays required; its placeholder becomes "Building name or Address".
- Staff see the code large on the order request, with Copy and Open in Maps, above the address.

## Approaches
1. Location button only (no map): smallest, but nothing to fall back on when the phone's location fails inside Messenger.
2. Location button plus a draggable map: works without GPS and lets the pin be set at the door. **Chosen.**
Search by place name was left out: Damian's goal is the customer's own point.

## How
- Plus codes are worked out in the page (open standard, no service). Short form against central Bangkok, with " Bangkok" appended; the full code when farther than ~30 km.
- Map: Leaflet with OpenStreetMap tiles and their attribution, loaded only when Other is chosen.
- New column `bot_orders.plus_code` (format-checked), saved by Pillow's place step for an Other delivery only, returned in `order_requests`.
- Not on the kitchen ticket: the printed address (print-bridge reads `delivery_address`) is unchanged.
- Not now: the code on the active order card after Paid, and remembering it with the saved place.
