import { useState } from "react";
import { format } from "date-fns";
import useOrderStore from "../../../stores/orderStore";
import { lineTotal } from "../../../utils/orderMath";
import { Sheet } from "../../ui/Sheet";
import { Button } from "../../ui/Button";
import { Money } from "../../ui/Money";
import { showToast } from "../../../utils/toastUtils";

const TYPE = { takeaway: "Takeaway", pickup: "Pickup", delivery: "Delivery" };

const draftTitle = (d) =>
  d.orderType === "dine_in" || !d.orderType
    ? d.tableNumber
      ? `Table ${d.tableNumber}`
      : "Dine in"
    : `${TYPE[d.orderType] ?? d.orderType}${d.customerInfo?.name ? ` · ${d.customerInfo.name}` : ""}`;

// Orders parked on this phone. Tap to load; Delete asks once.
const DraftsSheet = ({ open, onClose }) => {
  const drafts = useOrderStore((s) => s.drafts);
  const loadDraft = useOrderStore((s) => s.loadDraft);
  const deleteDraft = useOrderStore((s) => s.deleteDraft);
  const [confirming, setConfirming] = useState(null);

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Drafts"
      description="Parked orders on this phone"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {drafts.length === 0 && (
        <p className="py-6 text-center text-sm text-muted">No drafts</p>
      )}
      {drafts.map((d) => {
        const lines = (d.cart || []).map((l) => ({
          ...l,
          unit_price: l.unit_price ?? l.price,
          extras: l.extras || [],
        }));
        const count = lines.reduce((n, l) => n + l.quantity, 0);
        const amount = lines.reduce((n, l) => n + lineTotal(l), 0);
        const time = d.created_at
          ? format(new Date(d.created_at), "HH:mm")
          : "";
        return (
          <div
            key={d.id}
            className="flex min-h-16 items-center gap-2 border-b border-base-200"
          >
            <button
              type="button"
              className="press flex min-w-0 flex-1 items-center justify-between gap-3 py-3 text-left"
              onClick={() => {
                loadDraft(d);
                showToast.success("Draft restored");
                onClose();
              }}
            >
              <span className="min-w-0">
                <span className="block font-semibold">{draftTitle(d)}</span>
                <span className="block truncate text-xs text-muted">
                  {count} {count === 1 ? "item" : "items"}
                  {time && ` · ${time}`}
                  {d.notes && ` · “${d.notes}”`}
                </span>
              </span>
              <Money
                value={amount}
                className="flex-none font-semibold text-secondary"
              />
            </button>
            {confirming === d.id ? (
              <span className="flex flex-none gap-1">
                <button
                  type="button"
                  className="press h-10 rounded-field px-2 text-sm text-muted"
                  onClick={() => setConfirming(null)}
                >
                  Keep
                </button>
                <button
                  type="button"
                  className="press h-10 rounded-field bg-error/10 px-3 text-sm font-semibold text-error"
                  onClick={() => {
                    deleteDraft(d.id);
                    setConfirming(null);
                  }}
                >
                  Confirm
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="press h-10 flex-none px-2 text-sm text-error"
                onClick={() => setConfirming(d.id)}
              >
                Delete
              </button>
            )}
          </div>
        );
      })}
    </Sheet>
  );
};

export default DraftsSheet;
