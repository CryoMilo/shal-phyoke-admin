import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useStaffDirectory } from "../../queries/employees";
import { DEFAULT_TRIP_FEE } from "../../constants";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { ChoiceTile } from "../ui/ChoiceTile";

// Step 1 of recording a staff trip: who delivers and what they're paid. Step 2 picks the orders on the board.
const DeliveryTripSelectModal = ({ isOpen, onClose, onStartSelection }) => {
	const { data: employees = [], isPending } = useStaffDirectory();
	const [whoId, setWhoId] = useState("");
	const [tripFee, setTripFee] = useState(String(DEFAULT_TRIP_FEE));

	useEffect(() => {
		if (isOpen) {
			setWhoId("");
			setTripFee(String(DEFAULT_TRIP_FEE));
		}
	}, [isOpen]);

	const active = employees.filter((e) => e.is_active);
	const next = () => {
		const employee = active.find((e) => e.id === whoId);
		if (!employee) return;
		onStartSelection({ type: "staff", employee, tripFee: Number(tripFee) || DEFAULT_TRIP_FEE });
		onClose();
	};

	return (
		<Sheet
			open={isOpen}
			onOpenChange={(open) => !open && onClose()}
			title="Record delivery trip"
			description="Who is delivering? Then pick the orders."
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Cancel
					</Button>
					<Button onClick={next} disabled={!whoId} className="gap-1.5">
						Next: pick orders <ArrowRight size={16} aria-hidden />
					</Button>
				</>
			}>
			<div className="mb-4">
				<div className="block text-[13px] font-medium mb-1.5">Delivered by</div>
				{isPending && !active.length ? (
					<p className="text-sm text-muted py-4">Loading staff…</p>
				) : !active.length ? (
					<p className="text-sm text-muted py-4">No active staff. Add them in Employees.</p>
				) : (
					<div className="grid grid-cols-2 gap-2">
						{active.map((e) => (
							<ChoiceTile key={e.id} selected={whoId === e.id} onToggle={(on) => setWhoId(on ? e.id : "")} className="justify-start text-left">
								<span className="min-w-0">
									<span className="block truncate font-medium">{e.name}</span>
									{e.position && <span className="block truncate text-xs text-muted">{e.position}</span>}
								</span>
							</ChoiceTile>
						))}
					</div>
				)}
			</div>
			<Field label="Trip fee" prefix="฿" inputMode="numeric" type="number" min="0" value={tripFee} onChange={(e) => setTripFee(e.target.value)} />
		</Sheet>
	);
};

export default DeliveryTripSelectModal;
