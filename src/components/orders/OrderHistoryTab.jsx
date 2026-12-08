import { useEffect, useMemo, useRef, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useOrderHistory } from "../../queries/orders";
import { filterHistory } from "../../utils/orderLines";
import { useMediaQuery, WIDE } from "../../hooks/useMediaQuery";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { HistoryRow, HistoryRowSkeleton, HistoryTableHeader } from "./history/HistoryRow";
import { HistoryFilters } from "./history/HistoryFilters";
import { OrderDetailsSheet } from "./history/OrderDetailsSheet";
import { activeChips, defaultFilters } from "./history/filters";

const PAGE = 30;

// Desktop: the filters drop down under the button. Closes on Escape or a click outside
// (a click inside a dialog, such as the date picker's calendar, is not outside).
const FilterPopover = ({ open, onClose, anchorRef, children }) => {
	const ref = useRef(null);
	const closeRef = useRef(onClose);
	useEffect(() => {
		closeRef.current = onClose;
	});
	useEffect(() => {
		if (!open) return;
		const onDown = (e) => {
			if (ref.current?.contains(e.target) || anchorRef.current?.contains(e.target) || e.target.closest?.("[role=dialog]")) return;
			closeRef.current();
		};
		const onKey = (e) => e.key === "Escape" && closeRef.current();
		document.addEventListener("mousedown", onDown);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("mousedown", onDown);
			document.removeEventListener("keydown", onKey);
		};
	}, [open, anchorRef]);
	if (!open) return null;
	return (
		<div
			ref={ref}
			role="group"
			aria-label="Filters"
			className="absolute right-0 top-full z-30 mt-2 w-[380px] rounded-box border border-base-300 bg-base-100 p-4 pb-2 shadow-overlay">
			{children}
		</div>
	);
};

const OrderHistoryTab = () => {
	const wide = useMediaQuery(WIDE);
	// One-line table rows need room beside the open sidebar; narrower screens get the two-line rows.
	const desktop = useMediaQuery("(min-width: 1280px)");
	const [search, setSearch] = useState("");
	const [filters, setFilters] = useState(defaultFilters);
	const [limit, setLimit] = useState(PAGE);
	const [filterOpen, setFilterOpen] = useState(false);
	const [selected, setSelected] = useState(null);
	const filterButton = useRef(null);

	// The whole Bangkok day (capped at 1000) is loaded, so search and filters cover every order;
	// "Load more" only shows more of it. Kept fresh by the shop:orders broadcast.
	const { data: orders = [], isPending, isError, refetch } = useOrderHistory(filters.date);
	const filtered = useMemo(() => filterHistory(orders, { search, ...filters }), [orders, search, filters]);
	const chips = activeChips(filters);

	const changeFilters = (patch) => {
		setFilters((f) => ({ ...f, ...patch }));
		setLimit(PAGE);
	};
	const clearFilter = (key) => changeFilters({ [key]: defaultFilters()[key] });
	const resetFilters = () => {
		setFilters(defaultFilters());
		setLimit(PAGE);
	};

	const n = filtered.length;
	const ordersWord = `order${n === 1 ? "" : "s"}`;
	const filterControls = <HistoryFilters filters={filters} onChange={changeFilters} />;

	return (
		<div className={desktop ? "" : "mx-auto max-w-3xl"}>
			<div className="relative flex gap-2">
				<label className="relative flex-1">
					<span className="sr-only">Search orders</span>
					<Search className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
					<input
						type="search"
						value={search}
						onChange={(e) => {
							setSearch(e.target.value);
							setLimit(PAGE);
						}}
						placeholder="Order, name, table or dish"
						className="h-11 w-full rounded-field border border-base-300 bg-base-100 pl-10 pr-3 text-[15px] outline-none transition-shadow focus:border-primary focus:ring-3 focus:ring-primary/25"
					/>
				</label>
				<button
					ref={filterButton}
					type="button"
					aria-expanded={filterOpen}
					aria-label={chips.length ? `Filter, ${chips.length} on` : "Filter"}
					onClick={() => setFilterOpen((o) => !o)}
					className="press flex h-11 shrink-0 items-center gap-1.5 rounded-field border border-base-300 bg-base-100 px-3.5 text-[15px] font-medium">
					<SlidersHorizontal className="size-[18px]" aria-hidden />
					Filter
					{chips.length > 0 && (
						<span className="rounded-full bg-neutral px-1.5 text-[11px] font-semibold text-neutral-content">{chips.length}</span>
					)}
				</button>
				{wide && (
					<FilterPopover open={filterOpen} onClose={() => setFilterOpen(false)} anchorRef={filterButton}>
						{filterControls}
						<div className="flex justify-end pb-2">
							<Button variant="secondary" size="sm" onClick={resetFilters}>
								Reset
							</Button>
						</div>
					</FilterPopover>
				)}
			</div>

			{chips.length > 0 && (
				<div className="mt-2.5 flex flex-wrap gap-1.5">
					{chips.map((c) => (
						<button
							key={c.key}
							type="button"
							aria-label={`Remove filter ${c.label}`}
							onClick={() => clearFilter(c.key)}
							className="press inline-flex h-8 items-center gap-1.5 rounded-full bg-primary/20 px-3 text-[13px] font-medium">
							{c.label}
							<X className="size-3.5 text-muted" aria-hidden />
						</button>
					))}
				</div>
			)}

			{isError ? (
				<ErrorState title="Couldn't load the orders" onRetry={refetch} className="mt-4" />
			) : (
				<>
					<p className="mx-1 mb-1.5 mt-3 h-4 text-xs text-muted">
						{!isPending && (n > limit ? `Showing ${limit} of ${n} orders` : `${n} ${ordersWord}`)}
					</p>
					<div className="overflow-hidden rounded-box bg-base-100 shadow-card">
						{desktop && <HistoryTableHeader />}
						{isPending ? (
							<div aria-busy="true">
								{Array.from({ length: 6 }, (_, i) => (
									<HistoryRowSkeleton key={i} table={desktop} />
								))}
							</div>
						) : n === 0 ? (
							<p className="px-4 py-12 text-center text-sm text-muted">
								{orders.length ? "No orders match the search or filters" : "No orders on this day"}
							</p>
						) : (
							filtered.slice(0, limit).map((o) => <HistoryRow key={o.id} order={o} onOpen={setSelected} table={desktop} />)
						)}
					</div>
					{!isPending && n > limit && (
						<Button variant="outline" block className="mt-3 bg-base-100 md:mx-auto md:w-60" onClick={() => setLimit((l) => l + PAGE)}>
							Load more
						</Button>
					)}
				</>
			)}

			{!wide && (
				<Sheet
					open={filterOpen}
					onOpenChange={setFilterOpen}
					title="Filter"
					footer={
						<>
							<Button variant="secondary" className="!flex-none" onClick={resetFilters}>
								Reset
							</Button>
							<Button onClick={() => setFilterOpen(false)}>{`Show ${n} ${ordersWord}`}</Button>
						</>
					}>
					{filterControls}
				</Sheet>
			)}

			<OrderDetailsSheet order={selected} onClose={() => setSelected(null)} />
		</div>
	);
};

export default OrderHistoryTab;
