// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toBangkokDateString } from "../../../utils/dateUtils";

const l = vi.hoisted(() => ({ q: {}, read: vi.fn(() => Promise.resolve()) }));
vi.mock("../../../queries/penalties", () => ({ useMyLateness: () => l.q, useReadWarning: () => ({ mutateAsync: l.read, isPending: false }) }));
import MyLateness from "../MyLateness";

const today = toBangkokDateString();
const yesterday = toBangkokDateString(new Date(Date.now() - 864e5));
const quiet = { small: 0, long: 0, owes: 0, late_today: 0, extra_today: 0, auto: null, duties: [], warnings: [] };
const show = (data) => {
	l.q = { data: data && { ...quiet, ...data } };
	return render(<MyLateness />);
};
const words = () => document.body.textContent;
afterEach(() => {
	expect(words()).not.toMatch(/party|buffet|wi-?fi|location/i);
	cleanup();
	vi.clearAllMocks();
});

describe("My Profile, lateness", () => {
	it("shows nothing while lateness is off", () => {
		expect(show(null).container.textContent).toBe("");
	});
	it("shows their counts and the time they owe", () => {
		show({ small: 1, long: 2, owes: 75 });
		expect(words()).toMatch(/Up to 10 min · \w{3,4}1/);
		expect(words()).toContain("Over 45 min · 12 months2");
		expect(words()).toContain("Time you owe1 h 15 min");
		expect(screen.queryByText("For you to do")).toBeNull();
	});
	it("shows a warning to read, and says it was read", async () => {
		show({ warnings: [{ date: today, minutes: 52, nth: 2, last: false, text: "Su Su, you were late.\n\nThis is the 2nd time." }], duties: [{ date: today, duty: "alley", until: null }] });
		expect(screen.getByText("Clean the back alley, alone")).toBeTruthy();
		expect(screen.getByText("During your shift. An admin ticks it off.")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Read" }));
		expect(await screen.findByText("Written warning")).toBeTruthy();
		expect(screen.getByText("This is the 2nd time.")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "I have read this" }));
		await waitFor(() => expect(l.read).toHaveBeenCalledWith({ date: today, nth: 2 }));
	});
	it("reminds them at the 3rd small late only", () => {
		const reminder = "Late 3 times this month. Next time is closing cleanup for 3 days.";
		show({ small: 3 });
		expect(screen.getByText(reminder)).toBeTruthy();
		cleanup();
		show({ small: 4, duties: [{ date: today, duty: "fans", until: null }] });
		expect(screen.queryByText(reminder)).toBeNull();
		expect(screen.getByText("Clean the wall mounted fans, alone")).toBeTruthy();
	});
	it("names a last warning", async () => {
		show({ warnings: [{ date: today, minutes: 52, nth: 5, last: true, text: "x" }] });
		fireEvent.click(screen.getByRole("button", { name: "Read" }));
		expect(await screen.findByText("Last warning")).toBeTruthy();
	});
	it("explains an automatic check-out", () => {
		show({ auto: { date: yesterday, at: `${yesterday}T17:30:00+07:00` }, duties: [{ date: yesterday, duty: "cleanup", until: "2026-12-26" }, { date: yesterday, duty: "fridge", until: null }] });
		expect(screen.getByText("Yesterday")).toBeTruthy();
		expect(screen.getByText("17:30")).toBeTruthy();
		expect(screen.getByText("You didn’t check out, so you owe 30 minutes. If you worked later, tell an admin.")).toBeTruthy();
		expect(screen.getByText("Every shift until Sat 26 Dec")).toBeTruthy();
		expect(screen.getByText("Clean the fridge and the grease filter, alone")).toBeTruthy();
	});
});
