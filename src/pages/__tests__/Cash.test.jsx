// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll, afterAll } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children, to, ...p }) => <a href={to} {...p}>{children}</a> }));
const t = (hhmm) => `2026-12-12T${hhmm}:00+07:00`;
const update = vi.fn();
const reprint = vi.fn();
vi.mock("../../queries/cash", () => ({
	useCashRange: () => ({
		isPending: false,
		data: {
			records: [
				{ id: "o", day: "2026-12-12", kind: "opening", change_bag: 2200, income: 0, created_at: t("09:20"), created_by_name: "Ko Thu" },
				{ id: "c1", day: "2026-12-12", kind: "close", change_bag: 2100, income: 4000, created_at: t("18:02"), created_by_name: "Ko Thu" },
				{ id: "r", day: "2026-12-12", kind: "refill", amount: 500, created_at: t("12:00"), created_by_name: "Damian" },
				{ id: "o2", day: "2026-12-10", kind: "opening", change_bag: 2200, income: 0, created_at: "2026-12-10T09:00:00+07:00" },
				{ id: "c2", day: "2026-12-10", kind: "close", change_bag: 2200, income: 0, created_at: "2026-12-10T18:00:00+07:00" },
				{ id: "c3", day: "2026-12-10", kind: "close", change_bag: 2200, income: 0, created_at: "2026-12-10T21:30:00+07:00" },
			],
			orders: [{ id: "a", order_number: "ORD-1", payment_method: "cash", payment_status: "paid", total_amount: 3430, paid_at: t("10:00") }],
			expenses: [],
			changes: [{ id: "x", from_method: "cash", to_method: "qr", changed_by_name: "Ma Thida", created_at: t("11:00"), order: { order_number: "ORD-7", total_amount: 120 } }],
		},
	}),
	useUpdateCashRecord: () => ({ mutate: (v, o) => { update(v); o?.onSuccess?.(); }, isPending: false }),
	useReprintCashSlip: () => ({ mutate: reprint, isPending: false }),
	useCashSettings: () => ({ data: { bagAmount: 2200, coinMargin: 100, smallNotesLevel: 1000 } }),
	useSaveCashSettings: () => ({ mutate: vi.fn(), isPending: false }),
	useRecordBagCheck: () => ({ mutate: vi.fn(), isPending: false }),
	useFixCashCount: () => ({ mutate: vi.fn(), isPending: false }),
}));

import Cash from "../Cash";

beforeAll(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date("2026-12-12T20:00:00+07:00"));
});
afterAll(() => vi.useRealTimers());
afterEach(cleanup);

describe("Cash page", () => {
	it("gives each session one answer: the morning is ฿30 short, the evening not counted", () => {
		render(<Cash />);
		expect(screen.getByRole("button", { name: "Morning: ฿30 short" })).toBeTruthy(); // 2,200 + 500 + 3,430 = 6,130 vs 6,100
		expect(screen.getByText("Counted ฿6,100 · should be ฿6,130")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Evening: Not counted yet" })).toBeTruthy();
	});

	it("shows the week at a glance", () => {
		render(<Cash />);
		expect(screen.getByRole("button", { name: "Thu 10 Dec, balanced" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Sat 12 Dec, short" }).getAttribute("aria-pressed")).toBe("true");
		expect(screen.getByRole("button", { name: /Sun 13 Dec/ }).disabled).toBe(true);
	});

	it("lists refills and cash/QR switches in one timeline", () => {
		render(<Cash />);
		expect(screen.getByText("Refill +฿500")).toBeTruthy();
		expect(screen.getByText("Cash → QR · ORD-7")).toBeTruthy();
	});

	it("has no Refill button: the bag's total is fixed now", () => {
		render(<Cash />);
		expect(screen.queryByRole("button", { name: "Refill" })).toBeNull();
	});

	it("opens a session's sums and saves the admin's note and count", () => {
		render(<Cash />);
		fireEvent.click(screen.getByRole("button", { name: "Morning: ฿30 short" }));
		expect(screen.getByText("+ Cash sales (1)")).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Your count of the bag"), { target: { value: "3970" } });
		fireEvent.change(screen.getByLabelText("Note"), { target: { value: "gave ฿30 extra change" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(update).toHaveBeenCalledWith({ id: "c1", note: "gave ฿30 extra change", recount: "3970" });
	});

	it("prints a close's cash slip again", () => {
		render(<Cash />);
		fireEvent.click(screen.getByRole("button", { name: "Morning: ฿30 short" }));
		fireEvent.click(screen.getByRole("button", { name: "Print slip again" }));
		expect(reprint).toHaveBeenCalledWith("c1");
	});
});
