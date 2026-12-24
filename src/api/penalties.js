import { supabase } from "../services/supabase";
import { run } from "./client";

// ── Order mistakes (admins) ──
export const listMistakes = (month) => run(supabase.rpc("list_mistakes", { p_month: `${month}-01` }));
export const saveMistake = ({ id, what, amount, date, order, people }) =>
	run(supabase.rpc("save_mistake", { p_id: id ?? null, p_what: what, p_amount: amount, p_date: date, p_order: order || null, p_people: people }));
export const deleteMistake = (id) => run(supabase.rpc("delete_mistake", { p_id: id }));
// The shares that come off one month's payslips.
export const listMistakeShares = (month) =>
	run(supabase.from("staff_mistake_shares").select("employee_id, amount, mistake:mistake_id(id, what, happened_on)").eq("pay_month", `${month}-01`));
export const listPersonMistakes = (employeeId) =>
	run(supabase.from("staff_mistake_shares").select("amount, pay_month, mistake:mistake_id(id, what, happened_on)").eq("employee_id", employeeId).order("pay_month", { ascending: false }).limit(60));

// ── Lateness: every count, step and balance comes from the database ──
export const getLateness = () => run(supabase.rpc("lateness_overview"));
export const excuseLate = ({ employeeId, date, on, reason }) => run(supabase.rpc("excuse_late", { p_employee: employeeId, p_date: date, p_on: on, p_reason: reason || null }));
export const lateTalk = ({ employeeId, date, cleaning }) => run(supabase.rpc("late_talk", { p_employee: employeeId, p_date: date, p_cleaning: cleaning ?? null }));
export const lateDutyDone = ({ employeeId, date }) => run(supabase.rpc("late_duty_done", { p_employee: employeeId, p_date: date }));
export const setLateness = (on) => run(supabase.rpc("set_lateness", { p_on: on }));

// Staff: only their own. Null while lateness is off.
export const myLateness = () => run(supabase.rpc("my_lateness"));
export const readWarning = ({ date, nth }) => run(supabase.rpc("read_warning", { p_date: date, p_nth: nth }));
