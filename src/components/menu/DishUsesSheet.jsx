import { useState } from "react";
import { useMenuItems, useSetDishShared } from "../../queries/menu";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { OutTag } from "./SharedItemsCard";

// The shared items one dish uses: tick them, Save. While any is out, the dish is out.
const DishUsesSheet = ({ open, onOpenChange, menuItemId, sharedIds }) => {
	const { shared } = useMenuItems();
	const setShared = useSetDishShared();
	const [picked, setPicked] = useState(sharedIds);
	const flip = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

	const save = async () => {
		try {
			await setShared.mutateAsync({ menuItemId, sharedIds: shared.filter((s) => picked.includes(s.id)).map((s) => s.id) });
		} catch {
			return; // the shared handler has shown the error
		}
		onOpenChange(false);
	};

	return (
		<Sheet
			open={open}
			onOpenChange={onOpenChange}
			title="Uses"
			description="While one of these is out, this dish is out"
			footer={
				<Button block onClick={save} loading={setShared.isPending}>
					Save
				</Button>
			}>
			{shared.length === 0 ? (
				<p className="py-6 text-center text-sm text-muted">No shared items yet. Add them on the Menu page.</p>
			) : (
				<ul>
					{shared.map((s) => (
						<li key={s.id} className="border-t border-base-200 first:border-0">
							<label className="flex min-h-12 cursor-pointer items-center gap-3">
								<input type="checkbox" className="checkbox checkbox-primary" checked={picked.includes(s.id)} onChange={() => flip(s.id)} />
								<span className="min-w-0 flex-1 text-[15px]">
									{s.name_burmese}
									{s.name_english && <span className="text-muted"> · {s.name_english}</span>}
								</span>
								{!s.in_stock && <OutTag />}
							</label>
						</li>
					))}
				</ul>
			)}
		</Sheet>
	);
};

export default DishUsesSheet;
