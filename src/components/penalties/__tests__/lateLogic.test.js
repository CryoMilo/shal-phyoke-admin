import { describe, expect, it } from "vitest";
import { dutyText, historyText, minutesText, nthText, owedText, resultText, toDecide, toDo } from "../lateLogic";

const late = (level, nth, extra = {}) => ({ work_date: "2026-12-22", minutes: 52, level, nth, excused: false, needs_talk: false, warned: false, last: false, duty: null, until: null, done: false, read_at: null, ...extra });
const today = "2026-12-24";

describe("lateness words", () => {
	it("minutes and counts", () => {
		expect([0, 52, 60, 65].map(minutesText)).toEqual(["0 min", "52 min", "1 h", "1 h 5 min"]);
		expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(nthText)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd"]);
	});
	it.each([
		["small", 1, "Count only"],
		["small", 3, "Count only, with a reminder"],
		["small", 4, "Closing cleanup for 3 days"],
		["small", 5, "Talk, time owed"],
		["small", 6, "Time owed"],
		["mid", 7, "Time owed"],
		["long", 1, "Time owed"],
		["long", 2, "Warning, back alley"],
		["long", 3, "Warning, wall mounted fans"],
		["long", 4, "Talk, warning, fridge, grease filter"],
		["long", 5, "Talk, last warning"],
		["long", 7, "Your decision"],
	])("%s %i: %s", (level, nth, text) => expect(resultText(late(level, nth))).toBe(text));
	it("history, as in the mockup", () => {
		expect(historyText(late("long", 6))).toBe("6th · your decision");
		expect(historyText(late("long", 5, { warned: true, last: true, read_at: "2026-12-07T03:00:00Z" }))).toBe("5th · last warning, read 7 Dec");
		expect(historyText(late("long", 5, { needs_talk: true }))).toBe("5th · talk to do");
		expect(historyText(late("long", 4, { warned: true, duty: "fridge" }))).toBe("4th · talk, warning, fridge, grease filter");
		expect(historyText(late("long", 3, { warned: true, duty: "fans" }))).toBe("3rd · warning, wall mounted fans");
		expect(historyText(late("long", 1))).toBe("1st · time owed");
		expect(historyText(late("small", 2))).toBe("2nd · count only");
	});
	it("duties", () => {
		expect(["cleanup", "alley", "fans", "fridge"].map(dutyText)).toEqual(["Closing cleanup", "Back alley, alone", "Wall mounted fans, alone", "Fridge and grease filter, alone"]);
	});
	it("where owed time comes from", () => {
		expect(owedText({ missed: true, since: today }, today)).toBe("Includes a missed check-out");
		expect(owedText({ missed: false, since: today }, today)).toBe("From today");
		expect(owedText({ missed: false, since: "2026-12-22" }, today)).toBe("From Tue 22 Dec");
	});
});

describe("what admins must do", () => {
	const people = [
		{ employee_id: "a", lates: [late("long", 4, { needs_talk: true })] },
		{ employee_id: "s", lates: [late("long", 2, { warned: true, duty: "alley" }), late("long", 3, { duty: "fans", done: true })] },
		{ employee_id: "z", lates: [late("small", 4, { duty: "cleanup", until: "2026-12-26" }), late("small", 5, { needs_talk: true })] },
		{ employee_id: "m", lates: [late("long", 7), late("long", 6)] },
		{ employee_id: "o", lates: [late("long", 6, { work_date: "2026-11-20" })] },
	];
	it("talks to have and duties to tick", () => {
		expect(toDo(people, today).map((t) => [t.employeeId, t.type, t.text])).toEqual([
			["a", "talk", "Talk with warning"],
			["s", "duty", "Back alley, alone"],
			["z", "duty", "Closing cleanup, until Sat"],
			["z", "talk", "Private talk"],
		]);
		expect(toDo([{ employee_id: "z", lates: [late("small", 4, { duty: "cleanup", until: "2026-12-10" })] }], today)[0].text).toBe("Closing cleanup, until 10 Dec");
	});
	it("the 6th time and later, for 30 days, once per person", () => {
		expect(toDecide(people, today).map((d) => [d.employeeId, d.late.nth])).toEqual([["m", 7]]);
	});
});
