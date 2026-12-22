import { Money } from "../../ui/Money";
import { canAdd } from "./newOrderLogic";

// One dish: Burmese name, English name, price, and how many are already in the cart.
const MenuCard = ({ item, qty = 0, available: base, reason, outBy, onClick }) => {
	const available = base && item.left !== 0 && !item.held;
	const note = item.isGroup
		? `${item.members.length} kinds`
		: !base
		? item.is_active !== false && outBy?.length ? `Out: ${outBy.join(", ")}` : reason ? `Sold out · ${reason}` : "Sold out"
		: item.held ? "On hold" : item.left === 0 ? "Sold out" : item.left != null && item.left <= 5 ? `${item.left} left` : item.isCombo ? "Combo" : "";
	return (
	<button
		type="button"
		disabled={!available || (!item.isGroup && !canAdd(item, qty))}
		onClick={() => onClick(item)}
		className={`press relative flex min-h-24 flex-col items-start rounded-box bg-base-100 p-3 pb-7 text-left shadow-card transition-colors ${
			available ? "hover:bg-base-100/80" : "opacity-50 cursor-not-allowed"
		} ${item.isCombo ? "ring-1 ring-primary/40" : ""}`}>
		{qty > 0 && (
			<span className="absolute right-2 top-2 min-w-6 rounded-full bg-primary px-1.5 text-center text-xs font-bold leading-6 text-primary-content">
				{qty}
			</span>
		)}
		<span className={`line-clamp-3 text-[15px] font-semibold leading-snug ${qty > 0 ? "pr-7" : ""}`}>{item.name_burmese}</span>
		{item.name_english && <span className="mt-0.5 line-clamp-1 text-xs text-muted">{item.name_english}</span>}
		<span className="absolute bottom-2 left-3 right-14 truncate text-xs text-muted">
			{note}
		</span>
		<span className="absolute bottom-2 right-3 text-sm font-semibold text-secondary">
			{item.isGroup && <span className="mr-1 text-xs font-medium text-muted">from</span>}
			<Money value={item.price} />
		</span>
	</button>
	);
};

export default MenuCard;
