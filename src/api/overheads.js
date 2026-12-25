import { supabase } from "../services/supabase";
import { run } from "./client";

// Admins: one month of overheads. month: "yyyy-mm-01". Opening a month copies the previous month's lines.
export const getOverheadMonth = async (month) => {
	await run(supabase.rpc("ensure_overhead_month", { p_month: month }));
	const [lines, staff, payslips] = await Promise.all([
		run(supabase.from("overhead_lines").select("*, records:overhead_records(*)").eq("month", month).order("position")),
		run(supabase.from("employees").select("id, name, is_active, salary, daily_rate").order("name")),
		run(supabase.from("payslips").select("id, employee_id, net").eq("month", month).eq("status", "paid")),
	]);
	return {
		lines: (lines ?? []).map((l) => ({ ...l, records: undefined })),
		records: (lines ?? []).flatMap((l) => l.records ?? []),
		staff: staff ?? [],
		payslips: payslips ?? [],
	};
};

// Admins: how many records are still unpaid, any month (the menu's red dot).
export const countUnpaidOverheads = async () => {
	const { count, error } = await supabase.from("overhead_records").select("id", { count: "exact", head: true }).is("paid_date", null);
	if (error) throw error;
	return count ?? 0;
};

export const setEstimate = (id, estimate) => run(supabase.from("overhead_lines").update({ estimate: Number(estimate) || 0 }).eq("id", id));

// A new category. Months opened later copy it.
export const addLine = ({ month, sector, name, estimate, position }) =>
	run(supabase.from("overhead_lines").insert({ month, sector, name, estimate: Number(estimate) || 0, position }));

const recordRow = ({ lineId, amount, note, paidDate, dueDate }) => ({
	line_id: lineId,
	amount: Number(amount),
	note: note?.trim() || null,
	paid_date: paidDate || null,
	due_date: paidDate ? null : dueDate || null,
});
export const addRecord = (v) => run(supabase.from("overhead_records").insert(recordRow(v)));
export const updateRecord = ({ id, ...v }) => {
	const { line_id: _lineId, ...row } = recordRow(v);
	return run(supabase.from("overhead_records").update(row).eq("id", id));
};
export const markPaid = (id, paidDate) => run(supabase.from("overhead_records").update({ paid_date: paidDate }).eq("id", id));
export const deleteRecord = (id) => run(supabase.from("overhead_records").delete().eq("id", id));
