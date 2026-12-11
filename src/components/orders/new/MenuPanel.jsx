import { useEffect, useMemo, useState } from "react";
import useOrderStore from "../../../stores/orderStore";
import { isBaseItemAvailable } from "../../../utils/menuAvailabilityUtils";
import { comboAvailability } from "../../../utils/comboLogic";
import NightMenuBadge from "../../menu/NightMenuBadge";
import MenuCard from "./MenuCard";
import OrderTypeToggle from "./OrderTypeToggle";
import DraftsButton from "./DraftsButton";
import { menuCategories, itemsInCategory, qtyByMenuItem } from "./newOrderLogic";

const chip = "press flex-none h-10 rounded-selector px-4 text-sm font-medium transition-colors";

// The left side of New Order: order type, categories and the dishes.
const MenuPanel = ({ allMenuItems, isAdmin, onItem, onDrafts, showType = false, showDrafts = false }) => {
	const cart = useOrderStore((s) => s.cart);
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
	const byId = useMemo(() => Object.fromEntries(allMenuItems.map((m) => [m.id, m])), [allMenuItems]);

	return (
		<div>
			{(showType || showDrafts) && (
				<div className="mb-3 flex items-center gap-2">
					{showType ? <OrderTypeToggle isAdmin={isAdmin} className="flex-1" /> : <span className="flex-1" />}
					{showDrafts && <DraftsButton onClick={onDrafts} />}
				</div>
			)}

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
					const full = byId[item.id] || item;
					// A combo is sold out when a step can't be filled; the card says which dish is out.
					const combo = full.is_combo && isBaseItemAvailable(full) ? comboAvailability(full, byId) : null;
					return (
						<MenuCard
							key={item.id}
							item={item}
							qty={qty[item.id] ?? 0}
							available={isBaseItemAvailable(full) && (combo?.available ?? true)}
							reason={combo?.reason}
							onClick={() => onItem({ ...full, isCombo: item.isCombo })}
						/>
					);
				})}
			</div>
		</div>
	);
};

export default MenuPanel;
