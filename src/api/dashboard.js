import { supabase } from "../services/supabase";
import { run } from "./client";

// The Dashboard's reads: the day from dashboard_day, and the dish sales from sales_by_item.
export const getDashboardDay = (day) => run(supabase.rpc("dashboard_day", { p_day: day }));

// Discounts and used coupons: { day, month }, the month up to that day.
export const getDiscounts = (day) => run(supabase.rpc("dashboard_discounts", { p_day: day }));

// The whole menu over a range, most sold first, extras apart; what sold nothing is there at 0. Dishes and
// extras inside sets count too (inSets of them); their money is on the set.
export const getDishSales = async (from, to) => {
	const [rows, menu] = await Promise.all([
		run(supabase.rpc("sales_by_item", { p_from: from, p_to: to })),
		run(supabase.from("menu_items").select("name_burmese, name_english, category").is("archived_at", null)),
	]);
	const byName = new Map();
	const lineOf = (r) => {
		const name = r.name_burmese || r.name_english;
		if (!byName.has(name)) byName.set(name, { extra: r.category === "Extra", name, quantity: 0, inSets: 0, sales: 0 });
		return byName.get(name);
	};
	for (const r of rows ?? []) {
		const line = lineOf(r);
		line.quantity += Number(r.quantity_sold);
		if (r.kind === "combo_member") line.inSets += Number(r.quantity_sold);
		line.sales += Number(r.net);
	}
	(menu ?? []).forEach(lineOf);
	const list = (extra) =>
		[...byName.values()]
			.filter((l) => l.extra === extra)
			.sort((a, b) => b.quantity - a.quantity)
			.map(({ name, quantity, inSets, sales }) => ({ name, quantity, inSets, sales }));
	return { dishes: list(false), extras: list(true) };
};
