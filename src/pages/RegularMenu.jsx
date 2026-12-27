import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useMenuItems, useToggleMenuActive } from "../queries/menu";
import { SearchFilterBar } from "../components/ui/SearchFilterBar";
import { FilterGroups } from "../components/ui/FilterGroups";
import { SkeletonRows } from "../components/ui/Skeleton";
import { ErrorState } from "../components/ui/ErrorState";
import { Button } from "../components/ui/Button";
import SharedItemsCard from "../components/menu/SharedItemsCard";
import StockDishesCard from "../components/menu/StockDishesCard";
import NightMenuSwitch from "../components/menu/NightMenuSwitch";
import StaffMenu from "../components/menu/StaffMenu";
import MenuRow from "../components/menu/MenuRow";
import NewItemSheet from "../components/menu/NewItemSheet";
import { MENU_FILTER_GROUPS, defaultMenuFilters, menuChips, menuGroups } from "../components/menu/menuFilters";

// The admins' Menu page: dishes and combos in one searchable list. Each opens its own page.
const AdminMenu = () => {
	const navigate = useNavigate();
	const { items, archived, isPending, isError, refetch } = useMenuItems();
	const toggle = useToggleMenuActive();
	const [search, setSearch] = useState("");
	const [filters, setFilters] = useState(defaultMenuFilters);
	const [picking, setPicking] = useState(false);

	const groups = useMemo(() => menuGroups(items, archived, search, filters), [items, archived, search, filters]);
	const count = groups.reduce((n, g) => n + g.items.length, 0);
	const chips = menuChips(filters);
	const reset = () => {
		setSearch("");
		setFilters(defaultMenuFilters());
	};

	const open = (item) => navigate({ to: "/regular-menu/$itemId", params: { itemId: item.id } });
	const pick = (kind) => {
		setPicking(false);
		navigate({ to: "/regular-menu/$itemId", params: { itemId: "new" }, search: kind === "combo" ? { kind } : {} });
	};

	return (
		<div className="mx-auto max-w-3xl lg:max-w-none">
			<SearchFilterBar
				search={search}
				onSearch={setSearch}
				placeholder="Name, price or tag"
				chips={chips}
				onClearChip={(key) => setFilters((f) => ({ ...f, [key]: defaultMenuFilters()[key] }))}
				onReset={() => setFilters(defaultMenuFilters())}
				showLabel={`Show ${count} ${count === 1 ? "item" : "items"}`}
				action={
					<button
						type="button"
						aria-label="New item"
						onClick={() => setPicking(true)}
						className="press flex size-11 shrink-0 items-center justify-center rounded-field bg-primary text-primary-content">
						<Plus className="size-6" aria-hidden />
					</button>
				}>
				<FilterGroups groups={MENU_FILTER_GROUPS} values={filters} onChange={(v) => setFilters((f) => ({ ...f, ...v }))} />
			</SearchFilterBar>

			<div className="mt-4">
				<NightMenuSwitch />
				<SharedItemsCard />
				<StockDishesCard />
			</div>

			{isError ? (
				<ErrorState title="The menu didn't load" onRetry={refetch} />
			) : isPending ? (
				<SkeletonRows count={6} className="rounded-box bg-base-100 px-3 shadow-card" />
			) : groups.length === 0 ? (
				<div className="py-10 text-center">
					<p className="font-semibold">No items match</p>
					<Button variant="secondary" size="sm" className="mt-3" onClick={reset}>
						Reset
					</Button>
				</div>
			) : (
				groups.map((g) => (
					<section key={g.key} className="mb-4">
						<h2 className="mx-1 mb-1.5 flex justify-between text-xs font-semibold uppercase text-muted">
							<span>{g.label}</span>
							<span>{g.items.length}</span>
						</h2>
						<ul className="overflow-hidden rounded-box bg-base-100 shadow-card">
							{g.items.map((item) => (
								<MenuRow key={item.id} item={item} onOpen={open} onToggle={toggle.mutate} />
							))}
						</ul>
					</section>
				))
			)}

			<NewItemSheet open={picking} onOpenChange={setPicking} onPick={pick} />
		</div>
	);
};

// Staff get the short list: sold out, what to count, the rest folded.
const RegularMenu = () => (useAuth().isStaff ? <StaffMenu /> : <AdminMenu />);

export default RegularMenu;
