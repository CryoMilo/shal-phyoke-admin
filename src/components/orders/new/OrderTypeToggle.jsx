import useOrderStore from "../../../stores/orderStore";

// Dine in is the default, so it has no button: Takeaway (and Delivery for admins) toggle on and off.
const OrderTypeToggle = ({ isAdmin, className = "" }) => {
	const orderType = useOrderStore((s) => s.orderType);
	const setOrderType = useOrderStore((s) => s.setOrderType);
	const types = isAdmin ? ["takeaway", "delivery"] : ["takeaway"];
	const label = { takeaway: "Takeaway", delivery: "Delivery" };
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
						className={`press h-12 flex-1 rounded-field px-4 text-[15px] font-medium transition-colors ${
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
