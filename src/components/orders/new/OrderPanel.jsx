import useOrderStore from "../../../stores/orderStore";
import { Segmented } from "../../ui/Segmented";
import { Field } from "../../ui/Field";
import { fieldBox } from "../../ui/fieldStyles";
import { Money } from "../../ui/Money";
import WaitingTimeClock from "../../common/WaitingTimeClock";
import CartLine from "./CartLine";
import { SuggestionBar } from "../../notes/SuggestionBar";
import { useSuggestedNotes } from "../../notes/useSuggestedNotes";
import { replacePiece } from "../../../utils/noteSuggest";
import AmountRow from "./AmountRow";
import TablePicker from "./TablePicker";
import CopyOrderButton from "./CopyOrderButton";
import OrderTypeToggle from "./OrderTypeToggle";
import CustomerFields from "./CustomerFields";

const OrderNoteSuggestions = ({ value, onChange }) => (
	<SuggestionBar suggestions={useSuggestedNotes({ value })} value={value} onPick={(t) => onChange(replacePiece(value, t))} className="mt-2" />
);

const PAYMENTS = [
	{ value: "unpaid", label: "Unpaid" },
	{ value: "cash", label: "Cash" },
	{ value: "qr", label: "QR" },
];
const label = "mb-2 text-xs font-semibold text-muted";

// The current order: used in the desktop column and inside the phone's order sheet.
// bare: no heading row, for the phone sheet whose own header has the title and Copy.
// customerFields: false where the menu already shows them under its type buttons.
const OrderPanel = ({ onEditNote, onEditPicks, onPay, isAdmin = false, bare = false, customerFields = true }) => {
	const s = useOrderStore();
	const subtotal = s.getSubtotal();
	const total = s.getTotalAmount();
	return (
		<div className="space-y-4">
			{!bare && (
				<div className="flex items-center justify-between">
					<h2 className="text-lg font-bold text-secondary">Current order</h2>
					<CopyOrderButton />
				</div>
			)}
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
						onEditPicks={onEditPicks}
					/>
				))}
			</div>

			<div className="space-y-2">
				<div className="flex justify-between text-sm">
					<span className="text-muted">Subtotal</span>
					<Money value={subtotal} />
				</div>
				{/* Discounts are admin-only (the database refuses others); staff still see one an admin gave. */}
				{isAdmin ? (
					<AmountRow label="Discount" value={s.discountAmount} onChange={s.setDiscountAmount} />
				) : (
					s.discountAmount > 0 && (
						<div className="flex justify-between text-sm">
							<span className="text-muted">Discount</span>
							<Money value={-s.discountAmount} />
						</div>
					)
				)}
				{s.orderType === "delivery" && (
					<div>
						<AmountRow label="Delivery fee" value={s.deliveryFee} onChange={s.setDeliveryFee} tone="accent" />
						{s.customerInfo?.lastFee > 0 && <p className="mx-1 mt-1 text-xs text-muted">Last time ฿{s.customerInfo.lastFee}</p>}
					</div>
				)}
				<div className="flex items-center justify-between border-t border-base-200 pt-2">
					<span className="text-lg font-bold">Total</span>
					<Money value={total} className="text-2xl font-bold text-secondary" />
				</div>
			</div>

			<div className="space-y-2">
				<OrderTypeToggle isAdmin={isAdmin} compact />
				{s.orderType !== "delivery" && (
					<TablePicker
						label={s.orderType === "takeaway" ? "Buzzer" : "Table"}
						value={s.tableNumber}
						onChange={s.setTableNumber}
					/>
				)}
			</div>
			{customerFields && <CustomerFields />}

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
			<OrderNoteSuggestions value={s.notes} onChange={s.setNotes} />

			<WaitingTimeClock className="w-full" />
		</div>
	);
};

export default OrderPanel;
