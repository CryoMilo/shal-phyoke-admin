import { useState } from "react";
import { Banknote, Bike, Building2, Camera, CheckCircle2, CreditCard, Ellipsis, HandPlatter, MapPin, Merge, PackageCheck, Phone, Printer, Truck, Undo2, XCircle, Zap } from "lucide-react";
import { useCancelOrder, useCompleteOrder, useMarkDelivered, useMarkReady, useReprintTicket, useSetOutForDelivery, useUndoStatus } from "../../queries/orders";
import { useRecordBolt, useUnmarkBolt } from "../../queries/trips";
import { useAuth } from "../../contexts/AuthContext";
import { RefundReason } from "./RefundReason";
import { EMPTY_REFUND, cancelArgs, needsRefundReason, refundReady } from "../../utils/refundReason";
import { itemLines, orderTypeName } from "../../utils/orderLines";
import { needsTrip } from "../../utils/orderMath";
import { formatBaht } from "../../utils/money";
import { showToast } from "../../utils/toastUtils";
import CopyableText from "../common/CopyableText";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { GeneralNotes } from "./GeneralNotes";
import { PaidStamp } from "./PaidStamp";
import { BoltLink, CopyLinkButton, ProofPhoto } from "./OrderTools";
import DispatchSheet from "./DispatchSheet";
import ComboMembers from "./ComboMembers";

const fail = (what) => (e) => showToast.error(`${what}: ${e.message}`);
const UNDO = { ready: "Undo Ready", out_for_delivery: "Undo Out for delivery" };
const undoLabel = (o) => (o.delivered_at ? "Undo Delivered" : UNDO[o.pos_order_status]);

const titleOf = (o) =>
	o.customer_name ||
	(o.order_type === "takeaway" && o.table_number ? `Table ${o.table_number}` : orderTypeName(o.order_type));

const Tool = ({ label, icon, onClick, on = false, disabled = false }) => (
	<button
		type="button"
		onClick={onClick}
		disabled={disabled}
		className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium press disabled:opacity-60 ${
			on ? "bg-success/15 text-success" : "bg-base-200 text-base-content"
		}`}
	>
		{icon}
		{label}
	</button>
);

const MenuRow = ({ children, onClick, disabled, danger = false }) => (
	<button
		type="button"
		onClick={onClick}
		disabled={disabled}
		className={`flex min-h-11 w-full items-center gap-2.5 px-3 text-left text-sm press hover:bg-base-200 disabled:opacity-50 ${danger ? "text-error" : ""}`}
	>
		{children}
	</button>
);

// The ⋯ panel: kitchen ticket, undo the last status step, combine into another order, cancel or refund (confirmed).
const More = ({ order, onClose, onCombine }) => {
	const reprint = useReprintTicket();
	const undo = useUndoStatus();
	const cancel = useCancelOrder();
	const { isAdmin } = useAuth();
	const [confirm, setConfirm] = useState(false);
	const [refund, setRefund] = useState(EMPTY_REFUND);
	const paid = order.payment_status === "paid";
	const needsReason = needsRefundReason(order, isAdmin);
	const print = () =>
		reprint
			.mutateAsync(order.id)
			.then(() => showToast.success("Ticket sent to kitchen printer"))
			.catch(fail("Couldn't print"));
	const doCancel = () =>
		cancel
			.mutateAsync(cancelArgs(order.id, needsReason, refund))
			.then(() => {
				showToast.success(paid ? "Order refunded" : "Order cancelled");
				onClose();
			})
			.catch(fail("Couldn't cancel"));
	return (
		<div className="divide-y divide-base-200 overflow-hidden rounded-xl ring-1 ring-base-300">
			<MenuRow onClick={print} disabled={reprint.isPending}>
				<Printer className="size-4" aria-hidden />
				Print kitchen ticket
			</MenuRow>
			{undoLabel(order) && (
				<MenuRow onClick={() => undo.mutateAsync(order.id).catch(fail("Couldn't undo"))} disabled={undo.isPending}>
					<Undo2 className="size-4" aria-hidden />
					{undoLabel(order)}
				</MenuRow>
			)}
			{onCombine && (
				<MenuRow onClick={() => onCombine(order)}>
					<Merge className="size-4" aria-hidden />
					Combine with…
				</MenuRow>
			)}
			{confirm ? (
				<div className="flex flex-wrap gap-2 p-2">
					{needsReason && <RefundReason value={refund} onChange={setRefund} />}
					<Button variant="danger" size="sm" className="flex-1" onClick={doCancel} disabled={cancel.isPending || (needsReason && !refundReady(refund))}>
						{paid ? "Confirm refund" : "Confirm cancel"}
					</Button>
					<Button variant="secondary" size="sm" className="flex-1" onClick={() => setConfirm(false)}>
						Back
					</Button>
				</div>
			) : (
				<MenuRow danger onClick={() => setConfirm(true)}>
					<XCircle className="size-4" aria-hidden />
					{paid ? "Refund bill" : "Cancel order"}
				</MenuRow>
			)}
		</div>
	);
};

// The next status tap, one at a time: Ready, then (delivery) Out for delivery, then Delivered. Undo is under More.
const NextStep = ({ order }) => {
	const ready = useMarkReady();
	const out = useSetOutForDelivery();
	const delivered = useMarkDelivered();
	const busy = ready.isPending || out.isPending || delivered.isPending;
	if (order.pos_order_status === "pending")
		return (
			<Button block className="gap-2" onClick={() => ready.mutateAsync(order.id).catch(fail("Couldn't update the status"))} disabled={busy}>
				<PackageCheck className="size-5" aria-hidden />
				Ready
			</Button>
		);
	if (order.order_type === "delivery" && order.pos_order_status === "ready")
		return (
			<Button block className="gap-2" onClick={() => out.mutateAsync({ id: order.id }).catch(fail("Couldn't update the status"))} disabled={busy}>
				<Bike className="size-5" aria-hidden />
				Out for delivery
			</Button>
		);
	if (order.order_type === "delivery" && order.pos_order_status === "out_for_delivery" && !order.delivered_at)
		return (
			<Button block className="gap-2" onClick={() => delivered.mutateAsync(order.id).catch(fail("Couldn't update the status"))} disabled={busy}>
				<HandPlatter className="size-5" aria-hidden />
				Delivered
			</Button>
		);
	return null;
};

// A takeaway or delivery order: items first, tools in one bar, one next step, then pay or complete.
// Dispatch and More open in place of this sheet and come back to it when closed (sheets never stack).
// Payment is the caller's: onPay(order, method).
export const OrderSheet = ({ order, onClose, onPay, onCombine }) => {
	const [panel, setPanel] = useState(null);
	const [view, setView] = useState("order");
	const { isAdmin } = useAuth();
	const complete = useCompleteOrder();
	const recordBolt = useRecordBolt();
	const unmarkBolt = useUnmarkBolt();
	if (!order) return null;

	const delivery = order.order_type === "delivery";
	const paid = order.payment_status === "paid";
	const bolt = order.delivery_provider === "bolt";
	const building = order.building_info || order.customers?.building_info;
	const unassigned = needsTrip(order);
	const toggle = (name) => setPanel((p) => (p === name ? null : name));

	const onBolt = async () => {
		if (bolt) return toggle("bolt");
		try {
			await recordBolt.mutateAsync({ orderIds: [order.id] });
			setPanel("bolt");
		} catch {
			// the shared mutation toast already said so
		}
	};
	const onComplete = () =>
		complete
			.mutateAsync(order.id)
			.then(() => {
				showToast.success("Order completed");
				onClose();
			})
			.catch(fail("Couldn't complete"));

	if (view === "dispatch") return <DispatchSheet isOpen order={order} onClose={() => setView("order")} />;
	if (view === "more")
		return (
			<Sheet
				open
				onOpenChange={(open) => !open && setView("order")}
				title="More"
				description={order.order_number}
				footer={
					<Button variant="secondary" onClick={() => setView("order")}>
						Back to order
					</Button>
				}>
				<More order={order} onClose={onClose} onCombine={onCombine} />
			</Sheet>
		);

	return (
		<Sheet
			open
			onOpenChange={(open) => !open && onClose()}
			title={titleOf(order)}
			description={`${order.order_number} · ${orderTypeName(order.order_type)}`}
			action={<CopyLinkButton order={order} />}
			footer={
				<div className="flex w-full flex-col gap-2">
					<div className="flex gap-2">
						{delivery && (
							<>
								<Tool label="Dispatch" icon={<Truck className="size-5" aria-hidden />} onClick={() => setView("dispatch")} />
								{order.delivery_trip_id ? (
									<Tool label="Trip" icon={<Bike className="size-5" aria-hidden />} on disabled />
								) : (
									<Tool label="Bolt" icon={<Zap className="size-5" aria-hidden />} on={bolt} disabled={recordBolt.isPending} onClick={onBolt} />
								)}
								<Tool label="Photo" icon={<Camera className="size-5" aria-hidden />} on={Boolean(order.proof_path)} onClick={() => toggle("photo")} />
							</>
						)}
						<Tool label="More" icon={<Ellipsis className="size-5" aria-hidden />} onClick={() => setView("more")} />
					</div>

					{panel === "bolt" && (
						<div className="space-y-1">
							<BoltLink key={order.ride_link ?? ""} order={order} />
							{bolt && (
								<button
									type="button"
									className="text-xs text-muted underline"
									disabled={unmarkBolt.isPending}
									onClick={() =>
										unmarkBolt.mutateAsync(order.id).then(
											() => setPanel(null),
											() => {},
										)
									}
								>
									Not Bolt
								</button>
							)}
						</div>
					)}
					{panel === "photo" && <ProofPhoto order={order} />}

					<NextStep order={order} />
					{order.delivered_by_name && <p className="text-center text-sm text-muted">Delivered by {order.delivered_by_name}</p>}
					{!paid ? (
						<div className="flex gap-2">
							<button type="button" className="btn btn-success h-12 flex-1 gap-2" onClick={() => onPay(order, "cash")}>
								<Banknote className="size-4" aria-hidden /> Cash
							</button>
							<button type="button" className="btn btn-info h-12 flex-1 gap-2" onClick={() => onPay(order, "qr")}>
								<CreditCard className="size-4" aria-hidden /> QR
							</button>
						</div>
					) : delivery && !isAdmin ? null : (
						// Staff go as far as Delivered; an admin completes deliveries (complete_order checks too).
						<button type="button" className="btn btn-neutral h-12 gap-2" onClick={onComplete} disabled={unassigned || complete.isPending}>
							<CheckCircle2 className="size-5" aria-hidden />
							{unassigned ? "Complete · assign a trip or Bolt first" : "Complete & close"}
						</button>
					)}
				</div>
			}
		>
			{order.created_by_name && <p className="-mt-1 mb-2 text-center text-xs text-muted">Submitted by {order.created_by_name}</p>}
			{(delivery || order.order_type === "pickup") && (order.customer_phone || order.delivery_address || building) && (
				<div className="mb-3 space-y-1.5 rounded-xl bg-base-200/60 p-3 text-sm">
					{order.customer_phone && (
						<CopyableText text={order.customer_phone} label="phone number" className="flex w-fit" data-line>
							<span className="flex items-center gap-2 font-mono">
								<Phone className="size-3.5 text-muted" aria-hidden />
								{order.customer_phone}
							</span>
						</CopyableText>
					)}
					{order.delivery_address && (
						<CopyableText text={order.delivery_address} label="delivery address" className="flex w-fit" data-line>
							<span className="flex items-center gap-2">
								<MapPin className="size-3.5 shrink-0 text-muted" aria-hidden />
								<span>{order.delivery_address}</span>
							</span>
						</CopyableText>
					)}
					{building && (
						<CopyableText text={building} label="building info" className="flex w-fit" data-line>
							<span className="flex items-center gap-2">
								<Building2 className="size-3.5 shrink-0 text-muted" aria-hidden />
								<span>{building}</span>
							</span>
						</CopyableText>
					)}
				</div>
			)}
			{order.notes?.trim() && (
				<div className="mb-3">
					<GeneralNotes notes={order.notes} />
				</div>
			)}
			<ul>
				{itemLines(order).map((item) => (
					<li key={item.id} className="flex justify-between gap-3 border-b border-base-200 py-2 text-[15px]">
						<span>
							<span>
								{item.quantity}x {item.name_burmese}
							</span>
							{item.notes.length > 0 && <span className="block text-xs italic text-muted">{item.notes.join(", ")}</span>}
							<ComboMembers members={item.members} className="mt-0.5" />
						</span>
						<span className="tabular-nums">{formatBaht(item.total)}</span>
					</li>
				))}
			</ul>
			<div className="space-y-1 py-3 text-sm">
				<div className="flex justify-between text-muted">
					<span>Subtotal</span>
					<span>{formatBaht(order.subtotal)}</span>
				</div>
				{Number(order.discount_amount) > 0 && (
					<div className="flex justify-between text-muted">
						<span>Discount</span>
						<span>-{formatBaht(order.discount_amount)}</span>
					</div>
				)}
				{Number(order.delivery_fee) > 0 && (
					<div className="flex justify-between text-muted">
						<span>Delivery fee</span>
						<span>{formatBaht(order.delivery_fee)}</span>
					</div>
				)}
				<div className="flex items-center justify-between pt-1 text-xl font-bold">
					<span>Total</span>
					<span className="flex items-center gap-2">
						{paid && <PaidStamp method={order.payment_method} size={56} />}
						{formatBaht(order.total_amount)}
					</span>
				</div>
			</div>
		</Sheet>
	);
};
