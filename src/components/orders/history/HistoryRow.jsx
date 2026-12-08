import { Badge } from "../../ui/Badge";
import { Money } from "../../ui/Money";
import { itemLines, orderTitle, orderTypeName } from "../../../utils/orderLines";
import { formatBangkokTime } from "../../../utils/dateUtils";

const AVATAR = {
	dine_in: "bg-primary text-primary-content",
	takeaway: "bg-secondary text-secondary-content",
	delivery: "bg-accent text-accent-content",
};

export const OrderAvatar = ({ order }) => (
	<span
		aria-hidden
		className={`flex size-9 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold ${AVATAR[order.order_type] ?? AVATAR.dine_in}`}>
		{order.table_number || order.customer_name?.slice(0, 2).toUpperCase() || "?"}
	</span>
);

// Completed is the normal case, so only the other statuses get a tag.
export const StatusTag = ({ status }) =>
	status === "cancelled" ? <Badge>Cancelled</Badge> : status === "refunded" ? <Badge tone="warning">Refunded</Badge> : null;

export const PaymentTag = ({ order }) =>
	order.payment_status === "paid" ? (
		<Badge>{order.payment_method === "cash" ? "Cash" : "QR"}</Badge>
	) : order.payment_status === "unpaid" && order.pos_order_status !== "cancelled" ? (
		<Badge tone="warning">Unpaid</Badge>
	) : null;

export const HistoryRow = ({ order, onOpen }) => {
	const dishes = itemLines(order)
		.map((i) => `${i.quantity}x ${i.name_burmese}`)
		.join(", ");
	return (
		<button
			type="button"
			onClick={() => onOpen(order)}
			className="press flex w-full gap-3 border-b border-base-200 px-3 py-3 text-left last:border-0 hover:bg-base-200/40 md:px-4">
			<OrderAvatar order={order} />
			<span className="min-w-0 flex-1">
				<span className="flex items-baseline justify-between gap-2">
					<span className="truncate text-[15px] font-semibold">{orderTitle(order)}</span>
					<Money
						value={order.total_amount}
						className={`shrink-0 text-[15px] ${order.pos_order_status === "cancelled" ? "text-muted line-through" : "font-bold"}`}
					/>
				</span>
				<span className="mt-0.5 flex items-center justify-between gap-2">
					<span className="truncate text-xs text-muted">
						<span className="font-mono">{order.order_number}</span> · {formatBangkokTime(order.created_at)} ·{" "}
						{orderTypeName(order.order_type)}
					</span>
					<span className="flex shrink-0 gap-1">
						<StatusTag status={order.pos_order_status} />
						<PaymentTag order={order} />
					</span>
				</span>
				{dishes && <span className="mt-1 block truncate text-[13px] text-base-content/75 md:whitespace-normal">{dishes}</span>}
			</span>
		</button>
	);
};

// Shaped like HistoryRow, so the list doesn't jump when the day arrives.
export const HistoryRowSkeleton = () => (
	<div className="flex gap-3 border-b border-base-200 px-3 py-3 last:border-0 md:px-4">
		<div className="skeleton size-9 shrink-0 rounded-full" />
		<div className="flex-1">
			<div className="flex justify-between">
				<div className="skeleton h-3.5 w-2/5 rounded-full" />
				<div className="skeleton h-3.5 w-14 rounded-full" />
			</div>
			<div className="skeleton mt-2.5 h-3 w-3/4 rounded-full" />
			<div className="skeleton mt-2.5 h-3 w-1/2 rounded-full" />
		</div>
	</div>
);
