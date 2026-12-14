// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll, afterAll } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";

vi.mock("../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children, to, ...p }) => <a href={to} {...p}>{children}</a> }));
const t = (hhmm) => `2026-12-19T${hhmm}:00+07:00`;
const bag = { 500: 2, 100: 8, 50: 6, 20: 5 };
const saveSettings = vi.fn();
const bagCheck = vi.fn();
const fix = vi.fn();
vi.mock("../../queries/cash", () => ({
	useCashRange: () => ({
		isPending: false,
		data: {
			records: [
				{ id: "o", day: "2026-12-19", kind: "opening", change_bag: 2200, income: 0, bag_target: 2200, bag_notes: bag, created_at: t("09:20"), created_by_name: "Su Su" },
				{ id: "c1", day: "2026-12-19", kind: "close", change_bag: 2200, income: 3090, first_income: 3190, first_change_bag: 2200, fixed_by_name: "Damian", fixed_at: t("22:10"), bag_target: 2200, bag_notes: bag, drawer_notes: { 1000: 2, 500: 1, 100: 3, 50: 5, 20: 2 }, created_at: t("18:02"), created_by_name: "Su Su" },
				{ id: "c2", day: "2026-12-19", kind: "close", change_bag: 1900, income: 2640, bag_target: 2200, bag_notes: { 1000: 1, 500: 1, 100: 3, 50: 2 }, drawer_notes: { 1000: 2, 500: 1, 100: 1, 20: 2 }, created_at: t("21:35"), created_by_name: "Ko Thu" },
			],
			orders: [
				{ id: "a", order_number: "ORD-1", payment_method: "cash", payment_status: "paid", total_amount: 3090, paid_at: t("10:00") },
				{ id: "b", order_number: "ORD-2", payment_method: "cash", payment_status: "paid", total_amount: 2820, paid_at: t("19:00") },
				{ id: "r", order_number: "ORD-14", payment_method: "cash", payment_status: "refunded", total_amount: 180, paid_at: t("19:10"), closed_at: t("19:20"), cancel_reason: "Customer left before food came" },
			],
			expenses: [{ id: "e", date: "2026-12-19", description: "Coins", amount: 200, paid_by: "cash_drawer", created_at: t("19:30"), recorded_by_name: "Ko Thu" }],
			changes: [],
			undos: [{ id: "u", day: "2026-12-19", kind: "close", record: { income: 3200, change_bag: 2200, created_at: t("21:20"), created_by_name: "Ko Thu" }, undone_by_name: "Ko Thu", undone_at: t("21:30") }],
		},
	}),
	useUpdateCashRecord: () => ({ mutate: vi.fn(), isPending: false }),
	useReprintCashSlip: () => ({ mutate: vi.fn(), isPending: false }),
	useCashSettings: () => ({ data: { bagAmount: 2200, coinMargin: 100, smallNotesLevel: 1000 } }),
	useSaveCashSettings: () => ({ mutate: (v, o) => { saveSettings(v); o?.onSuccess?.(); }, isPending: false }),
	useRecordBagCheck: () => ({ mutate: (v, o) => { bagCheck(v); o?.onSuccess?.(); }, isPending: false }),
	useFixCashCount: () => ({ mutate: (v, o) => { fix(v); o?.onSuccess?.(); }, isPending: false }),
}));

import Cash from "../Cash";

beforeAll(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date("2026-12-19T22:00:00+07:00"));
});
afterAll(() => vi.useRealTimers());
afterEach(cleanup);

describe("Cash page, counted by note", () => {
	it("gives each session a drawer answer and a bag line", () => {
		render(<Cash />);
		const morning = screen.getByRole("button", { name: "Morning: Balanced" });
		expect(within(morning).getByText("Drawer counted ฿3,090 · should be ฿3,090")).toBeTruthy();
		expect(within(morning).getByText("matches")).toBeTruthy();
		const evening = screen.getByRole("button", { name: "Evening: Within coin margin" });
		expect(within(evening).getByText("฿20 over · counted ฿2,640 · should be ฿2,620")).toBeTruthy();
		expect(within(evening).getByText("฿300 short")).toBeTruthy();
	});

	it("shows the bag's latest notes and warns when small notes run low", () => {
		render(<Cash />);
		const card = screen.getByRole("region", { name: "Change bag" });
		expect(within(card).getByText("Last count 21:35")).toBeTruthy();
		expect(within(card).getByLabelText("100 × 3")).toBeTruthy();
		expect(within(card).getByText("Only ฿400 in small notes. Time to change it.")).toBeTruthy();
	});

	it("lists coin buys and refunds with their reasons", () => {
		render(<Cash />);
		expect(screen.getByText("Coins bought −฿200")).toBeTruthy();
		expect(screen.getByText("Still in the shop as coins · Ko Thu")).toBeTruthy();
		expect(screen.getByText("Customer left before food came")).toBeTruthy();
	});

	it("splits a session's sheet into drawer and bag", () => {
		render(<Cash />);
		fireEvent.click(screen.getByRole("button", { name: "Evening: Within coin margin" }));
		expect(screen.getByText("includes Coins bought ฿200")).toBeTruthy();
		expect(screen.getByText("Bag amount")).toBeTruthy();
		expect(screen.queryByLabelText("Your count of the bag")).toBeNull();
	});

	it("counts the bag and lists the staff counts that said it was full", () => {
		render(<Cash />);
		fireEvent.click(screen.getByRole("button", { name: "Count the bag" }));
		for (let i = 0; i < 17; i++) fireEvent.click(screen.getByRole("button", { name: "Add one 100" }));
		fireEvent.click(screen.getByRole("button", { name: "Save bag count" }));
		expect(bagCheck).toHaveBeenCalledWith(expect.objectContaining({ 100: 17 }));
		expect(screen.getByText("฿500 short.")).toBeTruthy();
		expect(screen.getByText("Su Su · opening")).toBeTruthy();
		expect(screen.getByText("Su Su · morning close")).toBeTruthy();
		expect(screen.queryByText("Ko Thu · evening close")).toBeNull();
	});

	it("saves the bag settings", () => {
		render(<Cash />);
		fireEvent.click(screen.getByRole("button", { name: "Bag settings" }));
		fireEvent.change(screen.getByLabelText("Bag amount"), { target: { value: "3000" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(saveSettings).toHaveBeenCalledWith({ bagAmount: "3000", coinMargin: "100", smallNotesLevel: "1000" });
	});

	it("opens Count cash from the top bar", () => {
		render(<Cash />);
		expect(screen.getByRole("link", { name: "Count cash" }).getAttribute("href")).toBe("/count-cash");
	});

	it("says who fixed a count and what staff first counted", () => {
		render(<Cash />);
		fireEvent.click(screen.getByRole("button", { name: "Morning: Balanced" }));
		expect(screen.getByText("Fixed by Damian at 22:10. Su Su counted drawer ฿3,190, bag ฿2,200.")).toBeTruthy();
	});

	it("fixes a close with the staff notes filled in, and prints a new slip", () => {
		render(<Cash />);
		fireEvent.click(screen.getByRole("button", { name: "Evening: Within coin margin" }));
		fireEvent.click(screen.getByRole("button", { name: "Fix count" }));
		fireEvent.click(screen.getByRole("button", { name: "Take one 20 out" }));
		fireEvent.click(screen.getByRole("button", { name: "Save fix" }));
		expect(fix).toHaveBeenCalledWith({
			id: "c2",
			drawerNotes: expect.objectContaining({ 1000: 2, 500: 1, 100: 1, 20: 1 }),
			bagNotes: expect.objectContaining({ 100: 3 }),
			print: true,
		});
	});

	it("fixes the opening's bag from the morning", () => {
		render(<Cash />);
		fireEvent.click(screen.getByRole("button", { name: "Morning: Balanced" }));
		fireEvent.click(screen.getByRole("button", { name: "Fix opening count" }));
		fireEvent.click(screen.getByRole("button", { name: "Save fix" }));
		expect(fix).toHaveBeenCalledWith(expect.objectContaining({ id: "o", drawerNotes: null, print: false }));
	});

	it("lists an undone count with what it said, for admins", () => {
		render(<Cash />);
		expect(screen.getByText("Close count undone")).toBeTruthy();
		expect(screen.getByText("Ko Thu counted drawer ฿3,200, bag ฿2,200 at 21:20 · undone by Ko Thu")).toBeTruthy();
	});
});
