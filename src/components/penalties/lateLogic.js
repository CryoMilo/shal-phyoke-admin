// Words and lists for lateness. Every count and step comes from the database (late_steps).
import { dayLabel, shortDate } from "../employees/employeeLogic";
import { toBangkokDateString } from "../../utils/dateUtils";

export const LEVELS = { small: "Up to 10 min", mid: "11 to 45 min", long: "Over 45 min" };
const CLEANING = { fridge: "fridge", ice_bucket: "ice bucket" };
const capital = (s) => s[0].toUpperCase() + s.slice(1);

export const minutesText = (n) => {
	const [h, m] = [Math.floor(n / 60), n % 60];
	return [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(" ");
};
export const nthText = (n) => `${n}${[11, 12, 13].includes(n % 100) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th")}`;

// What a late leads to, for the excuse sheet.
export const resultText = ({ level, nth }) => {
	if (level === "small") return { 3: "Closing cleanup for a week", 5: "1 extra hour, talk, warning" }[nth] ?? "Count only";
	if (level === "mid" || nth === 1) return "Time owed";
	if (nth <= 3) return "Warning, grease filter";
	return { 4: "Talk, warning, cleaning", 5: "Talk, last warning" }[nth] ?? "Your decision";
};

// The same late in a person's history, with what has been done.
export const historyText = (late) => {
	const read = late.read_at ? `, read ${shortDate(toBangkokDateString(new Date(late.read_at)))}` : "";
	const what = late.needs_talk
		? "talk to do"
		: late.level === "long" && late.nth === 4
			? `talk, ${CLEANING[late.cleaning]}, grease filter`
			: late.level === "long" && late.nth === 5
				? "last warning"
				: resultText(late).toLowerCase();
	return `${nthText(late.nth)} · ${what}${read}`;
};

export const dutyText = (duty) => ({ cleanup: "Closing cleanup", grease: "Grease filter, alone" })[duty] ?? `${capital(CLEANING[duty])} and grease filter, alone`;
export const owedText = ({ missed, since }, today) => (missed ? "Includes a missed check-out" : since === today ? "From today" : `From ${dayLabel(since)}`);

const daysApart = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 864e5);
const untilText = (until, today) => (Math.abs(daysApart(today, until)) < 7 && until >= today ? dayLabel(until).split(" ")[0] : shortDate(until)).replace(",", "");

const talkText = ({ level, nth }) => (level === "small" ? "Private talk with warning" : nth === 4 ? "Talk with warning, choose cleaning" : "Talk with last warning");

// Talks to have and duties to tick off. A closing cleanup stays until an admin ticks it.
export const toDo = (people, today) =>
	people.flatMap((p) =>
		p.lates.flatMap((late) => {
			const base = { employeeId: p.employee_id, late };
			if (late.needs_talk) return [{ ...base, type: "talk", text: talkText(late) }];
			if (late.duty && !late.done) return [{ ...base, type: "duty", text: dutyText(late.duty) + (late.until ? `, until ${untilText(late.until, today)}` : "") }];
			return [];
		}),
	);

// The 6th time and later over 45 minutes. The notice stays a month; the person's history always says it.
export const toDecide = (people, today) =>
	people.flatMap((p) => {
		const late = p.lates.find((l) => l.level === "long" && l.nth >= 6);
		return late && daysApart(late.work_date, today) <= 30 ? [{ employeeId: p.employee_id, late }] : [];
	});
