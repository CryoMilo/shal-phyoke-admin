import { ChevronRight } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useActiveOrders } from "../../../queries/orders";
import { combineBlock, shortNo } from "../../../utils/combineRules";
import { useCombine } from "./useCombine";
import { itemLines } from "../../../utils/orderLines";
import { formatBaht } from "../../../utils/money";
import { Sheet } from "../../ui/Sheet";
import { Button } from "../../ui/Button";

const nameOf = (o) => o.customer_name?.trim() || (o.order_type === "delivery" ? "Delivery" : "Takeaway");
const firstName = (o) => nameOf(o).split(/\s+/)[0];
const paidWay = (o) => (o.payment_status === "paid" ? `both paid by ${o.payment_method === "cash" ? "cash" : "QR"}` : "both unpaid");
const NO_ORDERS = [];

const Row = ({ label, value, strong = false }) => (
	<div className={`flex justify-between ${strong ? "text-[17px] font-bold" : "text-[15px]"}`}>
		<span>{label}</span>
		<span className="tabular-nums">{value}</span>
	</div>
);

// Nothing changes until Combine: the sheet lists what moves and the target's new total.
export const CombineConfirmSheet = ({ source, target, onClose }) => {
	const { run, isPending } = useCombine();
	if (!source || !target) return null;
	const after = Number(target.total_amount) + Number(source.total_amount);
	const confirm = () => run(source, target).then(onClose, () => {});
	return (
		<Sheet
			open
			onOpenChange={(open) => !open && onClose()}
			title={`Combine into ${firstName(target)}'s ${shortNo(target)}?`}
			description={`${shortNo(source)} → ${shortNo(target)} · ${paidWay(source)}`}
			footer={
				<>
					<Button variant="secondary" onClick={onClose} disabled={isPending}>
						Cancel
					</Button>
					<Button onClick={confirm} loading={isPending}>
						Combine
					</Button>
				</>
			}>
			<div className="border-y border-base-300 py-2.5">
				<p className="mb-1.5 text-xs font-medium tracking-wide text-muted uppercase">Moving from {shortNo(source)}</p>
				<ul className="space-y-1">
					{itemLines(source).map((item) => (
						<li key={item.id} className="flex justify-between gap-3 text-[15px]">
							<span>
								<span className="mr-2 font-bold">{item.quantity}x</span>
								{item.name_burmese}
							</span>
							<span className="tabular-nums">{formatBaht(item.total)}</span>
						</li>
					))}
					{Number(source.discount_amount) > 0 && (
						<li className="flex justify-between text-[15px] text-muted">
							<span>Discount</span>
							<span className="tabular-nums">-{formatBaht(source.discount_amount)}</span>
						</li>
					)}
					{Number(source.delivery_fee) > 0 && (
						<li className="flex justify-between text-[15px] text-muted">
							<span>Delivery fee</span>
							<span className="tabular-nums">+{formatBaht(source.delivery_fee)}</span>
						</li>
					)}
				</ul>
			</div>
			<div className="space-y-1 py-3">
				<Row label={`${shortNo(target)} now`} value={formatBaht(target.total_amount)} />
				<Row strong label={`${shortNo(target)} after`} value={formatBaht(after)} />
			</div>
			<ul className="list-disc space-y-0.5 pl-5 text-[13px] text-muted">
				<li>
					{firstName(source)}'s link for {shortNo(source)} opens {shortNo(target)}.
				</li>
				<li>
					{shortNo(source)} stays in History as "Combined into {shortNo(target)}".
				</li>
				<li>Nothing prints again.</li>
			</ul>
		</Sheet>
	);
};

// More → Combine with…: the open orders this one could join, the same customer first; the others say why not.
export const CombinePickerSheet = ({ source, onPick, onClose }) => {
	const { isAdmin } = useAuth();
	const { data: orders = NO_ORDERS } = useActiveOrders();
	if (!source) return null;
	const same = (o) => (o.customer_id && o.customer_id === source.customer_id) || nameOf(o) === nameOf(source);
	const options = orders
		.filter((o) => o.id !== source.id && ["takeaway", "delivery"].includes(o.order_type))
		.map((o) => ({ order: o, why: combineBlock(source, o, { isAdmin }) }))
		.sort((a, b) => Number(Boolean(a.why)) - Number(Boolean(b.why)) || Number(same(b.order)) - Number(same(a.order)));
	return (
		<Sheet
			open
			onOpenChange={(open) => !open && onClose()}
			title="Combine with…"
			description={`Move ${shortNo(source)}'s dishes into another order`}
			footer={
				<Button variant="secondary" onClick={onClose}>
					Back
				</Button>
			}>
			{options.length === 0 ? (
				<p className="py-6 text-center text-sm text-muted">No other takeaway or delivery order is open.</p>
			) : (
				<ul className="divide-y divide-base-200 overflow-hidden rounded-xl ring-1 ring-base-300">
					{options.map(({ order, why }) => (
						<li key={order.id}>
							<button
								type="button"
								disabled={Boolean(why)}
								onClick={() => onPick(order)}
								className="press flex min-h-14 w-full items-center gap-3 px-3 text-left hover:bg-base-200 disabled:hover:bg-transparent">
								<span className="min-w-0 flex-1">
									<span className={`block truncate text-[15px] font-semibold ${why ? "text-muted" : ""}`}>
										{nameOf(order)} <span className="font-normal text-muted">{shortNo(order)}</span>
									</span>
									<span className={`block truncate text-[13px] ${why ? "text-error-content" : "text-muted"}`}>
										{why ?? (order.delivery_address || formatBaht(order.total_amount))}
									</span>
								</span>
								{!why && <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />}
							</button>
						</li>
					))}
				</ul>
			)}
		</Sheet>
	);
};
