import { useEffect, useState } from "react";
import { Segmented } from "../../ui/Segmented";
import { MoneyInput } from "../../ui/Field";
import { Money } from "../../ui/Money";
import { changeDue } from "./newOrderLogic";

const METHODS = [
  { value: "cash", label: "Cash" },
  { value: "qr", label: "QR" },
];
const BILLS = [50, 100, 500, 1000];

// Cash (received and change) or the shop's QR, before the payment method is set on the order.
const PaymentForm = ({ id, amount, method, onMethod, onConfirm }) => {
  const [received, setReceived] = useState("");
  const [qrMissing, setQrMissing] = useState(false);
  useEffect(() => setReceived(""), [amount, method]);
  const due = changeDue(amount, received);

  return (
    <form
      id={id}
      onSubmit={(e) => {
        e.preventDefault();
        onConfirm();
      }}
    >
      <Segmented options={METHODS} value={method} onChange={onMethod} />
      <div className="py-4 text-center">
        <p className="text-sm text-muted">Total</p>
        <Money value={amount} className="text-4xl font-bold text-secondary" />
      </div>
      {method === "cash" ? (
        <>
          <MoneyInput
            label="Cash received"
            autoFocus
            value={received}
            onChange={(e) => setReceived(e.target.value.replace(/[^\d.]/g, ""))}
          />
          <div className="grid grid-cols-5 gap-1.5">
            <button
              type="button"
              onClick={() => setReceived(String(Number(amount)))}
              className="press h-11 rounded-field border border-base-300 text-sm font-medium"
            >
              Exact
            </button>
            {BILLS.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setReceived(String(b))}
                className="press h-11 rounded-field border border-base-300 text-sm"
              >
                ฿{b}
              </button>
            ))}
          </div>
          {due && (
            <div
              className={`mt-3 flex items-center justify-between rounded-box px-4 py-3 ${
                due.enough
                  ? "bg-success/10 text-success"
                  : "bg-warning/10 text-warning"
              }`}
            >
              <span className="text-[15px]">
                {due.enough ? "Change" : "Amount remaining"}
              </span>
              <Money value={due.amount} className="text-xl font-bold" />
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center">
          {qrMissing ? (
            <p className="py-10 text-sm text-muted">QR image not found</p>
          ) : (
            <img
              src="/payment.jpg"
              alt="Shop QR code"
              onError={() => setQrMissing(true)}
              className="w-full max-w-[220px] rounded-box shadow-card"
            />
          )}
          <p className="mt-2 text-sm text-muted">Show this to the customer</p>
        </div>
      )}
    </form>
  );
};

export default PaymentForm;
