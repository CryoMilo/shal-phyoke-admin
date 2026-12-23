import { useState } from "react";
import { useGiveCoupon } from "../../queries/customers";
import { showToast } from "../../utils/toastUtils";
import { Sheet } from "../ui/Sheet";
import { Field } from "../ui/Field";
import { Button } from "../ui/Button";

const QUICK = [50, 69, 100];

// Give one customer a coupon for the Order App (approved mockup G2, 2026-12-24).
export default function GiveCoupon({ customer, onClose }) {
	const give = useGiveCoupon();
	const [pick, setPick] = useState(100);
	const [other, setOther] = useState("");
	const [note, setNote] = useState("");
	const [ends, setEnds] = useState("");
	const amount = pick === "other" ? Number(other) : pick;
	const ok = Number.isInteger(amount) && amount >= 1 && amount <= 9999;

	const send = async () => {
		if (!ok) return;
		try {
			await give.mutateAsync({ customerId: customer.id, amount, note: note.trim(), expires: ends || null });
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
			description={`To ${customer.name} · used in the Order App`}
			footer={
				<>
					<Button variant="danger" onClick={onClose} disabled={give.isPending}>
						Cancel
					</Button>
					<Button onClick={send} loading={give.isPending} disabled={!ok}>
						{`Give ฿${ok ? amount : "…"} coupon`}
					</Button>
				</>
			}>
			<p className="mb-1.5 text-[13px] font-medium">Amount off</p>
			<div role="radiogroup" aria-label="Quick amounts" className="mb-3 flex flex-wrap gap-2">
				{QUICK.map((n) => (
					<button key={n} type="button" role="radio" aria-checked={pick === n} className={chip(pick === n)} onClick={() => setPick(n)}>
						฿{n}
					</button>
				))}
				<button type="button" role="radio" aria-checked={pick === "other"} className={chip(pick === "other")} onClick={() => setPick("other")}>
					Other
				</button>
			</div>
			{pick === "other" && (
				<Field aria-label="Amount off" prefix="฿" inputMode="numeric" autoFocus value={other} onChange={(e) => setOther(e.target.value)} error={other && !ok ? "A whole number, 1 to 9999" : undefined} />
			)}
			<Field label="Note (optional, the customer sees it)" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} />
			<Field label="Ends (optional)" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} />
		</Sheet>
	);
}
