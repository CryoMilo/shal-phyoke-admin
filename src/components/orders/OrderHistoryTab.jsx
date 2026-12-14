import { useMemo, useState } from "react";
import { useOrderHistory } from "../../queries/orders";
import { filterHistory } from "../../utils/orderLines";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { SearchFilterBar } from "../ui/SearchFilterBar";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { HistoryRow, HistoryRowSkeleton, HistoryTableHeader } from "./history/HistoryRow";
import { HistoryFilters } from "./history/HistoryFilters";
import { OrderDetailsSheet } from "./history/OrderDetailsSheet";
import { activeChips, defaultFilters } from "./history/filters";

const PAGE = 30;

const OrderHistoryTab = () => {
	// One-line table rows need room beside the open sidebar; narrower screens get the two-line rows.
	const desktop = useMediaQuery("(min-width: 1280px)");
	const [search, setSearch] = useState("");
	const [filters, setFilters] = useState(defaultFilters);
	const [limit, setLimit] = useState(PAGE);
	const [selected, setSelected] = useState(null);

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

	return (
		<div className={desktop ? "" : "mx-auto max-w-3xl"}>
			<SearchFilterBar
				search={search}
				onSearch={(v) => {
					setSearch(v);
					setLimit(PAGE);
				}}
				placeholder="Order, name, table or dish"
				chips={chips}
				onClearChip={clearFilter}
				onReset={resetFilters}
				showLabel={`Show ${n} ${ordersWord}`}>
				<HistoryFilters filters={filters} onChange={changeFilters} />
			</SearchFilterBar>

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

			<OrderDetailsSheet order={selected} onClose={() => setSelected(null)} />
		</div>
	);
};

export default OrderHistoryTab;
