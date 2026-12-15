import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { RefundReason } from "./RefundReason";
import { EMPTY_REFUND, cancelArgs, needsRefundReason, refundReady } from "../../utils/refundReason";
import { Banknote, CheckCircle2, CreditCard, Merge, PackageCheck, Undo2, X, XCircle } from "lucide-react";
import { useCancelOrder, useCompleteOrder, useMarkReady, useUndoStatus } from "../../queries/orders";
import { itemLines } from "../../utils/orderLines";
import { formatBaht } from "../../utils/money";
import { showToast } from "../../utils/toastUtils";
import { Button } from "../ui/Button";
import PrintKitchenTicketButton from "./PrintKitchenTicketButton";
import { GeneralNotes } from "./GeneralNotes";
import { PaidStamp } from "./PaidStamp";
import { CopyLinkButton } from "./OrderTools";
import ComboMembers from "./ComboMembers";

const fail = (what) => (e) => showToast.error(`${what}: ${e.message}`);

// A takeaway (buzzer) order in the old pop-up layout, with the new buttons. Payment is the caller's: onPay(method).
export const TakeawayModal = ({ order, onClose, onPay, onCombine }) => {
	const ready = useMarkReady();
	const undo = useUndoStatus();
	const complete = useCompleteOrder();
	const cancel = useCancelOrder();
	const [confirm, setConfirm] = useState(false);
	const [refund, setRefund] = useState(EMPTY_REFUND);
	const { isAdmin } = useAuth();
	const paid = order.payment_status === "paid";
	const needsReason = needsRefundReason(order, isAdmin);
	const title = order.customer_name || (order.table_number ? `Table ${order.table_number}` : "Takeaway");

	const onComplete = () =>
		complete
			.mutateAsync(order.id)
			.then(() => {
				showToast.success("Order completed");
				onClose();
			})
			.catch(fail("Couldn't complete"));
	const onCancel = () =>
		cancel
			.mutateAsync(cancelArgs(order.id, needsReason, refund))
			.then(() => {
				showToast.success(paid ? "Order refunded" : "Order cancelled");
				onClose();
			})
			.catch(fail("Couldn't cancel"));

	return (
		<div className="modal modal-open">
			<div className="modal-box flex max-h-[90vh] max-w-lg flex-col overflow-hidden rounded-box bg-base-100 p-0 shadow-overlay">
				<div className="flex shrink-0 items-center justify-between border-b border-base-300 bg-base-200 p-4">
					<div className="flex min-w-0 items-center gap-3">
						<div className="flex size-9 items-center justify-center rounded-full bg-secondary text-sm font-bold text-secondary-content">
							{order.table_number || order.customer_name?.substring(0, 2).toUpperCase() || "?"}
						</div>
						<div className="min-w-0">
							<h3 className="font-semibold">{title}</h3>
							<p className="truncate font-mono text-xs text-muted">{order.order_number}</p>
						</div>
					</div>
					<div className="flex items-center gap-2">
						<CopyLinkButton order={order} />
						<button type="button" className="btn btn-sm btn-circle btn-ghost" onClick={onClose} aria-label="Close">
							<X className="size-4" aria-hidden />
						</button>
					</div>
				</div>

				<div className="shrink-0 space-y-3 px-6 pt-4 pb-2">
					<div className="flex items-center justify-between gap-2">
						<PrintKitchenTicketButton order={order} size="xs" />
						{order.created_by_name && <span className="text-xs text-muted">Submitted by {order.created_by_name}</span>}
					</div>
					{order.notes?.trim() && <GeneralNotes notes={order.notes} />}
				</div>

				<div className="min-h-0 flex-1 overflow-y-auto border-y border-base-200 px-6 py-2">
					{itemLines(order).map((item) => (
						<div key={item.id} className="flex justify-between gap-3 py-1.5 text-[15px]">
							<span>
								<span>
									{item.quantity}x {item.name_burmese}
								</span>
								{item.notes.length > 0 && <span className="block text-xs italic text-muted">{item.notes.join(", ")}</span>}
								<ComboMembers members={item.members} className="mt-0.5" />
							</span>
							<span className="tabular-nums">{formatBaht(item.total)}</span>
						</div>
					))}
				</div>

				<div className="shrink-0 space-y-3 p-6 pt-3">
					<div className="space-y-1 text-sm">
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
						<div className="flex items-center justify-between border-t border-base-200 pt-2 text-xl font-bold">
							<span>Total</span>
							<span className="flex items-center gap-2">
								{paid && <PaidStamp method={order.payment_method} size={56} />}
								{formatBaht(order.total_amount)}
							</span>
						</div>
					</div>

					{order.pos_order_status === "pending" && (
						<Button block className="gap-2" disabled={ready.isPending} onClick={() => ready.mutateAsync(order.id).catch(fail("Couldn't update the status"))}>
							<PackageCheck className="size-5" aria-hidden />
							Ready
						</Button>
					)}
					{order.pos_order_status === "ready" && (
						<Button variant="ghost" block className="gap-2" disabled={undo.isPending} onClick={() => undo.mutateAsync(order.id).catch(fail("Couldn't undo"))}>
							<Undo2 className="size-4" aria-hidden />
							Undo Ready
						</Button>
					)}
					{!paid ? (
						<div className="flex gap-2">
							<button type="button" className="btn btn-success h-12 flex-1 gap-2" onClick={() => onPay("cash")}>
								<Banknote className="size-4" aria-hidden /> Cash
							</button>
							<button type="button" className="btn btn-info h-12 flex-1 gap-2" onClick={() => onPay("qr")}>
								<CreditCard className="size-4" aria-hidden /> QR
							</button>
						</div>
					) : (
						<button type="button" className="btn btn-neutral h-12 w-full gap-2" onClick={onComplete} disabled={complete.isPending}>
							<CheckCircle2 className="size-5" aria-hidden />
							Complete & close
						</button>
					)}

					{onCombine && !confirm && (
						<button type="button" className="btn btn-ghost btn-sm w-full gap-1.5" onClick={() => onCombine(order)}>
							<Merge className="size-4" aria-hidden />
							Combine with…
						</button>
					)}
					{confirm ? (
						<div className="flex flex-wrap gap-2">
							{needsReason && <RefundReason value={refund} onChange={setRefund} />}
							<Button variant="danger" size="sm" className="flex-1" onClick={onCancel} disabled={cancel.isPending || (needsReason && !refundReady(refund))}>
								{paid ? "Confirm refund" : "Confirm cancel"}
							</Button>
							<Button variant="secondary" size="sm" className="flex-1" onClick={() => setConfirm(false)}>
								Back
							</Button>
						</div>
					) : (
						<button type="button" className="btn btn-ghost btn-sm w-full gap-1.5 text-error" onClick={() => setConfirm(true)}>
							<XCircle className="size-4" aria-hidden />
							{paid ? "Refund bill" : "Cancel order"}
						</button>
					)}
				</div>
			</div>
			<div className="modal-backdrop bg-black/40" onClick={onClose} />
		</div>
	);
};
