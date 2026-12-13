import { supabase } from "../services/supabase";
import { run } from "./client";
import { toNotesPayload } from "../utils/cashNotes";

// POS: what to ask next today ({ next: "opening" | "close" | "done", closes, last_close_at }). No amounts.
export const cashNextStep = () => run(supabase.rpc("cash_next_step"));

// POS: a blind count by note ({ 1000: 2, … }); the opening sends no drawer. Nothing comes back.
export const recordCashCount = ({ kind, drawerNotes, bagNotes }) =>
	run(
		supabase.rpc("record_cash_count", {
			p_kind: kind,
			p_drawer_notes: drawerNotes ? toNotesPayload(drawerNotes) : null,
			p_bag_notes: toNotesPayload(bagNotes),
		})
	);

// POS: today's openings and closes, newest first, with what was counted only; can_undo marks the latest within 20 minutes.
export const getTodaysCounts = () => run(supabase.rpc("todays_cash_counts"));
export const undoCashCount = (id) => run(supabase.rpc("undo_cash_count", { p_id: id }));
// Admins: fix a count, any time; the first staff count stays on the record. print: queue a new slip (closes).
export const fixCashCount = ({ id, drawerNotes, bagNotes, print }) =>
	run(
		supabase.rpc("fix_cash_count", {
			p_id: id,
			p_drawer_notes: drawerNotes ? toNotesPayload(drawerNotes) : null,
			p_bag_notes: toNotesPayload(bagNotes),
			p_print: Boolean(print),
		})
	);

// Admins: their own count of the change bag, by note.
export const recordBagCheck = (bagNotes) => run(supabase.rpc("record_bag_check", { p_bag_notes: toNotesPayload(bagNotes) }));

// { bagAmount, coinMargin, smallNotesLevel }, defaults filled in by the database.
export const getCashSettings = () => run(supabase.rpc("cash_settings"));
export const saveCashSettings = ({ bagAmount, coinMargin, smallNotesLevel }) =>
	run(
		supabase.from("app_settings").upsert({
			key: "cash_settings",
			value: { bagAmount: Number(bagAmount), coinMargin: Number(coinMargin), smallNotesLevel: Number(smallNotesLevel) },
			updated_at: new Date().toISOString(),
		})
	);

// Admins: a run of Bangkok days for the cash page (the week strip and the day shown). from/to: "yyyy-mm-dd".
export const getCashRange = async (from, to) => {
	const start = new Date(`${from}T00:00:00+07:00`).toISOString();
	const end = new Date(`${to}T23:59:59.999+07:00`).toISOString();
	const inRange = (col) => `and(${col}.gte.${start},${col}.lte.${end})`;
	const [records, orders, expenses, changes, undos] = await Promise.all([
		run(supabase.from("cash_records").select("*").gte("day", from).lte("day", to).order("created_at")),
		run(
			supabase
				.from("orders")
				.select("id, order_number, total_amount, payment_method, payment_status, paid_at, closed_at, cancel_reason")
				.eq("payment_method", "cash")
				.or(`${inRange("paid_at")},${inRange("closed_at")}`)
		),
		run(
			supabase
				.from("daily_expenses")
				.select("id, date, description, amount, paid_by, recorded_by_name, created_at")
				.eq("paid_by", "cash_drawer")
				.gte("date", from)
				.lte("date", to)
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
		// Counts staff undid: kept so a recount can't hide the first one.
		run(supabase.from("cash_undos").select("id, day, kind, record, undone_by_name, undone_at").gte("day", from).lte("day", to)),
	]);
	return { records: records ?? [], orders: orders ?? [], expenses: expenses ?? [], changes: changes ?? [], undos: undos ?? [] };
};

// Admins: what they found out about a count, and their own count of the rolled income.
export const updateCashRecord = (id, { note, recount }) =>
	run(
		supabase
			.from("cash_records")
			.update({ note: note?.trim() || null, recount: recount === "" || recount == null ? null : Number(recount) })
			.eq("id", id)
	);

// Admins: print a close's cash slip again (paper jam, lost slip).
export const reprintCashSlip = (recordId) => run(supabase.rpc("reprint_cash_slip", { p_record_id: recordId }));

// Cash ↔ QR on a paid order; staff only until the session closes, then admins.
export const changePaymentMethod = (orderId, method) =>
	run(supabase.rpc("change_payment_method", { p_order_id: orderId, p_method: method }));
