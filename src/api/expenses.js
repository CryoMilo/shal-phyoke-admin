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
