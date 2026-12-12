// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";

vi.mock("../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));
const t = (hhmm) => `2026-12-12T${hhmm}:00+07:00`;
const refill = vi.fn();
const update = vi.fn();
vi.mock("../../queries/cash", () => ({
	useCashDay: () => ({
		isPending: false,
		data: {
			records: [
				{ id: "o", kind: "opening", change_bag: 2200, income: 0, created_at: t("09:20"), created_by_name: "Ko Thu" },
				{ id: "c1", kind: "close", change_bag: 2100, income: 4000, created_at: t("18:02"), created_by_name: "Ko Thu" },
			],
			orders: [{ id: "a", order_number: "ORD-1", payment_method: "cash", payment_status: "paid", total_amount: 3930, paid_at: t("10:00") }],
			expenses: [],
			changes: [{ id: "x", from_method: "cash", to_method: "qr", changed_by_name: "Ma Thida", created_at: t("11:00"), order: { order_number: "ORD-7", total_amount: 120 } }],
		},
	}),
	useAddRefill: () => ({ mutate: (v, o) => { refill(v); o?.onSuccess?.(); }, isPending: false }),
	useUpdateCashRecord: () => ({ mutate: (v, o) => { update(v); o?.onSuccess?.(); }, isPending: false }),
}));

import Cash from "../Cash";

afterEach(cleanup);

describe("Cash page", () => {
	it("shows each session's expected, counted and variance, and the evening as not counted", () => {
		render(<Cash />);
		const morning = screen.getByRole("region", { name: "Morning" });
		expect(within(morning).getByText("฿6,130")).toBeTruthy(); // expected: 2,200 + 3,930
		expect(within(morning).getByText("฿6,100")).toBeTruthy(); // counted: 4,000 + 2,100
		expect(within(morning).getByText("-฿30")).toBeTruthy();
		expect(within(screen.getByRole("region", { name: "Evening" })).getByText("Not counted yet")).toBeTruthy();
	});

	it("lists cash/QR switches", () => {
		render(<Cash />);
		expect(screen.getByText(/ORD-7/)).toBeTruthy();
		expect(screen.getByText(/Cash → QR · Ma Thida/)).toBeTruthy();
	});

	it("records a change-bag refill", () => {
		render(<Cash />);
		fireEvent.click(screen.getByRole("button", { name: "Refill change bag" }));
		fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "500" } });
		fireEvent.click(screen.getByRole("button", { name: "Save refill" }));
		expect(refill).toHaveBeenCalledWith("500");
	});

	it("saves a note and the admin's own count on a close", () => {
		render(<Cash />);
		const morning = screen.getByRole("region", { name: "Morning" });
		fireEvent.click(within(morning).getByRole("button", { name: "Add a note" }));
		fireEvent.change(screen.getByLabelText("Your count of the rolled income"), { target: { value: "3970" } });
		fireEvent.change(screen.getByLabelText("Note"), { target: { value: "gave ฿30 extra change" } });
		fireEvent.click(screen.getByRole("button", { name: "Save note" }));
		expect(update).toHaveBeenCalledWith({ id: "c1", note: "gave ฿30 extra change", recount: "3970" });
	});
});
