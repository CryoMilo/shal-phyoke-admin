import { useState } from "react";
import { Building2, MapPin, Phone, X } from "lucide-react";
import { format } from "date-fns";
import { Sheet } from "../../ui/Sheet";
import { Badge } from "../../ui/Badge";
import { Money } from "../../ui/Money";
import CopyableText from "../../common/CopyableText";
import PrintKitchenTicketButton from "../PrintKitchenTicketButton";
import { GeneralNotes } from "../GeneralNotes";
import { PaidStamp } from "../PaidStamp";
import { PaymentTag, StatusTag } from "./HistoryRow";
import { itemLines, orderTitle, orderTypeName } from "../../../utils/orderLines";
import { formatBangkokTime, toBangkokDateString } from "../../../utils/dateUtils";
import ComboMembers from "../ComboMembers";
import { Segmented } from "../../ui/Segmented";
import { useChangePayment, useRefundPhotoUrl } from "../../../queries/orders";
import { useAuth } from "../../../contexts/AuthContext";
import { showToast } from "../../../utils/toastUtils";

const Label = ({ icon: Icon, children }) => (
	<div className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold text-muted">
		{Icon && <Icon className="size-3" aria-hidden />} {children}
	</div>
);

const METHODS = [
	{ value: "cash", label: "Cash" },
	{ value: "qr", label: "QR" },
];

// Fix a wrong cash/QR tap. Logged; once the session's cash is counted, only admins can switch.
const PaymentSwitch = ({ order }) => {
	const [method, setMethod] = useState(order.payment_method);
	const change = useChangePayment();
	const pick = (next) => {
		if (next === method || change.isPending) return;
		change.mutate(
			{ id: order.id, method: next },
			{
				onSuccess: () => setMethod(next),
				onError: (e) => showToast.error(e?.message?.includes("closed") ? "That session's cash is counted. Ask an admin." : "Couldn't change the payment"),
			}
		);
	};
	return (
		<div className="rounded-xl bg-base-200/60 px-3 py-2">
			<Label>Paid with</Label>
			<Segmented options={METHODS} value={method} onChange={pick} className="mt-1 bg-base-100" />
		</div>
	);
};

// Why it was refunded or cancelled, who did it, and (admins only) the photo of the money handed back.
const RefundProof = ({ order }) => {
	const { isAdmin } = useAuth();
	const photo = useRefundPhotoUrl(order.refund_photo_path, isAdmin).data;
	if (!order.cancel_reason && !order.cancelled_by_name && !order.refund_photo_path) return null;
	if (order.combined_into)
		return (
			<div className="rounded-xl bg-base-200/60 px-3 py-2 text-sm">
				<Label>Combined</Label>
				<p className="font-medium">{`Its dishes and payment moved to ${order.combined?.order_number ?? "another order"}`}</p>
				{order.cancelled_by_name && <p className="text-xs text-muted">{`Combined by ${order.cancelled_by_name}`}</p>}
			</div>
		);
	const refunded = order.payment_status === "refunded";
	return (
		<div className="rounded-xl bg-base-200/60 px-3 py-2 text-sm">
			<Label>{refunded ? "Refund" : "Cancelled"}</Label>
			{order.cancel_reason && <p className="font-medium">{order.cancel_reason}</p>}
			{order.cancelled_by_name && <p className="text-xs text-muted">{`${refunded ? "Refunded" : "Cancelled"} by ${order.cancelled_by_name}`}</p>}
			{photo && (
				<a href={photo} target="_blank" rel="noreferrer" className="mt-2 block">
					<img src={photo} alt="Refund photo" className="max-h-64 w-full rounded-lg object-cover" />
				</a>
			)}
		</div>
	);
};

// A past order, read only (apart from the cash/QR switch), in the Active orders pop-up layout: who, ticket and status, customer, notes, items, totals.
export const OrderDetailsSheet = ({ order, onClose }) => {
	const building = order?.building_info || order?.customers?.building_info;
	return (
		<Sheet
			open={!!order}
			onOpenChange={(o) => !o && onClose()}
			title={order ? orderTitle(order) : ""}
			description={order?.order_number}
			action={
				<button type="button" aria-label="Close" onClick={onClose} className="btn btn-ghost btn-sm btn-circle">
					<X className="size-4" aria-hidden />
				</button>
			}>
			{order && (
				<div className="space-y-3 pb-1">
					{order.created_by_name && <p className="-mt-1 text-center text-xs text-muted">Submitted by {order.created_by_name}</p>}
					<div className="flex items-center justify-between gap-2">
						<PrintKitchenTicketButton order={order} size="xs" />
						<span className="flex gap-1">
							{order.pos_order_status === "completed" ? <Badge tone="success">Completed</Badge> : <StatusTag status={order.pos_order_status} />}
							{order.payment_status !== "paid" && <PaymentTag order={order} />}
						</span>
					</div>

					{(order.customer_phone || order.delivery_address || building) && (
						<div className="grid grid-cols-2 gap-2 rounded-xl bg-base-200/60 p-3 text-sm">
							{order.customer_phone && (
								<div>
									<Label icon={Phone}>Phone</Label>
									<CopyableText text={order.customer_phone} label="phone number">
										<span className="font-mono font-semibold">{order.customer_phone}</span>
									</CopyableText>
								</div>
							)}
							{building && (
								<div>
									<Label icon={Building2}>Building</Label>
									<CopyableText text={building} label="building info">
										<span className="font-medium">{building}</span>
									</CopyableText>
								</div>
							)}
							{order.delivery_address && (
								<div className="col-span-2">
									<Label icon={MapPin}>Address</Label>
									<CopyableText text={order.delivery_address} label="delivery address">
										<span>{order.delivery_address}</span>
									</CopyableText>
								</div>
							)}
						</div>
					)}

					<GeneralNotes notes={order.notes} />

					<div className="border-y border-base-200 py-2">
						{itemLines(order).map((item) => (
							<div key={item.id} className="py-1.5">
								<div className="flex justify-between gap-3 text-[15px]">
									<span className="font-medium">{`${item.quantity}x ${item.name_burmese}`}</span>
									<Money value={item.total} />
								</div>
								{item.notes.length > 0 && <div className="ml-4 text-xs text-muted">{item.notes.join(", ")}</div>}
								<ComboMembers members={item.members} />
							</div>
						))}
					</div>

					<div className="space-y-1 text-sm">
						<div className="flex justify-between text-base-content/75">
							<span>Subtotal</span>
							<Money value={order.subtotal} />
						</div>
						{order.discount_amount > 0 && (
							<div className="flex justify-between text-base-content/75">
								<span>Discount</span>
								<Money value={-order.discount_amount} />
							</div>
						)}
						{order.delivery_fee > 0 && (
							<div className="flex justify-between text-base-content/75">
								<span>Delivery fee</span>
								<span>
									+<Money value={order.delivery_fee} />
								</span>
							</div>
						)}
						<div className="flex items-center justify-between border-t border-base-200 pt-2 text-xl font-bold">
							<span>Total</span>
							<span className="flex items-center gap-2">
								{order.payment_status === "paid" && <PaidStamp method={order.payment_method} size={56} />}
								<Money value={order.total_amount} className={order.pos_order_status === "cancelled" ? "text-muted line-through" : ""} />
							</span>
						</div>
					</div>

					<div className="grid grid-cols-2 gap-2 text-sm font-medium">
						<div className="rounded-xl bg-base-200/60 px-3 py-2">
							<Label>Type</Label>
							{order.delivered_by_name ? `Delivered by - ${order.delivered_by_name}` : orderTypeName(order.order_type)}
						</div>
						<div className="rounded-xl bg-base-200/60 px-3 py-2">
							<Label>Time</Label>
							{format(new Date(`${toBangkokDateString(order.created_at)}T12:00:00`), "d MMM")}, {formatBangkokTime(order.created_at)}
						</div>
					</div>
					{order.payment_status === "paid" && <PaymentSwitch key={order.id} order={order} />}
					<RefundProof order={order} />
				</div>
			)}
		</Sheet>
	);
};
