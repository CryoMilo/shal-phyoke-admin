# "Name 1234" duplicates (2026-12-24)

Read-only check on production, 24 Dec 2026, 05:4x Bangkok:

1. Customers on a Messenger chat whose name ends in a space and the last 4 characters of their own Messenger id: **none**.
2. Any customer named "<name> <4 digits>" with a plain "<name>" customer at the same address: **none**.

Nothing to merge by hand. From this release on, a clash makes `<name> #2`, `#3` and so on instead.
