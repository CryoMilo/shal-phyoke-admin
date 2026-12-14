import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useActiveCustomerCount, useCustomerOverview, useCustomers } from "../queries/customers";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useMediaQuery } from "../hooks/useMediaQuery";
import useOrderStore from "../stores/orderStore";
import { useAuth } from "../contexts/AuthContext";
import { SearchFilterBar } from "../components/ui/SearchFilterBar";
import { FilterGroups } from "../components/ui/FilterGroups";
import { ErrorState } from "../components/ui/ErrorState";
import { Button } from "../components/ui/Button";
import { CustomerRow, CustomerRowSkeleton, CustomerTableHeader } from "../components/customers/CustomerRow";
import CustomerSheet from "../components/customers/CustomerSheet";
import { CUSTOMER_FILTER_GROUPS, customerChips, defaultCustomerFilters, summaryLine } from "../components/customers/customerFilters";

// Customers: the delivery address book. Search, sort, open a customer to fix their details or
// start a delivery for them.
const Customers = () => {
	const navigate = useNavigate();
	const desktop = useMediaQuery("(min-width: 1280px)");
	const startDelivery = useOrderStore((s) => s.startDelivery);
	const { isAdmin } = useAuth();
	const [search, setSearch] = useState("");
	const [filters, setFilters] = useState(defaultCustomerFilters);
	const [selected, setSelected] = useState(null);

	// Search runs on the server, 300 ms after typing stops; 50 customers a page.
	const term = useDebouncedValue(search.trim(), 300);
	const list = useCustomers({ search: term, sortBy: filters.sortBy, onlyRepeat: filters.show === "repeat" });
	const customers = useMemo(() => list.data?.pages.flat() ?? [], [list.data]);
	const { data: overview } = useCustomerOverview();
	const { data: active } = useActiveCustomerCount();
	const chips = customerChips(filters);

	const newDelivery = (c) => {
		startDelivery(c);
		setSelected(null);
		navigate({ to: "/orders" });
	};

	return (
		<div className={desktop ? "" : "mx-auto max-w-3xl"}>
			<SearchFilterBar
				search={search}
				onSearch={setSearch}
				placeholder="Name, phone or building"
				chips={chips}
				onClearChip={(key) => setFilters((f) => ({ ...f, [key]: defaultCustomerFilters()[key] }))}
				onReset={() => setFilters(defaultCustomerFilters())}
				showLabel="Show customers">
				<FilterGroups groups={CUSTOMER_FILTER_GROUPS} values={filters} onChange={(v) => setFilters((f) => ({ ...f, ...v }))} />
			</SearchFilterBar>

			{list.isError ? (
				<ErrorState title="Couldn't load the customers" onRetry={list.refetch} className="mt-4" />
			) : (
				<>
					<p className="mx-1 mb-1.5 mt-3 h-4 text-xs text-muted">{summaryLine(overview, active)}</p>
					<div className="overflow-hidden rounded-box bg-base-100 shadow-card">
						{desktop && <CustomerTableHeader />}
						{list.isPending ? (
							<div aria-busy="true">
								{Array.from({ length: 6 }, (_, i) => (
									<CustomerRowSkeleton key={i} />
								))}
							</div>
						) : customers.length === 0 ? (
							<p className="px-4 py-12 text-center text-sm text-muted">
								{term ? "No customers match" : "No customers yet. They're saved from delivery orders."}
							</p>
						) : (
							customers.map((c) => <CustomerRow key={c.id} customer={c} onOpen={setSelected} table={desktop} />)
						)}
					</div>
					{list.hasNextPage && (
						<Button
							variant="outline"
							block
							className="mt-3 bg-base-100 md:mx-auto md:w-60"
							loading={list.isFetchingNextPage}
							onClick={() => list.fetchNextPage()}>
							Load more
						</Button>
					)}
				</>
			)}

			<CustomerSheet customer={selected} onClose={() => setSelected(null)} onNewDelivery={isAdmin ? newDelivery : null} />
		</div>
	);
};

export default Customers;
