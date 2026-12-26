import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import useOrderStore from "../../../stores/orderStore";
import { isBaseItemAvailable } from "../../../utils/menuAvailabilityUtils";
import { comboAvailability, comboStock } from "../../../utils/comboLogic";
import NightMenuBadge from "../../menu/NightMenuBadge";
import MenuCard from "./MenuCard";
import OrderTypeToggle from "./OrderTypeToggle";
import DraftsButton from "./DraftsButton";
import CustomerFields from "./CustomerFields";
import { TopBarAction } from "../../shell/TopBarAction";
import { fieldBox } from "../../ui/fieldStyles";
import { menuCategories, itemsInCategory, searchMenu, qtyByMenuItem, usedByMenuItem, canAdd } from "./newOrderLogic";
import { foldGroups } from "../../../utils/menuGroups";

const chip = "press flex-none h-10 rounded-selector px-4 text-sm font-medium transition-colors";

const square = "press flex size-12 flex-none items-center justify-center rounded-field";

// The left side of New Order: order type (with its customer fields), categories or the quick
// search, and the dishes.
const MenuPanel = ({ allMenuItems, isAdmin, onItem, onDrafts, showType = false, showDrafts = false }) => {
	const cart = useOrderStore((s) => s.cart);
	const isNightMode = useOrderStore((s) => s.isNightMode);

	const categories = useMemo(() => menuCategories(allMenuItems, isNightMode), [allMenuItems, isNightMode]);
	const [activeCategory, setActiveCategory] = useState("");
	useEffect(() => {
		if (categories.length > 0 && !categories.includes(activeCategory)) setActiveCategory(categories[0]);
	}, [categories, activeCategory]);

	// searching: null (category mode) or the text typed so far.
	const [searching, setSearching] = useState(null);
	const items = useMemo(
		() =>
			searching === null
				? foldGroups(itemsInCategory(allMenuItems, activeCategory, isNightMode))
				: searchMenu(allMenuItems, searching, isNightMode), // search still finds each item by its own name
		[allMenuItems, activeCategory, isNightMode, searching],
	);
	const qty = useMemo(() => qtyByMenuItem(cart), [cart]);
	const used = useMemo(() => usedByMenuItem(cart), [cart]);
	const byId = useMemo(() => Object.fromEntries(allMenuItems.map((m) => [m.id, m])), [allMenuItems]);
	// "Cooking · 12 min" on a card counts down.
	const cooking = items.some((i) => (i.is_combo ? comboStock(i, byId) : i).cook_until);
	const [, tick] = useState(0);
	useEffect(() => {
		if (!cooking) return;
		const id = setInterval(() => tick((n) => n + 1), 30_000);
		return () => clearInterval(id);
	}, [cooking]);

	// Phones: an icon in the top bar beside ☰; desktop: the top right of the menu.
	const searchButton = (
		<TopBarAction>
			<button
				type="button"
				aria-label="Search the menu"
				aria-pressed={searching !== null}
				onClick={() => setSearching((v) => (v === null ? "" : null))}
				className={`${square} lg:border lg:border-base-300 lg:bg-base-100`}
			>
				<Search className="size-5" aria-hidden />
			</button>
		</TopBarAction>
	);

	return (
		<div>
			{(showType || showDrafts) && (
				<div className="mb-3 flex items-center gap-2">
					{showType ? <OrderTypeToggle isAdmin={isAdmin} className="flex-1" /> : <span className="flex-1" />}
					{showDrafts && <DraftsButton onClick={onDrafts} />}
					{searchButton}
				</div>
			)}
			{!(showType || showDrafts) && searchButton}
			{showType && <CustomerFields className="mb-3" />}

			{searching !== null ? (
				<div className="mb-3 flex items-center gap-2">
					<input
						type="search"
						autoFocus
						aria-label="Search the menu"
						placeholder="Name, English name or search word"
						className={`${fieldBox()} flex-1 outline-none`}
						value={searching}
						onChange={(e) => setSearching(e.target.value)}
					/>
					<button
						type="button"
						aria-label="Stop searching"
						onClick={() => setSearching(null)}
						className={`${square} border border-base-300 bg-base-100`}
					>
						<X className="size-5" aria-hidden />
					</button>
				</div>
			) : (
				<div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
					{categories.map((c) => (
						<button
							key={c}
							type="button"
							aria-pressed={c === activeCategory}
							onClick={() => setActiveCategory(c)}
							className={`${chip} ${
								c === activeCategory ? "bg-secondary text-secondary-content font-semibold" : "border border-base-300 bg-base-100"
							}`}
						>
							{c}
						</button>
					))}
					<span className="flex-none self-center">
						<NightMenuBadge />
					</span>
				</div>
			)}
			{searching?.trim() && items.length === 0 && <p className="py-10 text-center text-sm text-muted">No dishes match</p>}

			<div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
				{items.map((item) => {
					if (item.isGroup) {
						// One card for the group: on sale while any item is; the sheet strikes through the ones that are out.
						const members = item.members.map((m) => ({ ...m, out: !(isBaseItemAvailable(m) && canAdd(m, used[m.id] ?? 0)) }));
						return (
							<MenuCard
								key={item.id}
								item={item}
								qty={members.reduce((n, m) => n + (qty[m.id] ?? 0), 0)}
								available={members.some((m) => !m.out)}
								onClick={() => onItem({ ...item, members })}
							/>
						);
					}
					const full = byId[item.id] || item;
					// A combo is sold out when a step can't be filled; the card says which dish is out.
					const combo = full.is_combo && isBaseItemAvailable(full) ? comboAvailability(full, byId) : null;
					return (
						<MenuCard
							key={item.id}
							item={full.is_combo ? { ...item, ...comboStock(full, byId) } : item}
							qty={qty[item.id] ?? 0}
							full={full.is_combo ? comboStock(full, byId, used).left === 0 : !canAdd(full, used[item.id] ?? 0)}
							available={isBaseItemAvailable(full) && (combo?.available ?? true)}
							reason={combo?.reason}
							outBy={full.out_by}
							onClick={() => onItem({ ...full, isCombo: item.isCombo })}
						/>
					);
				})}
			</div>
		</div>
	);
};

export default MenuPanel;
