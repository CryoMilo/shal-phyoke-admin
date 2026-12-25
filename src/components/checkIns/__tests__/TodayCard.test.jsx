// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ staffCheckIn: vi.fn(), myCheckInToday: vi.fn() }));
vi.mock("../../../api/checkIns", () => api);
const late = vi.hoisted(() => ({ myLateness: vi.fn() }));
vi.mock("../../../api/penalties", () => late);
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("../../../utils/toastUtils", () => ({ showToast: toast }));
const scanner = vi.hoisted(() => ({ read: null }));
vi.mock("../HelpCheckIn", () => ({ default: () => null })); // its own test
vi.mock("../QrScanner", () => ({
	default: ({ onRead }) => {
		scanner.read = onRead;
		return <div>camera</div>;
	},
}));
import TodayCard from "../TodayCard";

const day = (i, o) => ({ in: i ? { at: "2026-12-24T01:56:00Z", status: i } : null, out: o ? { at: "2026-12-24T11:04:00Z", status: o } : null });
const show = async (d) => {
	api.myCheckInToday.mockResolvedValue(d);
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<TodayCard />
		</QueryClientProvider>,
	);
	await screen.findByText("Today");
};
const words = () => document.body.textContent;
beforeEach(() => {
	for (const f of [...Object.values(api), ...Object.values(toast)]) f.mockReset();
	scanner.read = null;
	late.myLateness.mockReset().mockResolvedValue(null);
});
afterEach(() => {
	expect(words()).not.toMatch(/wi-?fi|location/i); // staff are never told what is checked
	cleanup();
});

describe("Today card", () => {
	it.each([
		[day(), "Not checked in", "Check in"],
		[day("ok"), "In since 08:56", "Check out"],
		[day("ok", "ok"), "08:56–18:04", null],
		[day("waiting"), "Asked to check in at 08:56", null],
		[day("ok", "waiting"), "Asked to check out at 18:04", null],
	])("shows %o", async (d, text, button) => {
		await show(d);
		expect(await screen.findByText(text)).toBeTruthy();
		expect(screen.queryAllByRole("button").map((b) => b.textContent)).toEqual(button ? [button] : []);
		if (text.startsWith("Asked")) expect(screen.getByText("Waiting for an admin")).toBeTruthy();
	});

	it("opens the camera, then checks in with the code", async () => {
		await show(day());
		api.staffCheckIn.mockResolvedValueOnce("scan");
		fireEvent.click(await screen.findByRole("button", { name: "Check in" }));
		expect(await screen.findByText("Scan the shop QR")).toBeTruthy();
		await screen.findByText("camera");
		api.myCheckInToday.mockResolvedValue(day("ok"));
		api.staffCheckIn.mockResolvedValueOnce("done");
		scanner.read("the-code");
		await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Checked in at 08:56"));
		expect(api.staffCheckIn).toHaveBeenLastCalledWith({ kind: "in", code: "the-code" });
		expect(await screen.findByText("In since 08:56")).toBeTruthy();
	});

	it("keeps the camera open for another QR", async () => {
		await show(day("ok"));
		api.staffCheckIn.mockResolvedValueOnce("scan").mockResolvedValueOnce("wrong_code");
		fireEvent.click(await screen.findByRole("button", { name: "Check out" }));
		await screen.findByText("camera");
		scanner.read("a-menu");
		expect(await screen.findByText("That’s not the shop’s QR.")).toBeTruthy();
		expect(screen.getByText("camera")).toBeTruthy();
	});

	it("only says to contact an admin when refused, with no camera", async () => {
		await show(day());
		api.staffCheckIn.mockResolvedValueOnce("ask");
		api.myCheckInToday.mockResolvedValue(day("waiting"));
		fireEvent.click(await screen.findByRole("button", { name: "Check in" }));
		expect(await screen.findByText("Contact an admin")).toBeTruthy();
		expect(screen.getByText("We couldn’t check you in. An admin can approve it.")).toBeTruthy();
		expect(screen.queryByText("camera")).toBeNull();
		expect(await screen.findByText("Asked to check in at 08:56")).toBeTruthy();
	});

	it("a dropped connection closes the camera and leaves the button ready", async () => {
		await show(day());
		api.staffCheckIn.mockResolvedValueOnce("scan").mockRejectedValueOnce(new Error("Network problem, try again"));
		fireEvent.click(await screen.findByRole("button", { name: "Check in" }));
		await screen.findByText("camera");
		scanner.read("the-code");
		await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Network problem, try again"));
		await waitFor(() => expect(screen.queryByText("camera")).toBeNull());
		expect(screen.getByRole("button", { name: "Check in", hidden: true }).disabled).toBe(false);
	});

	const lateness = (over) => ({ small: 0, long: 0, owes: 0, late_today: 0, extra_today: 0, auto: null, duties: [], warnings: [], ...over });
	it("says how late they were, and the extra time", async () => {
		late.myLateness.mockResolvedValue(lateness({ late_today: 52 }));
		await show(day("ok"));
		expect(await screen.findByText("52 min late")).toBeTruthy();
		cleanup();
		late.myLateness.mockResolvedValue(lateness({ extra_today: 40 }));
		await show(day("ok", "ok"));
		expect(await screen.findByText("40 min extra")).toBeTruthy();
	});

	it.each([
		[52, 12, "Checked out. 40 min paid off, 12 min to go."],
		[40, 0, "Checked out. 40 min paid off."],
		[0, 0, "Checked out at 18:04"],
	])("owing %i, then %i: %s", async (before, after, text) => {
		late.myLateness.mockResolvedValue(lateness({ owes: before }));
		await show(day("ok"));
		const button = await screen.findByRole("button", { name: "Check out" });
		await waitFor(() => expect(late.myLateness).toHaveBeenCalled());
		late.myLateness.mockResolvedValue(lateness({ owes: after, extra_today: 40 }));
		api.staffCheckIn.mockResolvedValueOnce("done");
		api.myCheckInToday.mockResolvedValue(day("ok", "ok"));
		fireEvent.click(button);
		await waitFor(() => expect(toast.success).toHaveBeenCalledWith(text));
	});

	it("checks out even when lateness can't load", async () => {
		late.myLateness.mockRejectedValue(new Error("x"));
		await show(day("ok"));
		api.staffCheckIn.mockResolvedValueOnce("done");
		api.myCheckInToday.mockResolvedValue(day("ok", "ok"));
		fireEvent.click(await screen.findByRole("button", { name: "Check out" }));
		await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Checked out at 18:04"));
	});

	it("offers a retry when today can't load", async () => {
		api.myCheckInToday.mockRejectedValue(new Error("x"));
		await show(undefined).catch(() => {});
		api.myCheckInToday.mockRejectedValue(new Error("x"));
		expect(await screen.findByText("Couldn’t load today")).toBeTruthy();
	});
});
