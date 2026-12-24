// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toBangkokDateString } from "../../../utils/dateUtils";

const today = toBangkokDateString();
const shift = (n) => toBangkokDateString(new Date(new Date(`${today}T12:00:00+07:00`).getTime() + n * 864e5));
const yesterday = shift(-1);
const at = (time, date = today) => `${date}T${time}:00+07:00`;
const q = vi.hoisted(() => ({ day: {}, dayArgs: [], decide: vi.fn(() => Promise.resolve()), add: vi.fn(() => Promise.resolve()) }));
const ok = (data) => ({ data, refetch: () => {} });
vi.mock("../../../queries/checkIns", () => ({
	useCheckInDay: (date) => (q.dayArgs.push(date), q.day.error ? { isError: true, refetch: () => {} } : ok(q.day.rows)),
	useOffOn: () => ok(q.day.off),
	useWaitingCheckIns: () => ok(q.day.waiting),
	useMissingOut: () => ok(q.day.missing),
	useDecideCheckIn: () => ({ mutateAsync: q.decide, isPending: false }),
	useAddCheckIn: () => ({ mutateAsync: q.add, isPending: false }),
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

const ask = { id: "r1", employee_id: "a", kind: "in", status: "waiting", work_date: today, at: at("08:51"), wifi_ok: false, distance_m: 4012, other_phone: false, phone_owner: null };
const theirs = { ...ask, id: "r2", employee_id: "s", at: at("09:02"), wifi_ok: true, distance_m: null, other_phone: true, phone_owner: "m" };
beforeEach(() => {
	q.dayArgs = [];
	q.day = {
		rows: [
			{ id: "1", employee_id: "m", kind: "in", status: "ok", via: "wifi", at: at("08:47") },
			{ id: "2", employee_id: "t", kind: "in", status: "ok", via: "location", at: at("08:56") },
			{ id: "3", employee_id: "h", kind: "in", status: "ok", via: "admin", wifi_ok: null, decided_name: "boss", note: "Phone was flat", at: at("06:00") },
			{ id: "4", employee_id: "h", kind: "out", status: "ok", via: "wifi", at: at("08:00") },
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
	q.decide.mockClear();
	q.add.mockClear();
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
		expect(here.getAllByText("Location only")).toHaveLength(1);
		const out = group("Out · 1");
		expect(out.getByText("06:00–08:00")).toBeTruthy();
		expect(out.getByText("Added by boss · Phone was flat")).toBeTruthy();
		expect(group("Not in yet · 3").getByText("09:00–18:00")).toBeTruthy();
		expect(group("Off today · 1").getByText("Day-off")).toBeTruthy();
	});

	it("shows the reasons, then approves or declines", async () => {
		render(<CheckInsTab />);
		fireEvent.click(screen.getByRole("button", { name: /Asked to check in, 08:51/ }));
		expect(await screen.findByText("Approve Aung Ko’s check-in?")).toBeTruthy();
		expect(screen.getByText("Not connected")).toBeTruthy();
		expect(screen.getByText("About 4 km away")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Approve" }));
		await waitFor(() => expect(q.decide).toHaveBeenCalledWith({ id: "r1", ok: true }));
		fireEvent.click(screen.getByRole("button", { name: /Asked on Min Khant’s phone/, hidden: true }));
		expect(await screen.findByText("Approve Su Su’s check-in?")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Decline" }));
		await waitFor(() => expect(q.decide).toHaveBeenLastCalledWith({ id: "r2", ok: false }));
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
