import { useEffect, useState } from "react";
import { Sheet } from "../../ui/Sheet";
import { Button } from "../../ui/Button";
import { formatBaht } from "../../../utils/money";
import { ChoiceTile } from "../../ui/ChoiceTile";

const row =
  "press flex min-h-[52px] w-full items-center justify-between gap-3 border-b border-base-200 text-left text-[15px]";
const box = (on) =>
  `size-[22px] flex-none rounded-selector border-2 ${on ? "border-primary bg-primary" : "border-base-300"}`;
const step =
  "press flex size-12 items-center justify-center rounded-field bg-primary/20 text-xl";

// Pick add-ons and a quantity for a dish that has them. Same rules as before: a required add-on can't be skipped.
// A menu group (2026-12-23) opens here too: pick one of its items first (nothing picked when it opens), then that item's add-ons.
const AddonSheet = ({ item, open, onClose, onConfirm }) => {
  const group = item?.isGroup ? item : null;
  const [member, setMember] = useState(null);
  const base = group ? member : item;
  const extras = base?.extras || [];
  const allowNone = !base?.requires_addon;
  const [picked, setPicked] = useState([]);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (!open) return;
    setQuantity(1);
    setMember(null);
    setPicked(!allowNone && extras[0] ? [extras[0]] : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item]);

  // Another flavour: keep the add-ons it also has, and its required one if none are left.
  const pickMember = (m) => {
    setMember(m);
    const next = m.extras || [];
    setPicked((p) => {
      const kept = p.filter((x) => next.some((e) => e.id === x.id));
      return kept.length || !m.requires_addon || !next[0] ? kept : [next[0]];
    });
  };

  const toggle = (x) =>
    setPicked((p) =>
      p.some((e) => e.id === x.id) ? p.filter((e) => e.id !== x.id) : [...p, x],
    );
  const canAdd = !!base && (allowNone || picked.length > 0);
  const each =
    Number(base?.price || 0) +
    picked.reduce((n, x) => n + Number(x.unit_price || 0), 0);

  const add = () =>
    canAdd &&
    onConfirm({
      ...(group && { item: base }), // a group adds the item picked
      note: null,
      extras: picked.map((x) => ({
        menu_item_id: x.id,
        name_burmese: x.name_burmese,
        unit_price: x.unit_price,
        quantity: 1,
      })),
      quantity,
    });

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={item?.name_burmese ?? ""}
      description={group ? "Pick one, then its add-ons" : item?.name_english || undefined}
      footer={
        group ? (
          <>
            <Button variant="danger" onClick={onClose}>
              Cancel
            </Button>
            <Button className="flex-[1.6]" disabled={!canAdd} onClick={add}>
              {base ? `Add to order · ${formatBaht(each * quantity)}` : "Add to order"}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={!canAdd} onClick={add}>
              Add · {formatBaht(each * quantity)}
            </Button>
          </>
        )
      }
    >
      {group && (
        <section className="border-b border-base-200 pb-3">
          <p className="text-xs font-semibold text-muted">Pick one</p>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Pick one">
            {group.members.map((m) => (
              <span key={m.id} className={m.out ? "pointer-events-none opacity-50 line-through" : ""}>
                <ChoiceTile selected={member?.id === m.id} onToggle={() => !m.out && pickMember(m)}>
                  {m.name_burmese}
                  <span className="text-xs opacity-75">{formatBaht(m.price)}</span>
                </ChoiceTile>
              </span>
            ))}
          </div>
        </section>
      )}
      {group && !base && (
        <p className="mt-3 rounded-field border-[1.5px] border-dashed border-base-300 px-3 py-3 text-center text-sm text-muted">
          Its add-ons show here once you pick one
        </p>
      )}
      {group && base && extras.length > 0 && (
        <p className="mt-3 text-xs font-semibold text-muted">{base.name_burmese} · add-ons</p>
      )}
      {base && !group && extras.length === 0 && (
        <p className="py-4 text-sm text-muted">
          All add-on choices are currently unavailable.
        </p>
      )}
      {base && extras.length > 0 && allowNone && (
        <button type="button" className={row} onClick={() => setPicked([])}>
          <span>No add-on</span>
          <span className={box(picked.length === 0)} />
        </button>
      )}
      {extras.map((x) => {
        const on = picked.some((e) => e.id === x.id);
        return (
          <button
            key={x.id}
            type="button"
            aria-pressed={on}
            className={row}
            onClick={() => toggle(x)}
          >
            <span>{x.name_burmese || x.name_english}</span>
            <span className="flex items-center gap-3">
              <span className="text-sm text-muted">+฿{x.unit_price || 0}</span>
              <span className={box(on)} />
            </span>
          </button>
        );
      })}
      <div className="mt-5 flex items-center justify-center gap-5">
        <button
          type="button"
          aria-label="Less"
          className={step}
          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
        >
          −
        </button>
        <span className="w-8 text-center text-2xl font-semibold tabular-nums">
          {quantity}
        </span>
        <button
          type="button"
          aria-label="More"
          className={step}
          onClick={() => setQuantity((q) => q + 1)}
        >
          +
        </button>
      </div>
    </Sheet>
  );
};

export default AddonSheet;
