import { useEffect, useMemo, useState } from "react";
import { FolderOpen, RefreshCw } from "lucide-react";
import useOrderStore from "../../../stores/orderStore";
import { isBaseItemAvailable } from "../../../utils/menuAvailabilityUtils";
import { Segmented } from "../../ui/Segmented";
import NightMenuBadge from "../../menu/NightMenuBadge";
import MenuCard from "./MenuCard";
import { orderTypesFor, menuCategories, itemsInCategory, qtyByMenuItem } from "./newOrderLogic";

const chip = "press flex-none h-10 rounded-selector px-4 text-sm font-medium transition-colors";

// The left side of New Order: order type, categories and the dishes.
const MenuPanel = ({ allMenuItems, isAdmin, onItem, onDrafts, onSync }) => {
	const orderType = useOrderStore((s) => s.orderType);
	const setOrderType = useOrderStore((s) => s.setOrderType);
	const cart = useOrderStore((s) => s.cart);
	const drafts = useOrderStore((s) => s.drafts);
	const isNightMode = useOrderStore((s) => s.isNightMode);

	const categories = useMemo(() => menuCategories(allMenuItems, isNightMode), [allMenuItems, isNightMode]);
	const [activeCategory, setActiveCategory] = useState("");
	useEffect(() => {
		if (categories.length > 0 && !categories.includes(activeCategory)) setActiveCategory(categories[0]);
	}, [categories, activeCategory]);

	const items = useMemo(
		() => itemsInCategory(allMenuItems, activeCategory, isNightMode),
		[allMenuItems, activeCategory, isNightMode],
	);
	const qty = useMemo(() => qtyByMenuItem(cart), [cart]);

	return (
		<div>
			<div className="mb-3 flex items-center gap-2">
				<Segmented
					className="flex-1"
					options={orderTypesFor(isAdmin)}
					value={orderType}
					onChange={setOrderType}
				/>
				<button
					type="button"
					onClick={onDrafts}
					className="press flex h-12 items-center gap-1.5 rounded-field border border-base-300 bg-base-100 px-3 text-sm">
					<FolderOpen className="size-4" aria-hidden />
					Drafts
					{drafts.length > 0 && (
						<span className="rounded-full bg-secondary px-1.5 text-xs font-semibold text-secondary-content">
							{drafts.length}
						</span>
					)}
				</button>
				<button
					type="button"
					aria-label="Sync menu"
					onClick={onSync}
					className="press flex size-12 items-center justify-center rounded-field border border-base-300 bg-base-100">
					<RefreshCw className="size-4" aria-hidden />
				</button>
			</div>

			<div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
				{categories.map((c) => (
					<button
						key={c}
						type="button"
						aria-pressed={c === activeCategory}
						onClick={() => setActiveCategory(c)}
						className={`${chip} ${
							c === activeCategory
								? "bg-secondary text-secondary-content font-semibold"
								: "border border-base-300 bg-base-100"
						}`}>
						{c}
					</button>
				))}
				<span className="flex-none self-center">
					<NightMenuBadge />
				</span>
			</div>

			<div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
				{items.map((item) => {
					const full = allMenuItems.find((m) => m.id === item.id) || item;
					return (
						<MenuCard
							key={item.id}
							item={item}
							qty={qty[item.id] ?? 0}
							available={isBaseItemAvailable(full)}
							onClick={() => onItem({ ...full, isCombo: item.isCombo })}
						/>
					);
				})}
			</div>
		</div>
	);
};

export default MenuPanel;
