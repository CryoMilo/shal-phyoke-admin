import { useState } from "react";
import { useSetStock } from "../../queries/menu";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";

// How many of a dish that counts itself are left today. Blank: not counted.
const LeftTodaySheet = ({ dish, onClose }) => {
	const set = useSetStock();
	const [left, setLeft] = useState(dish.left == null ? "" : String(dish.left));
	const save = () => set.mutateAsync({ kind: "dish", id: dish.id, count: left === "" ? null : Number(left) }).then(onClose, () => {});
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title="Left today"
			description={dish.name_burmese}
			footer={
				<Button className="w-full" onClick={save} loading={set.isPending}>
					Save
				</Button>
			}>
			<Field
				label="Left today"
				inputMode="numeric"
				placeholder="Not counted"
				value={left}
				onChange={(e) => setLeft(e.target.value.replace(/\D/g, "").slice(0, 4))}
				hint="Each sale takes it down, POS and order page alike. Blank: not counted. Clears at 7:00."
			/>
		</Sheet>
	);
};

export default LeftTodaySheet;
