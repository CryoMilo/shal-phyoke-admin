import { format, startOfMonth, endOfMonth, subMonths, addMonths, parseISO } from "date-fns";
import { supabase } from "../services/supabase";
import { run } from "./client";

// Daily expenses ------------------------------------------------------------

// from / to: Bangkok days, "yyyy-mm-dd". Staff only ever get today's and yesterday's rows (RLS).
export const listExpensesBetween = (from, to) =>
	run(
		supabase
			.from("daily_expenses")
			.select("id, date, description, category, amount, paid_by, notes, recorded_by_name, created_at")
			.gte("date", from)
			.lte("date", to)
			.order("date", { ascending: false })
			.order("created_at", { ascending: false })
	);

// Every past name with its uses and last amount, most used first: [{ name, uses, last_amount, hidden }].
export const expenseSuggestions = () => run(supabase.rpc("expense_suggestions"));

// Who entered it is set by the database. A row's date is left out when it's not given (staff edits).
const fields = ({ date, description, amount, paid_by, notes }) => ({
	...(date ? { date } : {}),
	description: description.trim(),
	amount: Number(amount),
	paid_by,
	notes: notes?.trim() || null,
});

export const addExpense = (expense) => run(supabase.from("daily_expenses").insert([fields(expense)]));

export const updateExpense = (id, expense) => run(supabase.from("daily_expenses").update(fields(expense)).eq("id", id));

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
