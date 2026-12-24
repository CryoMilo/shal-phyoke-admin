import { supabase } from "../services/supabase";
import { run } from "./client";
import { phoneId } from "../components/checkIns/checkInLogic";

// ── Staff: every rule lives in the database; the answer is one word (see runCheckIn) ──
export const staffCheckIn = ({ kind, code, lat, lng, accuracy, noLocation }) =>
	run(
		supabase.rpc("staff_check_in", {
			p_kind: kind,
			p_phone: phoneId(),
			p_code: code ?? null,
			p_lat: lat ?? null,
			p_lng: lng ?? null,
			p_accuracy: accuracy ?? null,
			p_no_location: noLocation ?? false,
		}),
	);
// { in: { at, status } | null, out: { at, status } | null }
export const myCheckInToday = () => run(supabase.rpc("my_check_in_today"));

// ── Admins ──
export const listCheckIns = (date) => run(supabase.from("staff_check_ins").select("*").eq("work_date", date).neq("status", "declined"));
export const listWaitingCheckIns = () => run(supabase.from("staff_check_ins").select("*").eq("status", "waiting").order("at"));
export const listMissingOut = () => run(supabase.rpc("check_ins_missing_out"));
export const listOffOn = (date) =>
	run(supabase.from("employee_absences").select("employee_id, kind, points").eq("absence_date", date).eq("status", "approved"));
export const decideCheckIn = (id, ok) => run(supabase.rpc("decide_check_in", { p_id: id, p_ok: ok }));
export const addCheckIn = ({ employeeId, kind, date, time, note }) =>
	run(supabase.rpc("add_check_in", { p_employee: employeeId, p_kind: kind, p_date: date, p_time: time, p_note: note || null }));

// ── Setup ──
export const getCheckInSetup = () => run(supabase.rpc("check_in_setup"));
export const setShopSpot = ({ lat, lng }) => run(supabase.rpc("set_shop_spot", { p_lat: lat, p_lng: lng }));
export const newCheckInCode = () => run(supabase.rpc("new_check_in_code"));
export const listStaffPhones = () => run(supabase.from("staff_phones").select("employee_id, since"));
export const removeStaffPhone = (employeeId) => run(supabase.from("staff_phones").delete().eq("employee_id", employeeId));
