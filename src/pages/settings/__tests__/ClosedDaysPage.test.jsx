// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { h, write } = vi.hoisted(() => {
	const h = {};
	return { h, write: (name) => () => ({ isPending: false, mutate: (v, o) => { h[name](v); o.onSuccess(); } }) };
});
vi.mock("../../../queries/settings", () => ({
	useClosedDays: () => ({ data: [{ id: "s", from_day: "2027-01-13", to_day: "2027-01-14", why: "Trip" }] }),
	useStaffAccess: () => ({ data: { openingDays: [1, 2, 3, 4, 5, 6] } }),
	useAddClosedDays: write("add"),
	useRemoveClosedDays: write("remove"),
}));
vi.mock("../../../queries/pillow", () => ({ usePillow: () => ({ data: { enabled: false, hours: null } }), useSavePillow: write("pillow") }));
vi.mock("../../../queries/buying", () => ({ useBuyVendors: () => ({ data: [{ id: "m", name: "Makro", days: [3, 6], days_before: 1 }] }) }));
vi.mock("../../../utils/askFirst", () => ({ askFirst: (q) => h.sure(q) }));
vi.mock("../../../components/shell/useShellHeader", () => ({ useShellHeader: () => {} }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));
import ClosedDaysPage from "../ClosedDaysPage";

const button = (name) => screen.getByRole("button", { name });
const tap = (name) => fireEvent.click(button(name));
beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T12:00:00+07:00") });
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} });
	Object.assign(h, { add: vi.fn(), remove: vi.fn(), pillow: vi.fn(), sure: vi.fn(async () => true) });
	render(<ClosedDaysPage />);
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

it("closes one day, with what it does shown first", () => {
	expect(button("Sun 3 Jan").disabled).toBe(true);
	expect(button("Wed 13 Jan, closed").disabled).toBe(true);
	tap("Fri 1 Jan");
	expect(screen.getByText(/order of Sat 2 Jan: counted that morning/)).toBeTruthy();
	fireEvent.change(screen.getByLabelText("Reason"), { target: { value: " New Year " } });
	tap("Close the shop");
	expect(h.add).toHaveBeenCalledWith({ from_day: "2027-01-01", to_day: "2027-01-01", why: "New Year" });
	expect(screen.queryByText("Close the shop")).toBeNull();
});
it("a second tap closes until then, but not over days closed already", () => {
	tap("Fri 8 Jan");
	tap("Mon 11 Jan");
	expect(screen.getByText("4 days")).toBeTruthy();
	tap("Cancel");
	tap("Fri 8 Jan");
	tap("Sat 16 Jan");
	tap("Close the shop");
	expect(h.add).toHaveBeenCalledWith({ from_day: "2027-01-08", to_day: "2027-01-12", why: "" });
});
it("opens again only after asking", async () => {
	tap(/Trip/);
	h.sure.mockResolvedValueOnce(false);
	tap("Open the shop on these days");
	await waitFor(() => expect(h.sure).toHaveBeenCalledTimes(1));
	expect(h.remove).not.toHaveBeenCalled();
	tap("Open the shop on these days");
	await waitFor(() => expect(h.remove).toHaveBeenCalledWith("s"));
});
it("saves Pillow's words and keeps the rest of his settings", () => {
	expect(button("Save message").disabled).toBe(true);
	fireEvent.change(screen.getByLabelText("What Pillow says"), { target: { value: "ပိတ်ပါတယ်" } });
	tap("Save message");
	expect(h.pillow).toHaveBeenCalledWith({ enabled: false, hours: null, closed_text: "ပိတ်ပါတယ်" });
});
