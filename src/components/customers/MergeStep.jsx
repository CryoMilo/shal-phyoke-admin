import { useId, useState } from "react";
import { Search } from "lucide-react";
import { useCustomerCoupons } from "../../queries/customers";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { NameTag } from "./CustomerLine";
import { appFirst, mergeRows } from "./mergeLogic";

const couponCount = (d) => (d?.given?.length ?? 0) + Math.max(0, d?.stamp?.coupons ?? 0);

// The last step before two names become one: which name stays, and the customer that comes out (approved mockup, 2026-12-25).
// x may be a request's own person (pending: true, no id yet). onMerge gets the one whose name stays. frame: Sheet or SidePanel.
export default function MergeStep({ x, y, busy, onCancel, onMerge, frame = Sheet }) {
	const Frame = frame;
	const [a, b] = appFirst(x, y);
	// Which side, not which object: a request redraws every second with new ones.
	const [keepB, setKeepB] = useState(false);
	const keep = keepB ? b : a;
	const group = useId();
	const lost = keepB ? a : b;
	const coupons = couponCount(useCustomerCoupons(a.id, !!a.id).data) + couponCount(useCustomerCoupons(b.id, true).data);

	const tile = (c) => (
		<label className="relative block min-w-0 cursor-pointer rounded-box border-[1.5px] border-base-300 px-3 py-[11px] has-checked:border-base-content has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-base-content">
			<input type="radio" name={group} className="peer absolute opacity-0" checked={keep === c} onChange={() => setKeepB(c === b)} />
			<i aria-hidden className="absolute right-2.5 top-2.5 size-[18px] rounded-full border-[1.5px] border-base-content/35 peer-checked:border-[5.5px] peer-checked:border-base-content" />
			<NameTag c={c} className="pr-[22px] text-[15px] font-semibold leading-tight" />
			<span className="block truncate text-[12.5px] text-base-content/65">
				{c.pending ? "This order" : `${c.total_orders ?? 0} order${c.total_orders === 1 ? "" : "s"}`}
			</span>
		</label>
	);

	return (
		<Frame
			open
			onOpenChange={(o) => !o && !busy && onCancel()}
			title="Merge into one customer"
			description="This can't be undone"
			footer={
				<>
					<Button variant="danger" onClick={onCancel} disabled={busy}>
						Cancel
					</Button>
					<Button className="!flex-[1.6]" onClick={() => onMerge(keep)} loading={busy}>
						Merge
					</Button>
				</>
			}>
			<fieldset disabled={busy}>
				<legend className="mb-1 text-[12.5px] font-semibold text-base-content/65">Which name stays?</legend>
				<div className="grid grid-cols-2 gap-2.5">
					{tile(a)}
					{tile(b)}
				</div>
			</fieldset>
			<svg className="block h-6 w-full text-base-content/35" viewBox="0 0 340 24" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
				<path d="M83 0v5q0 7 7 7h160q7 0 7-7V0M170 12v12" vectorEffect="non-scaling-stroke" />
			</svg>
			<div className="rounded-box border border-primary/35 bg-primary/12 px-3.5 py-3">
				<NameTag c={{ name: keep.name, messenger_psid: a.messenger_psid }} className="text-lg font-bold leading-tight" />
				<dl className="mt-[9px] space-y-[7px] text-[13.5px]">
					{mergeRows(a, b, coupons).map((r) => (
						<div key={r.label} className="grid grid-cols-[78px_minmax(0,1fr)_auto] gap-2">
							<dt className="text-base-content/65">{r.label}</dt>
							<dd className="break-words font-semibold tabular-nums">{r.value}</dd>
							<dd className="max-w-[130px] truncate text-right text-[12.5px] tabular-nums text-base-content/65">{r.from}</dd>
						</div>
					))}
				</dl>
			</div>
			{lost.name.toLowerCase() !== keep.name.toLowerCase() && (
				<p className="mt-2.5 flex gap-[7px] text-[12.5px] text-base-content/65">
					<Search className="mt-0.5 size-[15px] flex-none" aria-hidden />
					Searching {lost.name} still finds them.
				</p>
			)}
		</Frame>
	);
}
