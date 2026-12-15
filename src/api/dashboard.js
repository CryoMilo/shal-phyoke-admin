import { supabase } from "../services/supabase";
import { run } from "./client";
import { getBangkokDayRange, toBangkokDateString } from "../utils/dateUtils";

// The dashboard's four reads for one Bangkok day, in parallel. Expenses and overheads fall back
// to empty on error (as before), so a bad side table never blanks the sales.
export const getDashboardData = async (date) => {
	const day = toBangkokDateString(date);
	const { start, end } = getBangkokDayRange(date);
	const firstOfMonth = new Date(date);
	firstOfMonth.setDate(1);
	const month = toBangkokDateString(firstOfMonth);
	const soft = (p) =>
		p.catch((e) => {
			console.error("Dashboard read failed:", e);
			return [];
		});

	const [orders, salesByItem, expenses, overheads] = await Promise.all([
		run(
			supabase
				.from("orders")
				.select("id, created_at, total_amount, delivery_fee, payment_method, payment_status, pos_order_status, combined_into")
				.in("pos_order_status", ["completed", "cancelled"])
				.gte("created_at", start)
				.lte("created_at", end)
		),
		// What was sold that day, from the lines of completed orders.
		run(supabase.rpc("sales_by_item", { p_from: day, p_to: day })),
		soft(run(supabase.from("daily_expenses").select("id, amount, description, category, paid_by, notes").eq("date", day))),
		soft(
			run(
				supabase
					.from("monthly_overheads")
					.select("id, amount, category, description, due_date, paid_date, is_recurring, notes")
					.eq("month", month)
					.order("due_date", { ascending: true })
			)
		),
	]);
	return { orders: orders ?? [], salesByItem: salesByItem ?? [], expenses: expenses ?? [], overheads: overheads ?? [] };
};
