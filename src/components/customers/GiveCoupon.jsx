import { useState } from "react";
import { useGiveCoupon } from "../../queries/customers";
import { showToast } from "../../utils/toastUtils";
import { Sheet } from "../ui/Sheet";
import { Field } from "../ui/Field";
import { DateField } from "../ui/PickerFields";
import { Button } from "../ui/Button";
import { Segmented } from "../ui/Segmented";
import { toBangkokDateString } from "../../utils/dateUtils";
import { couponOff, couponText } from "../../utils/couponUtils";

const QUICK = { fixed: [50, 69, 100], percent: [5, 10, 20] };

// Give one customer a coupon for the Order App (mockups G2, 2026-12-24, and coupon types, 2026-12-26).
export default function GiveCoupon({ customer, onClose }) {
	const give = useGiveCoupon();
	const [type, setType] = useState("fixed");
	const [pick, setPick] = useState(100);
	const [other, setOther] = useState("");
	const [note, setNote] = useState("");
	const [ends, setEnds] = useState("");
	const amount = pick === "other" ? Number(other) : pick;
	const percent = type === "percent";
	const most = percent ? 100 : 9999;
	const ok = Number.isInteger(amount) && amount >= 1 && amount <= most;
	const value = ok ? couponText({ amount, percent }) : "…";
	const switchTo = (next) => {
		setType(next);
		setPick(next === "percent" ? 10 : 100);
		setOther("");
	};

	const send = async () => {
		if (!ok) return;
		try {
			await give.mutateAsync({ customerId: customer.id, amount, percent, note: note.trim(), expires: ends || null });
		} catch {
			return; // the shared handler has shown the error
		}
		showToast.success(`Coupon given to ${customer.name}`);
		onClose();
	};

	const chip = (on) => `press h-10 rounded-field px-4 text-sm font-semibold ${on ? "bg-base-content text-base-100" : "bg-base-200"}`;
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title="Give coupon"
			description={`To ${customer.name} · food only, not the delivery fee`}
			footer={
				<>
					<Button variant="danger" onClick={onClose} disabled={give.isPending}>
						Cancel
					</Button>
					<Button onClick={send} loading={give.isPending} disabled={!ok}>
						{`Give ${value} coupon`}
					</Button>
				</>
			}>
			<Segmented
				options={[
					{ value: "fixed", label: "฿ off" },
					{ value: "percent", label: "% off" },
				]}
				value={type}
				onChange={switchTo}
			/>
			<div role="radiogroup" aria-label="Quick amounts" className="mb-1.5 mt-3.5 flex flex-wrap gap-2">
				{QUICK[type].map((n) => (
					<button key={n} type="button" role="radio" aria-checked={pick === n} className={chip(pick === n)} onClick={() => setPick(n)}>
						{couponText({ amount: n, percent })}
					</button>
				))}
				<button type="button" role="radio" aria-checked={pick === "other"} className={chip(pick === "other")} onClick={() => setPick("other")}>
					Other
				</button>
			</div>
			{pick === "other" && (
				<Field aria-label={percent ? "Percent off" : "Amount off"} prefix={percent ? "%" : "฿"} inputMode="numeric" autoFocus value={other} onChange={(e) => setOther(e.target.value)} error={other && !ok ? `A whole number, 1 to ${most}` : undefined} />
			)}
			{ok && <p className="mb-3.5 text-[13px] text-muted">{percent ? `On ฿300 of food, that's ฿${couponOff({ amount, percent }, 300)} off` : `If the food costs less than ฿${amount}, the rest is lost`}</p>}
			<Field label="Note (the coupon's headline)" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} />
			<DateField label="Ends (optional)" optional placeholder="No end date" min={toBangkokDateString()} value={ends} onChange={setEnds} />
		</Sheet>
	);
}
