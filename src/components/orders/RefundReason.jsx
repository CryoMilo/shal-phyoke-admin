import { Field } from "../ui/Field";

export const RefundReason = ({ value, onChange }) => (
	<Field
		label="Reason for the refund"
		size="sm"
		className="w-full"
		value={value}
		onChange={(e) => onChange(e.target.value)}
		autoFocus
		maxLength={200}
	/>
);
