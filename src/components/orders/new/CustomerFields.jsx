import useOrderStore from "../../../stores/orderStore";
import { Field } from "../../ui/Field";
import DeliverTo from "./DeliverTo";

// What the order type asks for, right under its buttons: Takeaway a name, Delivery the address.
// A gray box keeps them apart from the menu.
const CustomerFields = ({ className = "" }) => {
	const orderType = useOrderStore((s) => s.orderType);
	const name = useOrderStore((s) => s.customerInfo?.name || "");
	const setCustomerInfo = useOrderStore((s) => s.setCustomerInfo);
	if (orderType !== "delivery" && orderType !== "takeaway") return null;
	return (
		<div data-testid="customer-fields" className={`rounded-box bg-base-200 p-3 ${className}`}>
			{orderType === "delivery" ? (
				<DeliverTo />
			) : (
				<Field
					size="sm"
					label="Customer name (optional)"
					className="mb-0"
					value={name}
					onChange={(e) => setCustomerInfo((prev) => ({ ...prev, name: e.target.value }))}
				/>
			)}
		</div>
	);
};

export default CustomerFields;
