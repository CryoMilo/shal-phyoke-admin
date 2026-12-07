import { format, startOfMonth, endOfMonth, subMonths, addMonths, parseISO } from "date-fns";
import { supabase } from "../services/supabase";
import { run } from "./client";
import { getUserId } from "./auth";

// Daily expenses ------------------------------------------------------------

// dateStr: the Bangkok day, "yyyy-mm-dd".
export const listExpensesForDay = (dateStr) =>
	run(supabase.from("daily_expenses").select("*").eq("date", dateStr).order("created_at", { ascending: false }));

// The ten categories used most, for the quick-pick buttons. Reads every row's category (at most 7 a day).
export const listTopExpenseCategories = async () => {
	const rows = (await run(supabase.from("daily_expenses").select("category"))) ?? [];
	const counts = {};
	for (const { category } of rows) {
		if (category) counts[category.trim()] = (counts[category.trim()] || 0) + 1;
	}
	return Object.entries(counts)
		.sort((a, b) => b[1] - a[1])
		.map(([c]) => c)
		.slice(0, 10);
};

// recorded_by is whoever saves it, read from the session, as before.
export const addExpense = async (expense) =>
	run(supabase.from("daily_expenses").insert([{ ...expense, recorded_by: await getUserId() }]));

export const updateExpense = async (id, expense) =>
	run(supabase.from("daily_expenses").update({ ...expense, recorded_by: await getUserId() }).eq("id", id));

export const deleteExpense = (id) => run(supabase.from("daily_expenses").delete().eq("id", id));

// Monthly overheads -----------------------------------------------------------

const monthRange = (month) => {
	const start = startOfMonth(new Date(`${month}-01`));
	return [format(start, "yyyy-MM-dd"), format(endOfMonth(start), "yyyy-MM-dd")];
};

// month: "yyyy-mm".
export const listOverheadsForMonth = (month) => {
	const [from, to] = monthRange(month);
	return run(
		supabase.from("monthly_overheads").select("*").gte("month", from).lte("month", to).order("due_date", { ascending: true })
	);
};

export const addOverhead = (overhead) => run(supabase.from("monthly_overheads").insert([overhead]));

export const setOverheadPaid = (id, paid) =>
	run(
		supabase
			.from("monthly_overheads")
			.update({ paid_date: paid ? format(new Date(), "yyyy-MM-dd") : null, updated_at: new Date().toISOString() })
			.eq("id", id)
	);

export const deleteOverhead = (id) => run(supabase.from("monthly_overheads").delete().eq("id", id));

// Copies last month's recurring overheads into `month`, due dates a month later. Returns how many.
export const duplicateRecurringOverheads = async (month) => {
	const [from, to] = monthRange(format(subMonths(new Date(`${month}-01`), 1), "yyyy-MM"));
	const previous =
		(await run(
			supabase.from("monthly_overheads").select("*").eq("is_recurring", true).gte("month", from).lte("month", to)
		)) ?? [];
	if (previous.length === 0) return 0;
	const [monthStart] = monthRange(month);
	await run(
		supabase.from("monthly_overheads").insert(
			previous.map((o) => ({
				month: monthStart,
				category: o.category,
				description: o.description,
				amount: o.amount,
				due_date: o.due_date ? format(addMonths(parseISO(o.due_date), 1), "yyyy-MM-dd") : null,
				is_recurring: true,
				notes: o.notes,
				paid_date: null,
			}))
		)
	);
	return previous.length;
};
