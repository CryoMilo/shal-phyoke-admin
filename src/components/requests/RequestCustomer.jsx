import { Check } from "lucide-react";
import { Avatar, Mark, NameTag } from "../customers/CustomerLine";
import { lastOrderLabel } from "../customers/customerFilters";
import { sameParts } from "../customers/mergeLogic";

const orders = (n) => `${n ?? 0} order${n === 1 ? "" : "s"}`;

// A first app order that looks like somebody saved: merge them, or say it is a new customer (approved mockup, 2026-12-25).
export function AskWho({ r, busy, onMerge, onNew }) {
	const list = r.matches ?? [];
	return (
		<div className="mb-3 rounded-box border border-primary/35 bg-primary/12 px-3 pb-1 pt-[11px]">
			<p className="text-[15px] font-bold text-primary-content">{list.length === 1 ? `Is this ${list[0].name}?` : "Is this one of them?"}</p>
			{list.map((c) => {
				const same = sameParts({ name: r.messenger_name, phone: r.phone, delivery_address: r.address }, c);
				return (
					<div key={c.id} className="flex items-center gap-[11px] border-b border-primary/35 py-2.5">
						<Avatar name={c.name} className="size-[38px] bg-base-100 text-[12.5px]" />
						<span className="min-w-0 flex-1 text-[12.5px] leading-snug text-base-content/65">
							<NameTag c={c} className="text-[15px] font-semibold leading-tight text-base-content" />
							{c.delivery_address && (
								<span className="block truncate">
									<Mark on={same.place}>{c.delivery_address}</Mark>
								</span>
							)}
							{c.phone && (
								<span className="block truncate">
									<Mark on={same.phone}>{c.phone}</Mark>
								</span>
							)}
							<span className="block">
								{orders(c.total_orders)}
								{c.last_order_at && ` · last ${lastOrderLabel(c.last_order_at)}`}
							</span>
						</span>
						<button
							type="button"
							disabled={busy}
							aria-label={`Merge with ${c.name}`}
							onClick={() => onMerge(c)}
							className="press h-10 rounded-field bg-base-content px-4 text-sm font-semibold text-base-100 disabled:opacity-50">
							Merge
						</button>
					</div>
				);
			})}
			<button type="button" disabled={busy} onClick={onNew} className="press h-12 w-full text-left text-sm font-semibold disabled:opacity-50">
				No, new customer
			</button>
		</div>
	);
}

// Who the order is from: merged (green), or saved or new with a Merge by hand.
export function WhoRow({ name, customer: c, merged, onPick }) {
	const box = "mb-3 flex w-full items-center gap-[11px] rounded-box px-3 py-2.5 text-left";
	if (c && (merged || c.other_names))
		return (
			<div className={`${box} bg-success/20 text-success-content`}>
				<Check className="size-5 flex-none" aria-hidden />
				<span className="min-w-0 flex-1 leading-snug">
					<b className="block truncate">{c.name}</b>
					<span className="block text-[12.5px]">
						{orders(c.total_orders)} before this{c.other_names && ` · was ${c.other_names}`}
					</span>
				</span>
			</div>
		);
	return (
		<button type="button" onClick={onPick} className={`press ${box} bg-base-200`}>
			<Avatar name={c?.name ?? name} />
			<span className="min-w-0 flex-1 leading-snug">
				<b className="block truncate">{c?.name ?? "New customer"}</b>
				<span className="block text-[12.5px] text-base-content/65">{c ? `${orders(c.total_orders)} before this` : "First order from this Messenger"}</span>
			</span>
			<span className="text-[13px] font-semibold underline underline-offset-[3px]">Merge</span>
		</button>
	);
}
