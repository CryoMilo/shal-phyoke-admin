import { Layers2, UtensilsCrossed } from "lucide-react";
import { Sheet } from "../ui/Sheet";

const CHOICES = [
	{ value: "dish", label: "Dish", hint: "One menu item, with its photo, notes and extras", icon: <UtensilsCrossed className="size-6 shrink-0 text-muted" aria-hidden /> },
	{ value: "combo", label: "Combo", hint: "Several dishes at one price", icon: <Layers2 className="size-6 shrink-0 text-muted" aria-hidden /> },
];

// The + button's question: a new dish (its own page) or a new combo (the combo pop-up).
const NewItemSheet = ({ open, onOpenChange, onPick }) => (
	<Sheet open={open} onOpenChange={onOpenChange} title="New">
		<div className="flex flex-col gap-2 pb-5">
			{CHOICES.map(({ value, label, hint, icon }) => (
				<button
					key={value}
					type="button"
					onClick={() => onPick(value)}
					className="press flex items-center gap-3 rounded-box bg-base-100 p-3 text-left ring-1 ring-inset ring-base-300">
					{icon}
					<span>
						<span className="block font-semibold">{label}</span>
						<span className="block text-sm text-muted">{hint}</span>
					</span>
				</button>
			))}
		</div>
	</Sheet>
);

export default NewItemSheet;
