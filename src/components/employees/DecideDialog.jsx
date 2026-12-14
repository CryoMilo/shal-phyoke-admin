import { useState } from "react";
import { Sheet } from "../ui/Sheet";
import { Field } from "../ui/Field";
import { Button } from "../ui/Button";
import { DeductCheck } from "./TimeOffForm";
import { useDecideRequest } from "../../queries/employees";
import { requestDates } from "./employeeLogic";

// Approve (with "Take it off their pay") or decline (with an optional reason) a waiting request.
// group: from groupRequests; decision: "approved" | "declined".
const DecideDialog = ({ group, decision, name, onClose }) => {
	const [deducted, setDeducted] = useState(true);
	const [reason, setReason] = useState("");
	const decide = useDecideRequest();
	const approve = decision === "approved";
	const go = async () => {
		await decide.mutateAsync({ row: group.first, status: decision, deducted, declineReason: reason });
		onClose();
	};
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={`${approve ? "Approve" : "Decline"} ${name}`}
			description={requestDates(group)}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Cancel
					</Button>
					<Button variant={approve ? "primary" : "danger"} loading={decide.isPending} onClick={go}>
						{approve ? "Approve" : "Decline"}
					</Button>
				</>
			}>
			{approve ? (
				<DeductCheck checked={deducted} onChange={setDeducted} />
			) : (
				<Field label="Reason (optional, they see it)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Two people already off" />
			)}
		</Sheet>
	);
};

export default DecideDialog;
