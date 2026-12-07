import { useEffect, useState } from "react";
import { Sheet } from "../../ui/Sheet";
import { Button } from "../../ui/Button";
import { formatBaht } from "../../../utils/money";

const row =
  "press flex min-h-[52px] w-full items-center justify-between gap-3 border-b border-base-200 text-left text-[15px]";
const box = (on) =>
  `size-[22px] flex-none rounded-selector border-2 ${on ? "border-primary bg-primary" : "border-base-300"}`;
const step =
  "press flex size-12 items-center justify-center rounded-field bg-primary/20 text-xl";

// Pick add-ons and a quantity for a dish that has them. Same rules as before: a required add-on can't be skipped.
const AddonSheet = ({ item, open, onClose, onConfirm }) => {
  const extras = item?.extras || [];
  const allowNone = !item?.requires_addon;
  const [picked, setPicked] = useState([]);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (!open) return;
    setQuantity(1);
    setPicked(!allowNone && extras[0] ? [extras[0]] : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item]);

  const toggle = (x) =>
    setPicked((p) =>
      p.some((e) => e.id === x.id) ? p.filter((e) => e.id !== x.id) : [...p, x],
    );
  const canAdd = allowNone || picked.length > 0;
  const each =
    Number(item?.price || 0) +
    picked.reduce((n, x) => n + Number(x.unit_price || 0), 0);

  const add = () =>
    canAdd &&
    onConfirm({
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
      description={item?.name_english || undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!canAdd} onClick={add}>
            Add · {formatBaht(each * quantity)}
          </Button>
        </>
      }
    >
      {extras.length === 0 && (
        <p className="py-4 text-sm text-muted">
          All add-on choices are currently unavailable.
        </p>
      )}
      {allowNone && (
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
