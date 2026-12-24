# Staff check-in: design (approved by Damian 2026-12-24, rules changed since; mockup approved, plan written)

**Why:** know when each employee arrives and leaves, without a colleague checking in for someone at home.

**Damian's decision (2026-12-24):** a fixed QR, a Wi-Fi + location check before the scan, and logout detection, "for now". Later the same day: staff are told nothing about the checks, failures go to admins for approval, and one phone per account (this replaces the separate logout and new-phone rules).

## Approaches considered
- Cards: ruled out by Damian, staff would leave them with colleagues.
- Face/fingerprint clock: the only option that proves the person; costs money, POS connection untested. The next step if this one is cheated.
- Changing QR on a screen: needs a screen; adds little once Wi-Fi and location are checked.
- **Picked: fixed QR + Wi-Fi, location as backup, one phone per account.** No new hardware.

## A normal day
1. Staff open the POS on their own phone and tap **Check in** (later **Check out**).
2. The server quietly checks the shop Wi-Fi. If that fails, it checks location.
3. If either passes, the camera opens and they scan the printed QR. The server repeats the check and saves its own time, never the phone's.
4. If both fail, they only see "Contact an admin", and a request goes to Employees > Check-ins.

## Rules (changed by Damian 2026-12-24)
- **Staff are never told** about the Wi-Fi or location check, or why a check-in failed. Admins see the reasons.
- **Wi-Fi is always checked:** the shop laptop reports in every minute, so the server knows the shop's current internet address. The phone's address must match. If the laptop has been silent for over 10 minutes this check can't pass.
- **Location is optional, a backup:** asked for only when Wi-Fi fails, so most people never see the phone's own location box (we can't hide that box). Within about 150 m passes; the check-in is saved and marked "Location only" for admins. (Confirmed by Damian 2026-12-24.)
- **Both fail:** a request with the time they asked. Approve saves that time; Decline saves nothing.
- **One phone per staff account:** the first phone they check in with. Any other phone, or a phone that belongs to someone else, gives the same "Contact an admin" and a request. An admin removes the old phone when someone changes it. This limits check-in only, not logging in to the POS.
- **Fixed QR:** one printed code, which an admin can replace. It can be photographed, so it proves nothing by itself.
- **Flat phone:** an admin adds the time by hand, marked as added by them.
- **No check-out** by closing: marked "No check-out". Times are never guessed.

## What it does not stop
- Someone leaving their own unlocked phone, logged in, at the shop.
- A fake-location app, when Wi-Fi fails: it passes as "Location only", so admins should look at those.

## Not included
Lateness, pay and reward changes; photos; face or fingerprint; alerts.

## What gets built
- Database: check-ins, phones, shop spot and address. Staff read only their own; only server functions write.
- POS: Check in / Check out on My Profile, the scanner, the admin's daily list, and setup (spot, QR print, phones).
- print-bridge: one small call a minute. Nothing about printing or `print_jobs` changes.

## Test first, in the shop
With two or three staff phones on the shop Wi-Fi: does the server see the same address for them and the laptop? Some providers, and phones using newer (IPv6) addresses, can differ. If it fails, the Wi-Fi rule must change before anything else is built.
