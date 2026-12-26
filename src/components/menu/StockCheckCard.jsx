import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { useFormContext } from "react-hook-form";
import { useMenuItems } from "../../queries/menu";
import { countedShared } from "../../utils/menuAvailabilityUtils";
import { useMenuItemEditor } from "./useMenuItemEditor";
import { LeftToday, SafeFirst } from "./StockRows";
import SharedItemSheet from "./SharedItemSheet";

const card = "rounded-box bg-base-100 px-4 shadow-card";
const Title = ({ children }) => (
	<span className="flex-1">
		<span className="block font-semibold">Stock check</span>
		<span className="block text-sm text-muted">{children}</span>
	</span>
);

// The dish and set pages' Stock check (mockup 2026-12-26-dish-stock-check.png), part of the page's draft.
// A dish using a counted shared item is counted there, so it links to that item instead.
const StockCheckCard = () => {
	const { item } = useMenuItemEditor();
	const { register, watch, setValue } = useFormContext();
	const { shared } = useMenuItems();
	const [opened, setOpened] = useState(null);
	const via = countedShared(item, shared);
	const on = watch("requires_stock_check");

	if (via.length)
		return (
			<>
				{via.map((s) => (
					<button key={s.id} type="button" onClick={() => setOpened(s)} className={`${card} press flex w-full items-center gap-3 py-4 text-left`}>
						<Title>
							Counted as <b className="font-semibold text-base-content">{s.name_burmese}</b> in Shared items
						</Title>
						<ChevronRight size={18} className="text-muted" aria-hidden />
					</button>
				))}
				{opened && <SharedItemSheet item={opened} onClose={() => setOpened(null)} />}
			</>
		);

	return (
		<div className={`${card} ${on ? "pb-1" : ""}`}>
			<label className="flex cursor-pointer items-center gap-3 py-4">
				<Title>{on ? "Staff are asked how many are left" : "On: staff are asked how many are left"}</Title>
				<input type="checkbox" role="switch" className="toggle toggle-primary" {...register("requires_stock_check")} />
			</label>
			{on && (
				<>
					<SafeFirst value={watch("safe_count")} onChange={(v) => setValue("safe_count", v, { shouldDirty: true })} />
					<LeftToday value={watch("left")} onChange={(v) => setValue("left", v, { shouldDirty: true })} />
				</>
			)}
		</div>
	);
};

export default StockCheckCard;
