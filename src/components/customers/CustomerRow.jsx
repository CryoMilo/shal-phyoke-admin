import { MessengerTag } from "../ui/MessengerTag";
import { lastOrderLabel } from "./customerFilters";

// Desktop: one line per customer, in columns. The header and rows share this template.
const TABLE_COLS = "grid grid-cols-[minmax(160px,1.4fr)_minmax(0,1.4fr)_130px_64px_84px_72px] items-center gap-4 px-4";

export const CustomerTableHeader = () => (
	<div className={`${TABLE_COLS} border-b border-base-200 py-2.5 text-xs font-semibold text-muted`}>
		<span>Name</span>
		<span>Building</span>
		<span>Phone</span>
		<span className="text-right">Orders</span>
		<span>Last order</span>
		<span className="text-right">Last fee</span>
	</div>
);

const fee = (c) => (c.last_delivery_fee > 0 ? `฿${Number(c.last_delivery_fee)}` : "–");

export const CustomerRow = ({ customer: c, onOpen, table = false }) =>
	table ? (
		<button
			type="button"
			onClick={() => onOpen(c)}
			className={`${TABLE_COLS} press w-full border-b border-base-200 py-2.5 text-left text-sm last:border-0 hover:bg-base-200/40`}>
			<span className="flex min-w-0 items-center gap-1.5">
				<span className="truncate text-[15px] font-semibold">{c.name}</span>
				{c.messenger_psid && <MessengerTag />}
			</span>
			<span className="truncate text-base-content/75">{c.building_info || "–"}</span>
			<span className="truncate text-muted tabular-nums">{c.phone || "–"}</span>
			<span className="text-right tabular-nums">{c.total_orders ?? 0}</span>
			<span className="text-muted">{lastOrderLabel(c.last_order_at)}</span>
			<span className="text-right tabular-nums">{fee(c)}</span>
		</button>
	) : (
		<button
			type="button"
			onClick={() => onOpen(c)}
			className="press flex w-full flex-col border-b border-base-200 px-3 py-3 text-left last:border-0 hover:bg-base-200/40 md:px-4">
			<span className="flex items-center justify-between gap-2">
				<span className="flex min-w-0 items-center gap-1.5">
					<span className="truncate text-[15px] font-semibold">{c.name}</span>
					{c.messenger_psid && <MessengerTag />}
				</span>
				<span className="shrink-0 text-sm tabular-nums">{fee(c)}</span>
			</span>
			<span className="mt-0.5 truncate text-xs text-muted">
				{[c.building_info, c.phone, `${c.total_orders ?? 0} orders`, lastOrderLabel(c.last_order_at)].filter(Boolean).join(" · ")}
			</span>
		</button>
	);

export const CustomerRowSkeleton = () => (
	<div className="border-b border-base-200 px-3 py-3.5 last:border-0 md:px-4">
		<div className="skeleton h-3.5 w-2/5 rounded-full" />
		<div className="skeleton mt-2 h-3 w-3/5 rounded-full" />
	</div>
);
