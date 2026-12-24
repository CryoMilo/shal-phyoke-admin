import { formatBaht } from "../../utils/money";
import { toBangkokDateString } from "../../utils/dateUtils";

export const initials = (name = "") =>
	name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((w) => w[0].toUpperCase())
		.join("") || "?";

// A steady colour per person for photo placeholders (white text stays readable on all of them).
const COLORS = ["#c2185b", "#2c8073", "#a4521c", "#5b6ee1", "#8a6d00", "#0f766e", "#7c3aed", "#b45309"];
export const colorFor = (id = "") => COLORS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];

export const shiftText = (e) => (e.shift_start && e.shift_end ? `${e.shift_start.slice(0, 5)}–${e.shift_end.slice(0, 5)}` : null);
export const payText = (e) =>
	e.salary != null ? `${formatBaht(e.salary)} / month` : e.daily_rate != null ? `${formatBaht(e.daily_rate)} / day` : "—";
export const maskAccount = (n) => (n ? `••• ${String(n).slice(-4)}` : "");

export const thisMonth = () => toBangkokDateString().slice(0, 7);
export const monthLabel = (month) =>
	new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
export const shiftMonth = (month, by) => {
	const [y, m] = month.split("-").map(Number);
	const d = new Date(Date.UTC(y, m - 1 + by, 1));
	return d.toISOString().slice(0, 7);
};
export const dayLabel = (ymd) =>
	new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export const shortDate = (ymd) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const daysUntil = (ymd) => Math.round((new Date(`${ymd}T12:00:00Z`) - new Date(`${toBangkokDateString()}T12:00:00Z`)) / 864e5);

// { tone, label } for a document's expiry: Expired, n days left (≤ 30), Valid, No expiry.
export const docStatus = (doc) => {
	if (!doc.expires_on) return { tone: "neutral", label: "No expiry", rank: 3 };
	const d = daysUntil(doc.expires_on);
	if (d < 0) return { tone: "error", label: d === -1 ? "Expired yesterday" : `Expired ${-d} days ago`, rank: 0 };
	if (d <= 30) return { tone: "warning", label: d === 0 ? "Expires today" : `${d} day${d === 1 ? "" : "s"} left`, rank: 1 };
	return { tone: "success", label: "Valid", rank: 2 };
};

export const DOC_LABELS = { passport: "Passport", visa: "Visa", work_permit: "Work permit", pink_card: "Pink card", contract: "Contract", other: "Other" };

// "Full day" / "Half day" (employee_absences.points is 1 or 0.5).
export const lengthLabel = (points) => (Number(points) === 0.5 ? "Half day" : "Full day");

// Group the rows of one request (one row per day) into { first, last, rows }.
export const groupRequests = (rows) => {
	const map = new Map();
	for (const r of rows) {
		const k = r.request_id ?? r.id;
		if (!map.has(k)) map.set(k, []);
		map.get(k).push(r);
	}
	return [...map.values()].map((rs) => {
		const sorted = [...rs].sort((a, b) => a.absence_date.localeCompare(b.absence_date));
		return { key: sorted[0].request_id ?? sorted[0].id, first: sorted[0], last: sorted[sorted.length - 1], rows: sorted };
	});
};

export const requestDates = (g) =>
	g.rows.length === 1
		? `${dayLabel(g.first.absence_date)} · ${lengthLabel(g.first.points).toLowerCase()}`
		: `${dayLabel(g.first.absence_date)} – ${dayLabel(g.last.absence_date)} · ${g.rows.length} days`;
