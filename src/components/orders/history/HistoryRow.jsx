import { Badge } from "../../ui/Badge";
import { Money } from "../../ui/Money";
import { itemLines, orderTitle, orderTypeName } from "../../../utils/orderLines";
import { formatBangkokTime } from "../../../utils/dateUtils";

const AVATAR = {
	dine_in: "bg-primary text-primary-content",
	takeaway: "bg-secondary text-secondary-content",
	pickup: "bg-info text-info-content",
	delivery: "bg-accent text-accent-content",
};

// Desktop: one line per order, in columns. The header and rows share this template.
const TABLE_COLS =
	"grid grid-cols-[minmax(150px,1.3fr)_140px_48px_72px_minmax(0,2.5fr)_130px_84px] items-center gap-4 px-4";

export const HistoryTableHeader = () => (
	<div className={`${TABLE_COLS} border-b border-base-200 py-2.5 text-xs font-semibold text-muted`}>
		<span>Customer / table</span>
		<span>Order</span>
		<span>Time</span>
		<span>Type</span>
		<span>Items</span>
		<span>Status</span>
		<span className="text-right">Total</span>
	</div>
);

export const OrderAvatar = ({ order, small = false }) => (
	<span
		aria-hidden
		className={`flex ${small ? "size-7 text-[11px]" : "size-9 text-[13px]"} shrink-0 items-center justify-center rounded-full font-extrabold ${AVATAR[order.order_type] ?? AVATAR.dine_in}`}>
		{order.table_number || order.customer_name?.slice(0, 2).toUpperCase() || "?"}
	</span>
);

// Completed is the normal case, so only the other statuses get a tag.
export const StatusTag = ({ status }) =>
	status === "cancelled" ? (
		<Badge>Cancelled</Badge>
	) : status === "refunded" ? (
		<Badge tone="warning">Refunded</Badge>
	) : status === "combined" ? (
		<Badge>Combined</Badge>
	) : null;

// A combined order's payment moved with it, so it shows none.
export const PaymentTag = ({ order }) =>
	order.pos_order_status === "combined" ? null : order.payment_status === "paid" ? (
		<Badge>{order.payment_method === "cash" ? "Cash" : "QR"}</Badge>
	) : order.payment_status === "unpaid" && !["cancelled", "combined"].includes(order.pos_order_status) ? (
		<Badge tone="warning">Unpaid</Badge>
	) : null;

export const HistoryRow = ({ order, onOpen, table = false }) => {
	const dishes = itemLines(order)
		.map((i) => `${i.quantity}x ${i.name_burmese}`)
		.join(", ");
	const total = (
		<Money
			value={order.total_amount}
			className={`shrink-0 text-[15px] ${order.pos_order_status === "cancelled" ? "text-muted line-through" : "font-bold"}`}
		/>
	);
	if (table)
		return (
			<button
				type="button"
				onClick={() => onOpen(order)}
				className={`${TABLE_COLS} press w-full border-b border-base-200 py-2.5 text-left text-sm last:border-0 hover:bg-base-200/40`}>
				<span className="flex min-w-0 items-center gap-2.5">
					<OrderAvatar order={order} small />
					<span className="truncate text-[15px] font-semibold">{orderTitle(order)}</span>
				</span>
				<span className="truncate font-mono text-xs text-muted">{order.order_number}</span>
				<span className="text-muted">{formatBangkokTime(order.created_at)}</span>
				<span className="text-muted">{orderTypeName(order.order_type)}</span>
				<span className="truncate text-base-content/75">{dishes}</span>
				<span className="flex gap-1">
					<StatusTag status={order.pos_order_status} />
					<PaymentTag order={order} />
				</span>
				<span className="text-right">{total}</span>
			</button>
		);
	return (
		<button
			type="button"
			onClick={() => onOpen(order)}
			className="press flex w-full gap-3 border-b border-base-200 px-3 py-3 text-left last:border-0 hover:bg-base-200/40 md:px-4">
			<OrderAvatar order={order} />
			<span className="min-w-0 flex-1">
				<span className="flex items-baseline justify-between gap-2">
					<span className="truncate text-[15px] font-semibold">{orderTitle(order)}</span>
					{total}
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
				{dishes && <span className="mt-1 block truncate text-[13px] text-base-content/75">{dishes}</span>}
			</span>
		</button>
	);
};

// Shaped like HistoryRow, so the list doesn't jump when the day arrives.
export const HistoryRowSkeleton = ({ table = false }) =>
	table ? (
		<div className={`${TABLE_COLS} border-b border-base-200 py-3.5 last:border-0`}>
			{["w-3/4", "w-full", "w-full", "w-3/4", "w-2/3", "w-1/2", "ml-auto w-14"].map((w, i) => (
				<div key={i} className={`skeleton h-3.5 rounded-full ${w}`} />
			))}
		</div>
	) : (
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
