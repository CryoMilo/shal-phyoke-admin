import { Plus } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";

// Add extra (Order requests › App home): the menu's extras not in the cart list yet; a tap adds one.
export const CartExtraSheet = ({ open, items, saving, onClose, onPick }) => (
	<Sheet
		open={open}
		onOpenChange={(o) => !o && onClose()}
		title="Add extra"
		footer={
			<Button variant="danger" onClick={onClose}>
				Cancel
			</Button>
		}>
		{items.length === 0 && <p className="py-6 text-center text-[14px] text-muted">Every extra on the menu is in the list.</p>}
		{items.map((i) => (
			<button
				key={i.id}
				type="button"
				disabled={saving}
				onClick={() => onPick(i.id)}
				className="press flex min-h-[56px] w-full items-center gap-3 border-t border-base-200 py-2 text-left first:border-0">
				<span className="min-w-0 flex-1">
					<span className="block truncate text-[15px]">{i.name_burmese}</span>
					<span className="block text-[13px] text-muted">
						{i.name_english} · ฿{Number(i.price)}
					</span>
				</span>
				<Plus className="size-5 text-base-content/50" aria-hidden />
			</button>
		))}
	</Sheet>
);
