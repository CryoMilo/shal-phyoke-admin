import useOrderStore from "../../../stores/orderStore";
import { Field } from "../../ui/Field";
import DeliverTo from "./DeliverTo";

// What the order type asks for, right under its buttons: Takeaway a name, Delivery the address.
// A gray box keeps them apart from the menu.
const CustomerFields = ({ className = "" }) => {
	const orderType = useOrderStore((s) => s.orderType);
	const name = useOrderStore((s) => s.customerInfo?.name || "");
	const setCustomerInfo = useOrderStore((s) => s.setCustomerInfo);
	if (orderType === "delivery")
		return (
			<div className={className}>
				<DeliverTo />
			</div>
		);
	if (orderType !== "takeaway") return null;
	return (
		<Field
			label="Customer name (optional)"
			className={`mb-0 ${className}`}
			value={name}
			onChange={(e) => setCustomerInfo((prev) => ({ ...prev, name: e.target.value }))}
		/>
	);
};

export default CustomerFields;
