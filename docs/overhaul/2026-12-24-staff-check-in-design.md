# Staff check-in: design (approved by Damian 2026-12-24)

**Why:** know when each employee arrives and leaves, without a colleague checking in for someone at home.

**Damian's decision (2026-12-24):** a fixed QR, a Wi-Fi + location check before the scan, and logout detection, "for now".

## Approaches considered
- Cards: ruled out by Damian, staff would leave them with colleagues.
- Face/fingerprint clock: the only option that proves the person; costs money, POS connection untested. The next step if this one is cheated.
- Changing QR on a screen: needs a screen; adds little once Wi-Fi and location are checked.
- **Picked: fixed QR + Wi-Fi + location + logout detection.** No new hardware.

## A normal day
1. Staff open the POS on their own phone and tap **Check in** (later **Check out**).
2. The app checks two things: the phone is on the shop's internet, and it is within about 150 m of the shop. Both must pass before the camera opens.
3. They scan the printed QR. The server repeats both checks and saves its own time, never the phone's.
4. The admin sees today's list: in, out, not in yet, and anything marked "Check this".

## Rules
- **Wi-Fi:** the shop laptop reports in every minute, so the server always knows the shop's current internet address. The phone's address must match it. If the laptop has been silent for over 10 minutes the Wi-Fi check can't pass, so the check-in is saved on location alone and marked.
- **Location:** an admin saves the shop's spot once, standing in the shop.
- **Fixed QR:** one printed code, which an admin can replace. It can be photographed, so it proves nothing by itself; Wi-Fi and location do the work.
- **Logout detection:** each phone gets its own id, which stays when someone logs out. The first phone an employee checks in with becomes theirs.
  - A phone that already belongs to someone else: refused, and the admin sees who tried on whose phone.
  - A new or wiped phone: saved, marked, and the admin approves the change.
  - Logged in less than 30 minutes before the check-in: saved and marked.
- **Can't check in** (flat phone, no signal): an admin adds the time by hand, marked as added by them.
- **No check-out** by closing: marked "No check-out". Times are never guessed.

## What it does not stop
- Someone leaving their own unlocked phone, logged in, at the shop. Nothing here can see that.
- A fake-location app beats the location check, but not the Wi-Fi check.

## Not included
Lateness, pay and reward changes; photos; face or fingerprint; alerts.

## What gets built
- Database: check-ins, phones, shop spot and address. Staff read only their own; only server functions write.
- POS: Check in / Check out on My Profile, the scanner, the admin's daily list, and setup (spot, QR print, phones).
- print-bridge: one small call a minute. Nothing about printing or `print_jobs` changes.

## Test first, in the shop
With two or three staff phones on the shop Wi-Fi: does the server see the same address for them and the laptop? Some providers, and phones using newer (IPv6) addresses, can differ. If it fails, the Wi-Fi rule must change before anything else is built.
