import { supabase } from "../services/supabase";
import { run } from "./client";
import { getBangkokDayRange } from "../utils/dateUtils";

// POS: what to ask next today ({ next: "opening" | "close" | "done", closes, last_close_at }). No amounts.
export const cashNextStep = () => run(supabase.rpc("cash_next_step"));

// POS: a blind count. Nothing comes back.
export const recordCashCount = ({ kind, changeBag, income }) =>
	run(supabase.rpc("record_cash_count", { p_kind: kind, p_change_bag: Number(changeBag), p_income: Number(income) }));

// Admins: everything one Bangkok day's cash report needs. day: "yyyy-mm-dd".
export const getCashDay = async (day) => {
	const { start, end } = getBangkokDayRange(new Date(`${day}T12:00:00+07:00`));
	const inDay = (col) => `and(${col}.gte.${start},${col}.lte.${end})`;
	const [records, orders, expenses, changes] = await Promise.all([
		run(supabase.from("cash_records").select("*").eq("day", day).order("created_at")),
		run(
			supabase
				.from("orders")
				.select("id, order_number, total_amount, payment_method, payment_status, paid_at, closed_at, cancel_reason")
				.or(`${inDay("paid_at")},${inDay("closed_at")}`)
		),
		run(
			supabase
				.from("daily_expenses")
				.select("id, description, amount, paid_by, recorded_by_name, created_at")
				.eq("date", day)
				.order("created_at")
		),
		run(
			supabase
				.from("order_payment_changes")
				.select("id, from_method, to_method, changed_by_name, created_at, order:orders(order_number, total_amount)")
				.gte("created_at", start)
				.lte("created_at", end)
				.order("created_at")
		),
	]);
	return { records: records ?? [], orders: orders ?? [], expenses: expenses ?? [], changes: changes ?? [] };
};

// Admins: a change-bag refill, recorded by whoever refills it.
export const addRefill = (amount) => run(supabase.from("cash_records").insert({ kind: "refill", amount: Number(amount) }));

// Admins: what they found out about a count, and their own count of the rolled income.
export const updateCashRecord = (id, { note, recount }) =>
	run(
		supabase
			.from("cash_records")
			.update({ note: note?.trim() || null, recount: recount === "" || recount == null ? null : Number(recount) })
			.eq("id", id)
	);

// Cash ↔ QR on a paid order; staff only until the session closes, then admins.
export const changePaymentMethod = (orderId, method) =>
	run(supabase.rpc("change_payment_method", { p_order_id: orderId, p_method: method }));
