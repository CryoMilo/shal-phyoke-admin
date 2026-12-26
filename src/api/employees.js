import { supabase } from "../services/supabase";
import { run, ApiError } from "./client";
import { accountAction } from "./accounts";
import { compressImage } from "../utils/compressImage";
import { payslipSlip } from "../utils/payslipSlip";
import { getStaffAccess } from "./settings";

// ── Months: "yyyy-mm", in Bangkok time ──
const nextMonth = (month) => {
	const [y, m] = month.split("-").map(Number);
	return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
};
export const monthRange = (month) => ({
	from: `${month}-01`,
	to: `${nextMonth(month)}-01`,
	fromTs: `${month}-01T00:00:00+07:00`,
	toTs: `${nextMonth(month)}-01T00:00:00+07:00`,
});

// ── Employees (admins see everyone; staff only themselves, by RLS) ──
export const listEmployees = () => run(supabase.from("employees").select("*").order("name"));
export const getEmployee = (id) => run(supabase.from("employees").select("*").eq("id", id).single());
export const getMyEmployee = async () => {
	const id = await run(supabase.rpc("my_employee_id"));
	return id ? getEmployee(id) : null;
};

// Names, positions, photos and birthday flags for every shop account (the POS trip picker, banners).
export const listStaffDirectory = () => run(supabase.rpc("staff_directory"));

// Creates the employee and, with a username, their PIN sign-in (the starting PIN is the birthday or `pin`).
export const createEmployee = (employee, username, pin) =>
	accountAction("create_employee", { employee, username: username || undefined, pin: pin || undefined });

export const updateEmployee = (id, updates) =>
	run(supabase.from("employees").update({ ...updates, updated_at: new Date().toISOString() }).eq("id", id).select().single());

// Per active employee: expired and expiring documents, waiting requests (admins).
export const listAttention = () => run(supabase.rpc("employee_attention"));

// ── Photos (private bucket; signed URLs) ──
const PHOTOS = "employee-photos";
export const uploadPhoto = async (employeeId, file, { own = false } = {}) => {
	const blob = await compressImage(file, 640, 0.8);
	const path = `${employeeId}/${Date.now()}.jpg`;
	await run(supabase.storage.from(PHOTOS).upload(path, blob, { contentType: "image/jpeg" }));
	if (own) await run(supabase.rpc("set_my_photo", { p_path: path }));
	else await updateEmployee(employeeId, { photo_path: path });
	return path;
};

// { path: url } for the given photo paths, valid for an hour.
export const signPhotos = async (paths) => {
	const list = [...new Set(paths.filter(Boolean))];
	if (!list.length) return {};
	const data = await run(supabase.storage.from(PHOTOS).createSignedUrls(list, 3600));
	return Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
};

// ── Time off: absences and day-off requests (employee_absences) ──
const TIME_OFF_SELECT = "*, employee:employee_id(id, name, photo_path)";

export const listTimeOff = (month) => {
	const { from, to } = monthRange(month);
	return run(supabase.from("employee_absences").select(TIME_OFF_SELECT).gte("absence_date", from).lt("absence_date", to).order("absence_date"));
};
export const listWaitingTimeOff = () =>
	run(supabase.from("employee_absences").select(TIME_OFF_SELECT).eq("status", "waiting").order("absence_date"));
export const listEmployeeTimeOff = (employeeId) =>
	run(supabase.from("employee_absences").select("*").eq("employee_id", employeeId).order("absence_date", { ascending: false }).limit(60));

// Every day from `from` to `to` (yyyy-mm-dd, inclusive).
export const daysBetween = (from, to) => {
	const out = [];
	for (let d = new Date(`${from}T12:00:00Z`); d <= new Date(`${to}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
		out.push(d.toISOString().slice(0, 10));
	}
	return out;
};

const taken = (e, dates) => {
	if (e.code === "23505") throw new ApiError(`There is already time off on ${dates.length === 1 ? dates[0] : "one of those days"}.`, { cause: e, code: e.code });
	throw e;
};

// Admin: a day-off or an absence, approved straight away. One row per day.
export const addTimeOff = async ({ employeeId, kind, from, to, points, reason, deducted }) => {
	const requestId = crypto.randomUUID();
	const dates = daysBetween(from, to);
	const rows = dates.map((d) => ({
		employee_id: employeeId,
		absence_date: d,
		kind,
		status: "approved",
		points,
		reason: reason || null,
		deducted,
		request_id: requestId,
	}));
	try {
		return await run(supabase.from("employee_absences").insert(rows).select());
	} catch (e) {
		return taken(e, dates);
	}
};

// Staff: ask for a day off (the database allows only their own, waiting, rows).
export const requestDayOff = async ({ employeeId, from, to, points, reason }) => {
	const requestId = crypto.randomUUID();
	const dates = daysBetween(from, to);
	const rows = dates.map((d) => ({
		employee_id: employeeId,
		absence_date: d,
		kind: "day_off",
		status: "waiting",
		points,
		reason: reason || null,
		request_id: requestId,
		requested_at: new Date().toISOString(),
	}));
	try {
		return await run(supabase.from("employee_absences").insert(rows));
	} catch (e) {
		return taken(e, dates);
	}
};

// Approve or decline a whole request (all its days).
export const decideRequest = (row, { status, deducted = true, declineReason = null }) => {
	const q = supabase.from("employee_absences").update({ status, deducted, decline_reason: status === "declined" ? declineReason || null : null });
	return run(row.request_id ? q.eq("request_id", row.request_id) : q.eq("id", row.id));
};

export const setDeducted = (id, deducted) => run(supabase.from("employee_absences").update({ deducted }).eq("id", id));
export const deleteTimeOff = (id) => run(supabase.from("employee_absences").delete().eq("id", id));

// ── Documents ──
const DOCS = "employee-documents";
export const DOC_TYPES = [
	{ value: "passport", label: "Passport" },
	{ value: "visa", label: "Visa" },
	{ value: "work_permit", label: "Work permit" },
	{ value: "pink_card", label: "Pink card" },
	{ value: "contract", label: "Contract" },
	{ value: "other", label: "Other" },
];

// Current documents first-class; replaced ones come along for "Older versions".
export const listDocuments = (employeeId) =>
	run(supabase.from("employee_documents").select("*").eq("employee_id", employeeId).order("created_at", { ascending: false }));

// files: File[] (PDF or photos). Photos are shrunk; a PDF goes as it is.
export const uploadDocument = async ({ employeeId, docType, title, expiresOn, note, files, replaces }) => {
	const id = crypto.randomUUID();
	const stored = [];
	for (const [i, file] of files.entries()) {
		const pdf = file.type === "application/pdf";
		const body = pdf ? file : await compressImage(file, 2000, 0.85);
		const path = `${employeeId}/${id}/${i + 1}.${pdf ? "pdf" : "jpg"}`;
		await run(supabase.storage.from(DOCS).upload(path, body, { contentType: pdf ? "application/pdf" : "image/jpeg" }));
		stored.push({ path, type: pdf ? "pdf" : "image" });
	}
	const doc = await run(
		supabase
			.from("employee_documents")
			.insert({ id, employee_id: employeeId, doc_type: docType, title, expires_on: expiresOn || null, note: note || null, files: stored })
			.select()
			.single()
	);
	if (replaces) await run(supabase.from("employee_documents").update({ replaced_by: id }).eq("id", replaces));
	return doc;
};

export const signDocumentFile = async (path) => (await run(supabase.storage.from(DOCS).createSignedUrl(path, 600))).signedUrl;

// ── Advances ──
export const listAdvances = (month, employeeId) => {
	const { from, to } = monthRange(month);
	let q = supabase.from("employee_advances").select("*").gte("paid_on", from).lt("paid_on", to).order("paid_on");
	if (employeeId) q = q.eq("employee_id", employeeId);
	return run(q);
};
export const addAdvance = ({ employeeId, amount, paidOn, note }) =>
	run(supabase.from("employee_advances").insert({ employee_id: employeeId, amount, paid_on: paidOn, note: note || null }).select().single());
export const deleteAdvance = (id) => run(supabase.from("employee_advances").delete().eq("id", id));

// ── Trips for pay ──
export const listMonthTripsForPay = (month, employeeId) => {
	const { fromTs, toTs } = monthRange(month);
	let q = supabase.from("delivery_trips").select("id, employee_id, trip_fee, order_count, created_at").gte("created_at", fromTs).lt("created_at", toTs);
	if (employeeId) q = q.eq("employee_id", employeeId);
	return run(q);
};

// ── Payslips ──
export const listPayslips = (month) => run(supabase.from("payslips").select("*").eq("month", `${month}-01`));
export const listEmployeePayslips = (employeeId) =>
	run(supabase.from("payslips").select("*").eq("employee_id", employeeId).order("month", { ascending: false }));
// Sends a saved payslip to the shop's thermal printer (print-bridge, payslip_prints).
export const printPayslip = async (id) => {
	const [payslip, access] = await Promise.all([run(supabase.from("payslips").select("*, employee:employee_id(*)").eq("id", id).single()), getStaffAccess()]);
	return run(supabase.rpc("print_payslip", { p_payslip_id: id, p_slip: payslipSlip(payslip, access.openingDays) }));
};

// Insert (Generate) or update (Save changes) the frozen payslip.
export const savePayslip = (row) =>
	row.id
		? run(supabase.from("payslips").update(row).eq("id", row.id).select().single())
		: run(supabase.from("payslips").insert(row).select().single());

export const markPayslipPaid = (id) => run(supabase.rpc("mark_payslip_paid", { p_payslip_id: id }));
