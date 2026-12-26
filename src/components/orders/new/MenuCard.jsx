import { Money } from "../../ui/Money";
import { canAdd } from "./newOrderLogic";
import { waitMin } from "../../../utils/waitingTimeUtils";

const noteOf = (item, onSale, reason, outBy) => {
	if (item.isGroup) return `${item.members.length} kinds`;
	if (!onSale) return item.is_active !== false && outBy?.length ? `Out: ${outBy.join(", ")}` : reason ? `Sold out · ${reason}` : "Sold out";
	if (item.left === 0 && !item.kept) return item.out === "soon" ? "Ran out" : "Sold out";
	if (item.left != null)
		return (
			<>
				<b className="text-sm text-base-content">{item.left}</b> left{item.left === 0 && ` · ${item.kept} for app order`}
			</>
		);
	if (item.cook_until) return `Cooking · ${waitMin(item.cook_until)} min`;
	return item.isCombo ? "Combo" : "";
};

// One dish: Burmese name, English name, price, what is left (counted dishes), and how many are already in the cart. full: the cart takes all that is left.
const MenuCard = ({ item, qty = 0, available: onSale, full = false, reason, outBy, onClick }) => {
	const available = onSale && item.left !== 0;
	const dim = available ? "" : "opacity-50";
	return (
		<button
			type="button"
			disabled={!available || full || (!item.isGroup && !canAdd(item, qty))}
			onClick={() => onClick(item)}
			className={`press relative flex min-h-24 flex-col items-start rounded-box p-3 text-left transition-colors ${
				available ? "bg-base-100 shadow-card hover:bg-base-100/80" : "cursor-not-allowed bg-base-200"
			} ${item.isCombo ? "ring-1 ring-primary/40" : ""}`}>
			{qty > 0 && (
				<span className="absolute right-2 top-2 min-w-6 rounded-full bg-primary px-1.5 text-center text-xs font-bold leading-6 text-primary-content">
					{qty}
				</span>
			)}
			<span className={`line-clamp-3 text-[15px] font-semibold leading-snug ${qty > 0 ? "pr-7" : ""} ${dim}`}>{item.name_burmese}</span>
			{item.name_english && <span className={`mt-0.5 line-clamp-1 text-xs text-muted ${dim}`}>{item.name_english}</span>}
			<span className="mt-auto flex w-full items-end justify-between gap-2 pt-2">
				<span className="min-w-0 text-[12.5px] leading-snug text-base-content/75">{noteOf(item, onSale, reason, outBy)}</span>
				<span className={`flex-none text-sm font-semibold text-secondary ${dim}`}>
					{item.isGroup && <span className="mr-1 text-xs font-medium text-muted">from</span>}
					<Money value={item.price} />
				</span>
			</span>
		</button>
	);
};

export default MenuCard;
