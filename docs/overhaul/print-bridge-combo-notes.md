# Print bridge: combo dishes as bullets (to do after the admin work)

Repo: /Users/damianaung/Code/print-bridge (index.js is the kitchen printer; test-render.js previews).
Design: docs/overhaul/phase4-combos-design.md.

## What the admin side will send

Nothing about the `print_jobs` columns changes. Each entry of `items` keeps
`name, qty, price, extra_price, final_price, note`, and gains:

```json
"children": [
  { "name": "မုန့်ဟင်းခါး (ပွဲသေး)", "qty": 1, "note": "no onion" },
  { "name": "လက်ဖက်ရည်", "qty": 1, "note": null }
]
```

- The list is empty, or missing, for items that aren't combos.
- `note` still carries everything flattened (extras, then the dishes joined with " + ", then the free text). That way a bridge that hasn't been updated prints exactly what it prints today.

## The change in the bridge

In the item loop (index.js about lines 361–391, and the same in test-render.js about lines 182–205):

1. If `item.children?.length`, print each child under the item line:
   - `printBurmese(`  • ${child.qty > 1 ? child.qty + " x " : ""}${child.name}`)`
   - then, when the child has a note: `printBurmese(`      -> ${child.note}`, { fontSize: 20 })`.
2. With children present, the item's `-> note` line prints only the item's own part: extras and the free text, without the dishes. The admin can send that part as a separate field, `own_note`, so the bridge doesn't have to split the string. Use `item.own_note ?? item.note`.
3. Without children, nothing changes.

So the admin should send `own_note` alongside `children`. That's one more small field, still ignored by old bridges.

## Check before shipping

- Run `node test-render.js` with a combo job and a plain job, and compare both against today's output. The plain one must match byte for byte.
- `fake-printer.js` end to end.
- Ship in the closed-shop window, after the admin release that starts sending `children`.
