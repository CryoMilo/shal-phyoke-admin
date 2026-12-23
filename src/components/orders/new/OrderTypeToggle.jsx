import useOrderStore from "../../../stores/orderStore";

// Dine in is the default, so it has no button: Takeaway, Pickup (and Delivery for admins) toggle on and off.
// compact: the small size used inside the cart.
const OrderTypeToggle = ({ isAdmin, compact = false, className = "" }) => {
	const orderType = useOrderStore((s) => s.orderType);
	const setOrderType = useOrderStore((s) => s.setOrderType);
	const types = isAdmin ? ["takeaway", "pickup", "delivery"] : ["takeaway", "pickup"];
	const label = { takeaway: "Takeaway", pickup: "Pickup", delivery: "Delivery" };
	return (
		<div className={`flex gap-2 ${className}`}>
			{types.map((t) => {
				const on = orderType === t;
				return (
					<button
						key={t}
						type="button"
						aria-pressed={on}
						onClick={() => setOrderType(on ? "dine_in" : t)}
						className={`press rounded-field font-medium transition-colors ${
							compact ? "h-9 px-3 text-sm" : "h-12 flex-1 px-4 text-[15px]"
						} ${
							on ? "bg-primary font-semibold text-primary-content" : "border border-base-300 bg-base-100"
						}`}>
						{label[t]}
					</button>
				);
			})}
		</div>
	);
};

export default OrderTypeToggle;
