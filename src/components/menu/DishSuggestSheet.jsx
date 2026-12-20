import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useMenuItems } from "../../queries/menu";
import { Sheet } from "../ui/Sheet";

const searchBox =
	"h-11 w-full rounded-field border border-base-300 bg-base-100 pl-10 pr-3 text-[15px] outline-none focus:border-primary focus:ring-3 focus:ring-primary/25";

// If out, suggest: the dish Pillow offers while this one is out. onPick(id), or null for none.
const DishSuggestSheet = ({ open, onOpenChange, dishId, onPick }) => {
	const { items } = useMenuItems();
	const [search, setSearch] = useState("");
	const choices = useMemo(() => {
		const q = search.trim().toLowerCase();
		return items.filter((i) => !i.is_combo && i.id !== dishId && (!q || [i.name_burmese, i.name_english].some((n) => n?.toLowerCase().includes(q))));
	}, [items, dishId, search]);

	return (
		<Sheet open={open} onOpenChange={onOpenChange} title="If out, suggest" description="Pillow offers this dish while this one is out">
			<div className="relative">
				<Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
				<input className={searchBox} placeholder="Search dishes" value={search} onChange={(e) => setSearch(e.target.value)} />
			</div>
			<ul className="mt-1 max-h-72 overflow-y-auto">
				<li>
					<button type="button" onClick={() => onPick(null)} className="press flex min-h-11 w-full items-center text-left text-[14.5px] text-muted">
						None
					</button>
				</li>
				{choices.map((d) => (
					<li key={d.id} className="border-t border-base-200">
						<button type="button" onClick={() => onPick(d.id)} className="press flex min-h-11 w-full items-center text-left text-[14.5px]">
							{[d.name_burmese, d.name_english].filter(Boolean).join(" · ")}
						</button>
					</li>
				))}
			</ul>
		</Sheet>
	);
};

export default DishSuggestSheet;
