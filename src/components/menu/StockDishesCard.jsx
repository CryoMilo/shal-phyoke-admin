import { useState } from "react";
import { UtensilsCrossed } from "lucide-react";
import { useMenuItems, useToggleMenuActive } from "../../queries/menu";
import { countedShared, safeText } from "../../utils/menuAvailabilityUtils";
import { Group, IconTile, Row, Switch } from "../settings/parts";
import StockDishSheet from "./StockDishSheet";

const stockText = (d) => {
	const out = !d.is_active ? "Sold out" : d.out_by?.length ? `Out: ${d.out_by.join(", ")}` : null;
	if (out) return <span className="font-medium text-error">{out}</span>;
	return <b className="text-base-content">{d.left == null ? (safeText(d) ?? "Not counted yet") : d.left > 0 ? `${d.left} left` : "Sold out today"}</b>;
};

// The Menu page's dishes and sets that staff count on their own, under Shared items (mockup 2026-12-26-dish-stock-check.png).
const StockDishesCard = () => {
	const { items, shared } = useMenuItems();
	const toggle = useToggleMenuActive();
	const [editing, setEditing] = useState(null);
	const dishes = items.filter((i) => i.requires_stock_check && !countedShared(i, shared).length);
	if (!dishes.length && !editing) return null;

	return (
		<div className="mb-6">
			<Group title="Stock-checked dishes" help="Dishes staff count on their own. Tap one to set how many are left.">
				{dishes.map((d) => (
					<Row
						key={d.id}
						lead={<IconTile icon={UtensilsCrossed} />}
						title={
							<>
								<span className="font-semibold">{d.name_burmese}</span>
								{d.name_english && <span className="text-muted"> · {d.name_english}</span>}
							</>
						}
						sub={stockText(d)}
						onClick={() => setEditing(d)}
						end={<Switch on={d.is_active} label={`In stock: ${d.name_burmese}`} onChange={(isActive) => toggle.mutate({ id: d.id, isActive })} />}
					/>
				))}
			</Group>
			{editing && <StockDishSheet dish={editing} onClose={() => setEditing(null)} />}
		</div>
	);
};

export default StockDishesCard;
