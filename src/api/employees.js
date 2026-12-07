import { supabase } from "../services/supabase";
import { run, ApiError } from "./client";
import { accountAction } from "./accounts";

export const listEmployees = () => run(supabase.from("employees").select("*").order("name"));

// Creates the employee and their PIN sign-in together. Returns { employee, account? }.
export const createEmployee = (employee, username) =>
	accountAction("create_employee", { employee, username: username || undefined });

export const updateEmployee = (id, updates) =>
	run(
		supabase
			.from("employees")
			.update({ ...updates, updated_at: new Date().toISOString() })
			.eq("id", id)
			.select()
			.single()
	);

// Deletes the employee and their sign-in; refused (with a reason) if they have delivery trips.
export const deleteEmployee = (id) => accountAction("delete_employee", { employee_id: id });

const ABSENCE_SELECT = "*, employee:employee_id(id, name)";

// monthStr: "yyyy-mm"; without it, every absence.
export const listAbsences = (monthStr) => {
	let q = supabase.from("employee_absences").select(ABSENCE_SELECT).order("absence_date", { ascending: false });
	if (monthStr) {
		const [year, month] = monthStr.split("-").map(Number);
		const lastDay = new Date(year, month, 0).getDate();
		q = q.gte("absence_date", `${monthStr}-01`).lte("absence_date", `${monthStr}-${String(lastDay).padStart(2, "0")}`);
	}
	return run(q);
};

export const addAbsence = async (absence) => {
	try {
		return await run(supabase.from("employee_absences").insert([absence]).select(ABSENCE_SELECT).single());
	} catch (e) {
		if (e.code === "23505") throw new ApiError("Absence already recorded for this employee on this date", { cause: e, code: e.code });
		throw e;
	}
};

export const updateAbsence = (id, updates) =>
	run(supabase.from("employee_absences").update(updates).eq("id", id).select(ABSENCE_SELECT).single());

export const deleteAbsence = (id) => run(supabase.from("employee_absences").delete().eq("id", id));
