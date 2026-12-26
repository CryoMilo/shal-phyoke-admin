import { useState } from "react";
import { Link2, Plus } from "lucide-react";
import { useMenuItems, useToggleShared } from "../../queries/menu";
import { Group, IconTile, Row, Switch } from "../settings/parts";
import SharedItemSheet from "./SharedItemSheet";
import { safeText } from "../../utils/menuAvailabilityUtils";
import { waitMin } from "../../utils/waitingTimeUtils";

export const OutTag = () => (
	<span className="mr-1 inline-flex h-5 items-center rounded-full bg-error/12 px-[7px] align-middle text-[11.5px] font-semibold text-error">Out</span>
);

const dishCount = (n) => `${n} ${n === 1 ? "dish" : "dishes"}`;
const stockText = (s) =>
	!s.counted
		? null
		: s.left == null
			? (safeText(s) ?? "Not counted yet")
			: s.state === "cooking"
				? `Cooking · ${waitMin(s.cook_until)} min`
				: s.left > 0
					? `${s.left} left`
					: s.state === "out"
						? "Ran out"
						: "Sold out today";

// The Menu page's Shared items (docs/overhaul/mockups/2026-12-20-shared-items.html): one switch for something
// several dishes use. Off holds every dish that uses it out; the dishes keep their own switches.
const SharedItemsCard = () => {
	const { shared } = useMenuItems();
	const toggle = useToggleShared();
	const [editing, setEditing] = useState(null); // { item } (null item: a new one), with a key so each open starts fresh
	const open = (item) => setEditing({ item, key: Date.now() });

	return (
		<div className="mb-6">
			<Group title="Shared items" help="Switch one off and every dish that uses it is out, in the POS and on Messenger. Dishes keep their own switch.">
				{shared.map((s) => (
					<Row
						key={s.id}
						lead={<IconTile icon={Link2} />}
						title={
							<>
								<span className="font-semibold">{s.name_burmese}</span>
								{s.name_english && <span className="text-muted"> · {s.name_english}</span>}
							</>
						}
						sub={
							<>
								{!s.in_stock ? (
									<>
										<OutTag />
										{dishCount(s.dish_ids.length)} off
									</>
								) : (
									<>
										{stockText(s) ? <b className="text-base-content">{stockText(s)}</b> : "Not counted"} · {dishCount(s.dish_ids.length)}
									</>
								)}
							</>
						}
						onClick={() => open(s)}
						end={<Switch on={s.in_stock} label={`In stock: ${s.name_burmese}`} onChange={(on) => toggle.mutate({ id: s.id, inStock: on })} />}
					/>
				))}
				<Row lead={<IconTile icon={Plus} />} title="Add shared item" muted onClick={() => open(null)} />
			</Group>
			{editing && <SharedItemSheet key={editing.key} item={editing.item} onClose={() => setEditing(null)} />}
		</div>
	);
};

export default SharedItemsCard;
