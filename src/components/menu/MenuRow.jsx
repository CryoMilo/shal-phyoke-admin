import { Layers2, UtensilsCrossed } from "lucide-react";
import { getSafeImageUrl } from "../../utils/imageUtils";
import { formatBaht } from "../../utils/money";

// One menu row: tap opens the item; the switch only marks it sold out or back (no switch once archived).
// A dish held off by a shared item reads "Out: <shared item>" and keeps its own switch on.
const MenuRow = ({ item, onOpen, onToggle }) => {
	const img = getSafeImageUrl(item.image_url);
	const archived = Boolean(item.archived_at);
	const held = item.out_by?.length > 0;
	const off = archived || !item.is_active || held;
	const state = archived ? "Archived" : !item.is_active ? "Sold out" : held ? `Out: ${item.out_by.join(", ")}` : null;
	return (
		<li className="flex items-center gap-3 border-b border-base-200 px-3 last:border-0">
			<button type="button" onClick={() => onOpen(item)} className="press flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left">
				<span className={`flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-field bg-base-200 text-muted ${off ? "opacity-45" : ""}`}>
					{img ? (
						<img src={img} alt="" className="size-full object-cover" loading="lazy" />
					) : item.is_combo ? (
						<Layers2 className="size-5" aria-hidden />
					) : (
						<UtensilsCrossed className="size-5" aria-hidden />
					)}
				</span>
				<span className="min-w-0 flex-1">
					<span className={`block truncate text-[15px] font-semibold ${off ? "opacity-45" : ""}`}>{item.name_burmese}</span>
					<span className="block truncate text-xs text-muted">
						{state ? (
							<>
								<span className={archived ? "font-medium" : "font-medium text-error"}>{state}</span> · {item.name_english}
							</>
						) : (
							item.name_english
						)}
					</span>
				</span>
				<span className={`shrink-0 text-[15px] font-bold ${off ? "opacity-45" : ""}`}>{formatBaht(item.price)}</span>
			</button>
			{!archived && (
				<input
					type="checkbox"
					role="switch"
					aria-label={`Available: ${item.name_burmese}`}
					className="toggle toggle-primary shrink-0"
					checked={item.is_active}
					onChange={() => onToggle({ id: item.id, isActive: !item.is_active })}
				/>
			)}
		</li>
	);
};

export default MenuRow;
