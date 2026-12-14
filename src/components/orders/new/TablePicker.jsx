import { useState } from "react";

const TABLES = Array.from({ length: 20 }, (_, i) => i + 1);

// "Table" (or "Buzzer" for takeaway) row that opens a grid of numbers in place.
const TablePicker = ({ value, onChange, label = "Table" }) => {
	const [open, setOpen] = useState(false);
	return (
		<div>
			<button
				type="button"
				onClick={() => setOpen((o) => !o)}
				className="press flex min-h-12 w-full items-center justify-between rounded-field bg-accent/10 px-3 text-[15px] font-medium text-accent">
				<span>{label}</span>
				<span>{value ? `${label} ${value}` : "Choose"} ›</span>
			</button>
			{open && (
				<div className="mt-2 grid grid-cols-5 gap-1.5">
					{TABLES.map((t) => (
						<button
							key={t}
							type="button"
							onClick={() => {
								onChange(t);
								setOpen(false);
							}}
							className={`press h-12 rounded-field text-base font-medium ${
								t === value ? "bg-primary text-primary-content font-bold" : "border border-base-300 bg-base-100"
							}`}>
							{t}
						</button>
					))}
				</div>
			)}
		</div>
	);
};

export default TablePicker;
