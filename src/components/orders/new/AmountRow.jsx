import { useState } from "react";
import { MoneyInput } from "../../ui/Field";
import { Button } from "../../ui/Button";
import { Money } from "../../ui/Money";

// A big row for an amount; tapping it opens a large input in place (no tiny box, no pop-up).
const AmountRow = ({ label, value, onChange, tone = "neutral" }) => {
	const [open, setOpen] = useState(false);
	const box = tone === "accent" ? "bg-accent/10 text-accent" : "bg-base-200";
	if (!open)
		return (
			<button
				type="button"
				onClick={() => setOpen(true)}
				className={`press flex min-h-12 w-full items-center justify-between rounded-field px-3 text-[15px] ${box}`}>
				<span>{label}</span>
				<span className="font-semibold">
					<Money value={value} /> ›
				</span>
			</button>
		);
	return (
		<div className="flex items-end gap-2">
			<MoneyInput
				label={`${label} amount`}
				className="flex-1"
				autoFocus
				value={value === 0 ? "" : String(value)}
				onChange={(e) => {
					const n = Number(e.target.value.replace(/[^\d.]/g, ""));
					onChange(Number.isFinite(n) ? n : 0);
				}}
			/>
			{/* Field keeps mb-3 under its box: match it so Done lines up with the input. */}
			<Button variant="secondary" className="mb-3 h-[46px]" onClick={() => setOpen(false)}>
				Done
			</Button>
		</div>
	);
};

export default AmountRow;
