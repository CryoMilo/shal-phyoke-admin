import useOrderStore from "../../../stores/orderStore";
import { Button } from "../../ui/Button";
import { formatBaht } from "../../../utils/money";

// Process, Save to draft and Clear: the panel's footer on desktop, the sheet's footer on phones.
const OrderActions = ({ processOrder, isProcessing, newVersion }) => {
	const cart = useOrderStore((s) => s.cart);
	const orderType = useOrderStore((s) => s.orderType);
	const name = useOrderStore((s) => s.customerInfo?.name);
	const total = useOrderStore((s) => s.getTotalAmount());
	const clearCart = useOrderStore((s) => s.clearCart);
	const saveCurrentToDraft = useOrderStore((s) => s.saveCurrentToDraft);
	// A combo whose steps changed since it was picked can't be sent until it's picked again.
	// Delivery and Pickup need the customer's name: someone comes back for it, or it goes out to them.
	const invalid = ((orderType === "delivery" || orderType === "pickup") && !name?.trim()) || cart.some((l) => l.choicesStale);

	return (
		<div className="w-full space-y-2">
			<Button
				block
				loading={isProcessing}
				disabled={cart.length === 0 || isProcessing || invalid || newVersion}
				onClick={processOrder}
				className="h-[52px] text-base">
				{newVersion ? "Reload to place orders" : isProcessing ? "Processing…" : `Process order · ${formatBaht(total)}`}
			</Button>
			<div className="flex gap-2">
				<Button
					variant="secondary"
					className="flex-1"
					onClick={saveCurrentToDraft}
					disabled={cart.length === 0 || isProcessing || invalid}>
					Save to draft
				</Button>
				<Button variant="danger" className="flex-1" onClick={clearCart} disabled={isProcessing}>
					Clear
				</Button>
			</div>
		</div>
	);
};

export default OrderActions;
