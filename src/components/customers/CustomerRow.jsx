import { lastOrderLabel } from "./customerFilters";
import { Avatar, CustomerLine, NameTag } from "./CustomerLine";

// Desktop: one line per customer, in columns. The header and rows share this template.
const TABLE_COLS = "grid grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_108px_58px_64px] items-center gap-3 px-3.5";

export const CustomerTableHeader = () => (
	<div className={`${TABLE_COLS} border-b border-base-200 py-[9px] text-xs font-semibold text-base-content/65`}>
		<span>Name</span>
		<span>Address</span>
		<span>Phone</span>
		<span className="text-right">Orders</span>
		<span>Last</span>
	</div>
);

export const CustomerRow = ({ customer: c, onOpen, table = false, on = false }) =>
	table ? (
		<button
			type="button"
			aria-pressed={on}
			onClick={() => onOpen(c)}
			className={`${TABLE_COLS} press w-full border-b border-base-200 py-[9px] text-left text-[13.5px] last:border-0 ${on ? "bg-primary/12" : "hover:bg-base-200/60"}`}>
			<span className="flex min-w-0 items-center gap-2">
				<Avatar name={c.name} className="size-[30px] bg-base-300 text-[11px]" />
				<NameTag c={c} />
			</span>
			<span className="truncate">{c.delivery_address || c.building_info || "–"}</span>
			<span className="truncate tabular-nums">{c.phone || "–"}</span>
			<span className="text-right tabular-nums">{c.total_orders ?? 0}</span>
			<span className="tabular-nums">{lastOrderLabel(c.last_order_at)}</span>
		</button>
	) : (
		<CustomerLine c={c} onClick={() => onOpen(c)} className="border-b border-base-200 px-3 py-[11px] last:border-0 hover:bg-base-200/40" />
	);

export const CustomerRowSkeleton = () => (
	<div className="border-b border-base-200 px-3 py-3.5 last:border-0 md:px-4">
		<div className="skeleton h-3.5 w-2/5 rounded-full" />
		<div className="skeleton mt-2 h-3 w-3/5 rounded-full" />
	</div>
);
