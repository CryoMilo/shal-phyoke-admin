import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useSetDishStock, useUpdateMenuItem } from "../../queries/menu";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { LeftToday, SafeFirst, SwitchRow } from "./StockRows";

// One stock-checked dish: In stock, Stock check and Left today, without opening its page.
const StockDishSheet = ({ dish, onClose }) => {
	const navigate = useNavigate();
	const update = useUpdateMenuItem();
	const setStock = useSetDishStock();
	const [inStock, setInStock] = useState(Boolean(dish.is_active));
	const [checked, setChecked] = useState(true);
	const [safe, setSafe] = useState(dish.safe_count == null ? "" : String(dish.safe_count));
	const [startLeft] = useState(dish.left == null ? "" : String(dish.left));
	const [left, setLeft] = useState(startLeft);

	const save = async () => {
		try {
			await update.mutateAsync({ id: dish.id, data: { is_active: inStock, requires_stock_check: checked, safe_count: Number(safe) || null } });
			// Only a changed number: sales may have lowered it while this was open.
			if (checked && left !== startLeft) await setStock.mutateAsync({ id: dish.id, count: left === "" ? null : Number(left) });
		} catch {
			return; // the shared handler has shown the error; keep the sheet open
		}
		onClose();
	};

	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={dish.name_burmese}
			description={[dish.name_english, `฿${Number(dish.price)}`].filter(Boolean).join(" · ")}
			footer={
				<Button className="w-full" onClick={save} loading={update.isPending || setStock.isPending}>
					Save
				</Button>
			}>
			<SwitchRow title="In stock" sub="Off marks it sold out in POS and the app" on={inStock} onChange={setInStock} />
			<SwitchRow title="Stock check" sub="Staff are asked how many are left" on={checked} onChange={setChecked} />
			{checked && (
				<>
					<SafeFirst value={safe} onChange={setSafe} />
					<LeftToday value={left} onChange={setLeft} />
				</>
			)}
			<div className="border-t border-base-300">
				<button
					type="button"
					onClick={() => navigate({ to: "/regular-menu/$itemId", params: { itemId: dish.id } })}
					className="press flex min-h-[52px] w-full items-center text-[15px]">
					<span className="flex-1 text-left">Edit dish</span>
					<ChevronRight size={16} strokeWidth={2.5} className="text-base-content/30" aria-hidden />
				</button>
			</div>
		</Sheet>
	);
};

export default StockDishSheet;
