import { useState } from "react";
import { Copy, Check } from "lucide-react";
import useOrderStore from "../../../stores/orderStore";
import { generateOrderDetailsText } from "../../../utils/orderUtils";
import { showToast } from "../../../utils/toastUtils";
import { copyText } from "../../../utils/clipboard";
import { Segmented } from "../../ui/Segmented";
import { Field } from "../../ui/Field";
import { fieldBox } from "../../ui/fieldStyles";
import { Money } from "../../ui/Money";
import WaitingTimeClock from "../../common/WaitingTimeClock";
import CartLine from "./CartLine";
import AmountRow from "./AmountRow";
import TablePicker from "./TablePicker";
import DeliverTo from "./DeliverTo";

const PAYMENTS = [
	{ value: "unpaid", label: "Unpaid" },
	{ value: "cash", label: "Cash" },
	{ value: "qr", label: "QR" },
];
const label = "mb-2 text-xs font-semibold text-muted";

// The current order: used in the desktop column and inside the phone's order sheet.
const OrderPanel = ({ onEditNote, onPay }) => {
	const s = useOrderStore();
	const subtotal = s.getSubtotal();
	const total = s.getTotalAmount();
	const [copied, setCopied] = useState(false);

	const copy = () => {
		if (s.cart.length === 0) return;
		const text = generateOrderDetailsText({
			cart: s.cart,
			customerInfo: s.customerInfo,
			orderType: s.orderType,
			tableNumber: s.tableNumber,
			subtotal,
			discountAmount: s.discountAmount,
			deliveryFee: s.deliveryFee,
			totalAmount: total,
			notes: s.notes,
		});
		copyText(text)
			.then(() => {
				setCopied(true);
				showToast.success("Order copied to clipboard!");
				setTimeout(() => setCopied(false), 2000);
			})
			.catch(() => showToast.error("Couldn't copy the order"));
	};

	return (
		<div className="space-y-4">
			<div className="flex items-center justify-between">
				<h2 className="text-lg font-bold text-secondary">Current order</h2>
				<button
					type="button"
					onClick={copy}
					disabled={s.cart.length === 0}
					className="press flex h-9 items-center gap-1.5 rounded-field border border-base-300 px-3 text-sm disabled:opacity-40">
					{copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
					{copied ? "Copied" : "Copy"}
				</button>
			</div>

			<div>
				{s.cart.length === 0 && <p className="py-6 text-center text-sm text-muted">No items yet</p>}
				{s.cart.map((line) => (
					<CartLine
						key={line.cart_id}
						line={line}
						onLess={() => s.updateQuantity(line.cart_id, -1)}
						onMore={() => s.updateQuantity(line.cart_id, 1)}
						onSplit={() => s.splitItem(line.cart_id)}
						onEditNote={onEditNote}
					/>
				))}
			</div>

			<div className="space-y-2">
				<div className="flex justify-between text-sm">
					<span className="text-muted">Subtotal</span>
					<Money value={subtotal} />
				</div>
				<AmountRow label="Discount" value={s.discountAmount} onChange={s.setDiscountAmount} />
				{s.orderType === "delivery" && (
					<AmountRow label="Delivery fee" value={s.deliveryFee} onChange={s.setDeliveryFee} tone="accent" />
				)}
				<div className="flex items-center justify-between border-t border-base-200 pt-2">
					<span className="text-lg font-bold">Total</span>
					<Money value={total} className="text-2xl font-bold text-secondary" />
				</div>
			</div>

			{s.orderType === "delivery" ? (
				<DeliverTo />
			) : (
				<TablePicker value={s.tableNumber} onChange={s.setTableNumber} />
			)}
			{s.orderType === "takeaway" && (
				<Field
					label="Customer name (optional)"
					className="mb-0"
					value={s.customerInfo?.name || ""}
					onChange={(e) => s.setCustomerInfo((prev) => ({ ...prev, name: e.target.value }))}
				/>
			)}

			<div>
				<p className={label}>Payment</p>
				<Segmented
					options={PAYMENTS}
					value={s.paymentMethod}
					onChange={(m) => (m === "unpaid" ? s.setPaymentMethod(m) : onPay(m))}
				/>
			</div>

			<Field label="Order notes" id="order-notes" className="mb-0">
				<textarea
					id="order-notes"
					rows={2}
					placeholder="General instructions…"
					className={`${fieldBox()} !h-auto min-h-16 py-2.5 outline-none`}
					value={s.notes}
					onChange={(e) => s.setNotes(e.target.value)}
				/>
			</Field>

			<WaitingTimeClock className="w-full" />
		</div>
	);
};

export default OrderPanel;
