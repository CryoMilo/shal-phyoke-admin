import { useState } from "react";
import { usePayRound } from "../../queries/buying";
import { toBangkokDateString } from "../../utils/dateUtils";
import { Button } from "../ui/Button";
import { DatePicker } from "../ui/DatePicker";
import { Segmented } from "../ui/Segmented";
import { Sheet } from "../ui/Sheet";
import { arrivedText, cleanNumber } from "./buyingLogic";

const HOW = [
	{ value: "paid", label: "Paid" },
	{ value: "later", label: "Pay later" },
	{ value: "drawer", label: "From drawer" },
];

export const PaySheet = ({ round, onClose }) => {
	const [typed, setTyped] = useState("");
	const [how, setHow] = useState("paid");
	const [due, setDue] = useState(null);
	const pay = usePayRound();
	const amount = Number(typed) || null;
	const place = `Goes to Overheads, Groceries, ${round.category}`;
	const ready = how === "drawer" || (amount && (how === "paid" || due));
	const save = () => pay.mutate({ round: round.id, amount, how, due: how === "later" ? toBangkokDateString(due) : undefined }, { onSuccess: onClose });
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={`Pay ${round.vendor}`}
			description={arrivedText(round)}
			footer={
				<Button disabled={!ready} loading={pay.isPending} onClick={save}>
					Save
				</Button>
			}>
			<label className="mb-3 flex h-16 items-center gap-2 rounded-field border border-base-300 px-4 focus-within:border-primary">
				<span className="text-2xl font-semibold text-muted" aria-hidden>
					฿
				</span>
				<input
					value={typed}
					onChange={(e) => setTyped(cleanNumber(e.target.value, 7) ?? "")}
					inputMode="decimal"
					aria-label="Amount"
					placeholder="0"
					autoComplete="off"
					className="w-full bg-transparent text-2xl font-semibold tabular-nums outline-none"
				/>
			</label>
			<Segmented value={how} onChange={setHow} options={HOW} />
			{how === "later" && <DatePicker variant="field" label="Due date" value={due} onChange={setDue} minDate={new Date()} className="mt-3" />}
			<p className="mt-3 text-sm text-muted">
				{how === "drawer" ? "Already in Daily expenses, so it isn't added to Overheads." : how === "later" ? `${place} as not paid yet.` : `${place}.`}
			</p>
		</Sheet>
	);
};
