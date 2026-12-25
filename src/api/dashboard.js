import { supabase } from "../services/supabase";
import { run } from "./client";

// The Dashboard's reads: the day from dashboard_day, and the dish sales from sales_by_item.
export const getDashboardDay = (day) => run(supabase.rpc("dashboard_day", { p_day: day }));

// Everything sold over a range, most sold first. Dishes inside combos count as dishes (their money is on
// the combo); extras stay apart.
export const getDishSales = async (from, to) => {
	const rows = (await run(supabase.rpc("sales_by_item", { p_from: from, p_to: to }))) ?? [];
	const total = (list) => {
		const byName = new Map();
		for (const r of list) {
			const name = r.name_burmese || r.name_english;
			const sum = byName.get(name) ?? { name, quantity: 0, sales: 0 };
			sum.quantity += Number(r.quantity_sold);
			sum.sales += Number(r.net);
			byName.set(name, sum);
		}
		return [...byName.values()].sort((a, b) => b.quantity - a.quantity);
	};
	return { dishes: total(rows.filter((r) => r.kind !== "extra")), extras: total(rows.filter((r) => r.kind === "extra")) };
};
