import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, Merge, Search } from "lucide-react";
import { useActiveCustomerCount, useCustomerOverview, useCustomers, useLookAlikes } from "../queries/customers";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useMediaQuery } from "../hooks/useMediaQuery";
import useOrderStore from "../stores/orderStore";
import { useAuth } from "../contexts/AuthContext";
import { ErrorState } from "../components/ui/ErrorState";
import { Button } from "../components/ui/Button";
import { CustomerRow, CustomerRowSkeleton, CustomerTableHeader } from "../components/customers/CustomerRow";
import CustomerSheet, { SidePanel } from "../components/customers/CustomerSheet";
import LookAlikes from "../components/customers/LookAlikes";
import { SHOWS, SORTS, summaryLine } from "../components/customers/customerFilters";

// Customers: the delivery address book. Search, open a customer to fix their details, merge two names of one person,
// or start a delivery. Computers show the customer beside the list (approved mockup, 2026-12-25).
const Customers = () => {
	const navigate = useNavigate();
	const desktop = useMediaQuery("(min-width: 1280px)");
	const startDelivery = useOrderStore((s) => s.startDelivery);
	const { isAdmin } = useAuth();
	const [search, setSearch] = useState("");
	const [show, setShow] = useState("all");
	const [sortBy, setSortBy] = useState("last_order_at");
	const [open, setOpen] = useState(null); // { customer, mergeWith }
	const [checking, setChecking] = useState(false);

	// Search runs on the server, 300 ms after typing stops; 50 customers a page.
	const term = useDebouncedValue(search.trim(), 300);
	const list = useCustomers({ search: term, sortBy, onlyRepeat: show === "repeat", onlyApp: show === "app" });
	const customers = useMemo(() => list.data?.pages.flat() ?? [], [list.data]);
	const { data: overview } = useCustomerOverview();
	const { data: active } = useActiveCustomerCount();
	const { data: pairs = [] } = useLookAlikes(isAdmin);

	const newDelivery = (c) => {
		startDelivery(c);
		setOpen(null);
		navigate({ to: "/orders" });
	};

	const page = checking ? (
		<LookAlikes
			pairs={pairs}
			onBack={() => {
				setChecking(false);
				setOpen(null);
			}}
			onMerge={(customer, mergeWith) => setOpen({ customer, mergeWith })}
		/>
	) : (
		<>
			<div className="flex flex-col gap-2.5 md:flex-row md:items-center">
				<label className="relative min-w-0 flex-1">
					<span className="sr-only">Search</span>
					<Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
					<input
						type="search"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder="Name, phone or building"
						className="h-11 w-full rounded-field border border-base-300 bg-base-100 pl-9 pr-3 text-[15px] outline-none transition-shadow focus:border-primary focus:ring-3 focus:ring-primary/25"
					/>
				</label>
				<div className="flex items-center gap-1.5">
					<div role="group" aria-label="Show" className="flex gap-1.5">
						{SHOWS.map((s) => (
							<button
								key={s.value}
								type="button"
								aria-pressed={show === s.value}
								onClick={() => setShow(s.value)}
								className={`press h-9 whitespace-nowrap rounded-field border px-3 text-[13.5px] font-semibold ${show === s.value ? "border-base-content bg-base-content text-base-100" : "border-base-300 bg-base-100"}`}>
								{s.label}
							</button>
						))}
					</div>
					<label className="relative ml-auto flex items-center text-[13.5px] font-semibold text-base-content/65">
						<span className="sr-only">Sort</span>
						<select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="h-9 cursor-pointer appearance-none rounded-field bg-transparent pl-1 pr-5">
							{SORTS.map((s) => (
								<option key={s.value} value={s.value}>
									{s.label}
								</option>
							))}
						</select>
						<ChevronDown className="pointer-events-none absolute right-0 size-4" aria-hidden />
					</label>
				</div>
			</div>

			{pairs.length > 0 && (
				<button
					type="button"
					onClick={() => {
						setOpen(null);
						setChecking(true);
					}}
					className="press mt-2.5 flex w-full items-center gap-2.5 rounded-box border border-primary/35 bg-primary/12 px-3 py-2.5 text-left text-sm text-primary-content">
					<Merge className="size-4 flex-none rotate-180" aria-hidden />
					<span className="flex-1 font-semibold">{pairs.length} may be the same person</span>
					<span className="flex items-center gap-0.5 font-bold">
						Check
						<ChevronRight className="size-4" aria-hidden />
					</span>
				</button>
			)}

			{list.isError ? (
				<ErrorState title="Couldn't load the customers" onRetry={list.refetch} className="mt-4" />
			) : (
				<>
					<p className="mx-1 mb-1.5 mt-3 h-4 text-xs text-base-content/65">{summaryLine(overview, active)}</p>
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
							customers.map((c) => <CustomerRow key={c.id} customer={c} onOpen={(customer) => setOpen({ customer })} table={desktop} on={desktop && open?.customer.id === c.id} />)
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
		</>
	);
	const details = (
		<CustomerSheet
			customer={open?.customer}
			mergeWith={open?.mergeWith}
			side={desktop}
			onClose={() => setOpen(null)}
			onChange={(customer) => setOpen({ customer })}
			onNewDelivery={isAdmin ? newDelivery : null}
		/>
	);

	return desktop ? (
		<div className="grid grid-cols-[minmax(0,1fr)_400px] items-start gap-4">
			<div>{page}</div>
			{open ? (
				details
			) : (
				<SidePanel>
					<p className="grid h-full place-items-center text-sm text-base-content/65">{checking ? "Tap Merge to see the result here" : "Tap a customer to see their details"}</p>
				</SidePanel>
			)}
		</div>
	) : (
		<div className="mx-auto max-w-3xl">
			{page}
			{details}
		</div>
	);
};

export default Customers;
