// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toBangkokDateString } from "../../../utils/dateUtils";

const today = toBangkokDateString();
const shift = (n) => toBangkokDateString(new Date(new Date(`${today}T12:00:00+07:00`).getTime() + n * 864e5));
const yesterday = shift(-1);
const at = (time, date = today) => `${date}T${time}:00+07:00`;
const q = vi.hoisted(() => ({ day: {}, dayArgs: [], decide: vi.fn(() => Promise.resolve()), add: vi.fn(() => Promise.resolve()), edit: vi.fn(() => Promise.resolve()) }));
const ok = (data) => ({ data, refetch: () => {} });
vi.mock("../../../queries/checkIns", () => ({
	useCheckInDay: (date) => (q.dayArgs.push(date), q.day.error ? { isError: true, refetch: () => {} } : ok(q.day.rows)),
	useCheckInPhotos: (paths) => Object.fromEntries(paths.filter(Boolean).map((p) => [p, `https://photo.test/${p}`])),
	useOffOn: () => ok(q.day.off),
	useWaitingCheckIns: () => ok(q.day.waiting),
	useMissingOut: () => ok(q.day.missing),
	useDecideCheckIn: () => ({ mutateAsync: q.decide, isPending: false }),
	useEditCheckIns: () => ({ mutateAsync: q.edit, isPending: false }),
	useAddCheckIn: () => ({ mutateAsync: q.add, isPending: false }),
}));
const l = vi.hoisted(() => ({ data: {}, excuse: vi.fn(() => Promise.resolve()), talk: vi.fn(() => Promise.resolve()), done: vi.fn(() => Promise.resolve()) }));
vi.mock("../../../queries/penalties", () => ({
	useLateness: () => l.data,
	useExcuseLate: () => ({ mutateAsync: l.excuse, isPending: false }),
	useLateTalk: () => ({ mutateAsync: l.talk, isPending: false }),
	useLateDutyDone: () => ({ mutateAsync: l.done, isPending: false }),
}));
vi.mock("../../../queries/employees", () => ({
	useEmployees: () =>
		ok([
			{ id: "a", name: "Aung Ko", is_active: true, shift_start: "09:00:00", shift_end: "18:00:00" },
			{ id: "s", name: "Su Su", is_active: true },
			{ id: "z", name: "Zaw", is_active: true },
			{ id: "m", name: "Min Khant", is_active: true },
			{ id: "t", name: "Thiri", is_active: true },
			{ id: "e", name: "Ei Phyu", is_active: true },
			{ id: "h", name: "Hla", is_active: true },
		]),
	usePhotoUrls: () => ({}),
}));
import CheckInsTab from "../CheckInsTab";

const ask = { id: "r1", employee_id: "a", kind: "in", status: "waiting", work_date: today, at: at("08:51"), at_shop: false, distance_m: 4012, other_phone: false, phone_owner: null };
const theirs = { ...ask, id: "r2", employee_id: "s", at: at("09:02"), at_shop: null, distance_m: null, other_phone: true, phone_owner: "m" };
const late = (level, nth, minutes, extra = {}) => ({
	work_date: today, in_at: at("09:52"), shift_start: "09:00:00", minutes, level, nth, excused: false, excused_by: null, reason: null,
	needs_talk: false, warned: false, last: false, duty: null, until: null, done: false, read_at: null, ...extra,
});
const person = (employee_id, lates = [], extra = {}) => ({ employee_id, owes: 0, since: null, missed: false, auto: null, lates, warnings: [], ...extra });
beforeEach(() => {
	l.data = { data: { from: yesterday, people: [] }, refetch: () => {} };
	q.dayArgs = [];
	q.day = {
		rows: [
			{ id: "1", employee_id: "m", kind: "in", status: "ok", via: "location", at: at("08:47") },
			{ id: "2", employee_id: "t", kind: "in", status: "ok", via: "location", at: at("08:56") },
			{ id: "3", employee_id: "h", kind: "in", status: "ok", via: "admin", added: true, decided_name: "boss", note: "Phone was flat", at: at("06:00") },
			{ id: "4", employee_id: "h", kind: "out", status: "ok", via: "location", at: at("08:00") },
			ask,
			theirs,
		],
		off: [{ employee_id: "e", kind: "day_off", points: 1 }],
		waiting: [ask, theirs],
		missing: [{ employee_id: "z", work_date: yesterday }],
	};
});
afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});
const group = (name) => within(screen.getByRole("region", { name }));

describe("Employees › Check-ins", () => {
	it("groups the day", () => {
		render(<CheckInsTab />);
		const waiting = group("Waiting for you · 3");
		expect(waiting.getByText("Asked to check in, 08:51")).toBeTruthy();
		expect(waiting.getByText("Asked on Min Khant’s phone, 09:02")).toBeTruthy();
		expect(waiting.getByText(/^No check-out on /)).toBeTruthy();
		const here = group("In · 2");
		expect(here.getByText("08:47")).toBeTruthy();
		const out = group("Out · 1");
		expect(out.getByText("06:00–08:00")).toBeTruthy();
		expect(out.getByText("Added by boss · Phone was flat")).toBeTruthy();
		expect(group("Not in yet · 1").getByText("Zaw")).toBeTruthy(); // those waiting are listed once
		expect(group("Off today · 1").getByText("Day-off")).toBeTruthy();
	});

	it("shows the reasons, then approves or declines", async () => {
		render(<CheckInsTab />);
		fireEvent.click(screen.getByRole("button", { name: /Asked to check in, 08:51/ }));
		expect(await screen.findByText("Approve Aung Ko’s check-in?")).toBeTruthy();
		expect(screen.getByText("About 4 km away")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Approve" }));
		await waitFor(() => expect(q.decide).toHaveBeenCalledWith({ id: "r1", ok: true }));
		fireEvent.click(screen.getByRole("button", { name: /Asked on Min Khant’s phone/, hidden: true }));
		expect(await screen.findByText("Approve Su Su’s check-in?")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Decline" }));
		await waitFor(() => expect(q.decide).toHaveBeenLastCalledWith({ id: "r2", ok: false }));
	});

	it("a coworker's photo: in the row, large before deciding, and kept after", async () => {
		const photo = { ...ask, helped_by: "t", photo_path: "t/a.jpg", at_shop: true, distance_m: 5 };
		q.day.waiting = [photo, { ...photo, id: "r5", employee_id: "m", kind: "out", photo_path: "t/b.jpg", at: at("18:02") }];
		q.day.rows = [{ ...photo, id: "9", employee_id: "z", status: "ok", via: "admin", photo_path: "t/c.jpg", decided_name: "boss" }];
		const { container } = render(<CheckInsTab />);
		expect(container.querySelector('img[src="https://photo.test/t/a.jpg"]')).toBeTruthy();
		expect(screen.getByText("Check-out photo from Thiri, 18:02")).toBeTruthy();
		const here = group("In · 1");
		expect(here.getByText("Photo from Thiri")).toBeTruthy();
		fireEvent.click(here.getByRole("button", { name: "Photo of Zaw" }));
		expect(await screen.findByText("Check in 08:51 · photo from Thiri")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Done" }));
		fireEvent.click(screen.getByRole("button", { name: /Photo from Thiri, 08:51/, hidden: true }));
		expect(await screen.findByText("Approve Aung Ko’s check-in?")).toBeTruthy();
		expect(screen.getByAltText("Photo of Aung Ko").src).toBe("https://photo.test/t/a.jpg");
		expect(screen.getByText("At the shop")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Approve" }));
		await waitFor(() => expect(q.decide).toHaveBeenCalledWith({ id: "r1", ok: true }));
	});

	it("a missing check-out opens the form filled in", async () => {
		render(<CheckInsTab />);
		fireEvent.click(screen.getByRole("button", { name: /No check-out on/ }));
		expect(await screen.findByText("Add a time")).toBeTruthy();
		expect(screen.getByLabelText("Who").value).toBe("z");
		expect(screen.getByRole("radio", { name: "Check out" }).getAttribute("aria-checked")).toBe("true");
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByText("Set the time")).toBeTruthy();
		expect(q.add).not.toHaveBeenCalled();
	});

	it("needs a person before saving", async () => {
		render(<CheckInsTab />);
		fireEvent.click(screen.getByRole("button", { name: "Add" }));
		fireEvent.click(await screen.findByRole("button", { name: "Save" }));
		expect(await screen.findByText("Choose who")).toBeTruthy();
	});

	it("edits a day's times, and says what they were", async () => {
		q.day.rows = [
			{ id: "3", employee_id: "h", kind: "in", status: "ok", via: "admin", added: true, decided_name: "boss", note: "Forgot", at: at("09:00"), was: at("09:12") },
			{ id: "4", employee_id: "h", kind: "out", status: "ok", via: "location", at: at("18:00") },
		];
		render(<CheckInsTab />);
		expect(screen.getByText("Edited by boss · was 09:12–18:00 · Forgot")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Edit Hla’s times" }));
		expect(await screen.findByLabelText("Check in: 09:00")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Save" }).disabled).toBe(true);
		fireEvent.click(screen.getByLabelText("Check out: 18:00"));
		fireEvent.click(await screen.findByRole("button", { name: "Clear" }));
		fireEvent.change(screen.getByLabelText("Reason, optional"), { target: { value: " Still here " } });
		fireEvent.click(screen.getByText("Save"));
		await waitFor(() => expect(q.edit).toHaveBeenCalledWith({ employeeId: "h", date: today, in: "09:00", out: "", note: "Still here" }));
	});

	it("steps through days, never past today", () => {
		render(<CheckInsTab />);
		expect(screen.getByRole("button", { name: "Next day" }).disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
		expect(q.dayArgs.at(-1)).toBe(yesterday);
		expect(screen.getAllByText("No check-out")).toHaveLength(2);
		expect(screen.getByRole("region", { name: /^Not in · / })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Next day" }));
		expect(q.dayArgs.at(-1)).toBe(today);
	});

	it("says when the day can't load", () => {
		q.day.error = true;
		render(<CheckInsTab />);
		expect(screen.getByText("Couldn’t load check-ins")).toBeTruthy();
	});
});

describe("Employees › Check-ins, lateness", () => {
	const show = (people, from = yesterday) => {
		l.data = { data: { from, people }, refetch: () => {} };
		render(<CheckInsTab />);
	};
	const lateness = () => fireEvent.click(screen.getByRole("radio", { name: "Lateness" }));

	it("tags late people and yesterday's automatic check-outs on the day", () => {
		show([person("m", [late("long", 2, 52)]), person("t", [late("small", 1, 7)]), person("h", [late("mid", null, 20, { excused: true })]), person("z", [], { auto: { date: yesterday, at: at("17:30", yesterday) } })]);
		expect(screen.getByRole("button", { name: /Min Khant.*52 min late/ })).toBeTruthy();
		expect(screen.getByText("7 min late")).toBeTruthy();
		expect(group("Out · 1").getByText("Excused")).toBeTruthy();
		const notIn = group("Not in yet · 1");
		expect(notIn.getByText("Yesterday: checked out by the app, 17:30")).toBeTruthy();
		expect(notIn.getByText("Auto")).toBeTruthy();
	});

	it("still shows the day when lateness can't load", () => {
		l.data = { isError: true, refetch: () => {} };
		render(<CheckInsTab />);
		expect(group("In · 2").getByText("08:47")).toBeTruthy();
	});

	it("excuses a late", async () => {
		show([person("m", [late("long", 2, 52)])]);
		fireEvent.click(screen.getByRole("button", { name: /Min Khant.*52 min late/ }));
		expect(await screen.findByText("Min Khant, 52 min late")).toBeTruthy();
		expect(screen.getByText("2nd time")).toBeTruthy();
		expect(screen.getByText("Warning, back alley")).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Reason, optional"), { target: { value: "Flooded road" } });
		fireEvent.click(screen.getByRole("button", { name: "Excuse" }));
		await waitFor(() => expect(l.excuse).toHaveBeenCalledWith({ employeeId: "m", date: today, on: true, reason: "Flooded road" }));
	});

	it("lists what to do and who owes time", async () => {
		show([
			person("m", [late("long", 6, 50)]),
			person("a", [late("long", 4, 65, { needs_talk: true })], { owes: 65, since: today }),
			person("s", [late("long", 2, 52, { warned: true, duty: "alley" })], { owes: 52, since: yesterday, missed: true }),
		]);
		lateness();
		expect(screen.getByText("Min Khant was late over 45 minutes for the 6th time.")).toBeTruthy();
		const owed = group("Time owed");
		expect(owed.getByText("1 h 5 min")).toBeTruthy();
		expect(owed.getByText("Includes a missed check-out")).toBeTruthy();
		fireEvent.click(group("To do · 2").getByRole("button", { name: /^Done/ }));
		await waitFor(() => expect(l.done).toHaveBeenCalledWith({ employeeId: "s", date: today }));
	});

	it("the 4th time needs the talk ticked", async () => {
		show([person("a", [late("long", 4, 65, { needs_talk: true })])]);
		lateness();
		fireEvent.click(screen.getByRole("button", { name: /Talk with warning/ }));
		expect(await screen.findByText("Aung Ko, 4th time")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Save" }).disabled).toBe(true);
		expect(screen.getByText("Cleans the fridge and the grease filter, alone.")).toBeTruthy();
		expect(screen.queryByRole("radio")).toBeNull();
		fireEvent.click(screen.getByRole("checkbox", { name: "I have talked with Aung Ko" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(l.talk).toHaveBeenCalledWith({ employeeId: "a", date: today }));
	});

	it("the 5th has no cleaning", async () => {
		show([person("a", [late("long", 5, 65, { needs_talk: true })])]);
		lateness();
		fireEvent.click(screen.getByRole("button", { name: /Talk with last warning/ }));
		await screen.findByText("Aung Ko, 5th time");
		expect(screen.queryByText(/Cleans the/)).toBeNull();
		fireEvent.click(screen.getByRole("checkbox", { name: "I have talked with Aung Ko" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(l.talk).toHaveBeenCalledWith({ employeeId: "a", date: today }));
	});

	it("opens one person's history, with Excuse and Undo", async () => {
		show([person("m", [late("long", 6, 50), late("long", 1, 58, { work_date: yesterday }), late("long", null, 80, { work_date: shift(-2), excused: true, excused_by: "damian", reason: "Hospital with a parent" })])]);
		lateness();
		fireEvent.click(screen.getByRole("button", { name: /for the 6th time/ }));
		const page = within(await screen.findByRole("dialog"));
		expect(page.getByText("Over 45 min · 2 in 12 months")).toBeTruthy();
		expect(page.getByText("6th · your decision")).toBeTruthy();
		expect(page.getByText("“Hospital with a parent” · damian")).toBeTruthy();
		fireEvent.click(page.getByRole("button", { name: "Undo" }));
		await waitFor(() => expect(l.excuse).toHaveBeenCalledWith({ employeeId: "m", date: shift(-2), on: false }));
		fireEvent.click(page.getAllByRole("button", { name: "Excuse" })[0]);
		expect(await screen.findByText("Min Khant, 50 min late")).toBeTruthy();
	});

	it("says when it is off, or quiet", () => {
		show([], null);
		lateness();
		expect(screen.getByText("Lateness is off. Switch it on in Settings › Staff check-in.")).toBeTruthy();
		cleanup();
		show([person("m")]);
		lateness();
		expect(screen.getByText("Nothing to do, and nobody owes time.")).toBeTruthy();
	});
});
