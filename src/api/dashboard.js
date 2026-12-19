import { supabase } from "../services/supabase";
import { run } from "./client";

// The Dashboard's reads: the day from dashboard_day, and the top dishes from sales_by_item.
export const getDashboardDay = (day) => run(supabase.rpc("dashboard_day", { p_day: day }));

// Top 5 dishes over a range: dishes and dishes inside combos count, extras don't.
export const getTopDishes = async (from, to) => {
	const rows = (await run(supabase.rpc("sales_by_item", { p_from: from, p_to: to }))) ?? [];
	const byName = new Map();
	for (const r of rows.filter((r) => r.kind !== "extra")) {
		const name = r.name_burmese || r.name_english;
		byName.set(name, (byName.get(name) ?? 0) + Number(r.quantity_sold));
	}
	return [...byName].map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity).slice(0, 5);
};
