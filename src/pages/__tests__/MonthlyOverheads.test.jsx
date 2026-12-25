// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll, afterAll } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";

vi.mock("../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));
vi.mock("../../components/shell/TopBarAction", () => ({ TopBarAction: ({ children }) => children }));
const add = vi.fn();
const addLine = vi.fn();
const paid = vi.fn();
const L = (id, sector, name, estimate, position) => ({ id, month: "2026-12-01", sector, name, estimate, position });
vi.mock("../../queries/overheads", () => ({
	useOverheadMonth: () => ({
		data: {
			lines: [L("m", "groceries", "Makro", 110000, 1), L("e", "groceries", "Emergency", 5000, 5), L("el", "bills", "Electricity", 8000, 2)],
			records: [
				{ id: "r1", line_id: "m", amount: 92000, paid_date: "2026-12-11", created_by_name: "Damian" },
				{ id: "r2", line_id: "e", amount: 6200, paid_date: "2026-12-10" },
				{ id: "r3", line_id: "el", amount: 9200, paid_date: null, due_date: "2026-12-20", note: "November bill" },
			],
			staff: [{ id: "s1", name: "Ko Thu", is_active: true, salary: 15000 }],
			payslips: [],
		},
	}),
	useAddRecord: () => ({ mutate: (v, o) => { add(v); o?.onSuccess?.(); }, isPending: false }),
	useAddLine: () => ({ mutate: (v, o) => { addLine(v); o?.onSuccess?.(); }, isPending: false }),
	useUpdateRecord: () => ({ mutate: vi.fn(), isPending: false }),
	useMarkPaid: () => ({ mutate: (v, o) => { paid(v); o?.onSuccess?.(); }, isPending: false }),
	useDeleteRecord: () => ({ mutate: vi.fn(), isPending: false }),
	useSetEstimate: () => ({ mutate: vi.fn(), isPending: false }),
}));

import MonthlyOverheads from "../MonthlyOverheads";

beforeAll(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date("2026-12-13T12:00:00+07:00"));
});
afterAll(() => vi.useRealTimers());
afterEach(cleanup);

describe("Monthly overheads", () => {
	it("counts the higher of estimate and paid, and flags the unpaid bill", () => {
		render(<MonthlyOverheads />);
		// 110,000 + 6,200 (over) + 8,000 + salaries 15,000
		expect(screen.getByText("฿139,200")).toBeTruthy();
		expect(screen.getByText(/1 unpaid · Electricity ฿9,200 due Sun 20 Dec/)).toBeTruthy();
		expect(within(screen.getByRole("button", { name: /^Emergency/ })).getByText("over")).toBeTruthy();
	});

	it("adds a paid grocery record and warns when it goes over", () => {
		render(<MonthlyOverheads />);
		fireEvent.click(screen.getAllByRole("button", { name: /Add record/ })[0]);
		fireEvent.click(screen.getByRole("radio", { name: /Makro/ }));
		fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "22500" } });
		expect(screen.getByText(/฿4,500 over the Makro estimate/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Save record" }));
		expect(add).toHaveBeenCalledWith(expect.objectContaining({ lineId: "m", amount: "22500", paidDate: "2026-12-13", dueDate: null }));
	});

	it("opens a line and marks its bill paid", () => {
		render(<MonthlyOverheads />);
		fireEvent.click(screen.getByRole("button", { name: /^Electricity/ }));
		expect(screen.getByText(/Counts ฿8,000 until the bill is paid, then ฿9,200/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Mark paid" }));
		expect(paid).toHaveBeenCalledWith({ id: "r3", paidDate: "2026-12-13" });
	});

	it("shows records on their days in the calendar", () => {
		render(<MonthlyOverheads />);
		fireEvent.click(screen.getByRole("radio", { name: "Calendar" }));
		fireEvent.click(screen.getByRole("button", { name: "Sun 20 Dec, 1 records" }));
		expect(screen.getAllByText(/Electricity/).length).toBeGreaterThan(0);
	});

	it("adds a category at the end of its sector, and refuses a name already there", () => {
		render(<MonthlyOverheads />);
		const bills = within(screen.getByRole("region", { name: "Bills" }));
		fireEvent.click(bills.getByRole("button", { name: "Add category to Bills" }));
		expect(screen.getByRole("button", { name: "Save category" }).disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: " electricity " } });
		expect(screen.getByText("Electricity is already in Bills")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Save category" }).disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Phone " } });
		fireEvent.change(screen.getByLabelText("Estimate"), { target: { value: "600" } });
		fireEvent.click(screen.getByRole("button", { name: "Save category" }));
		expect(addLine).toHaveBeenCalledWith({ month: "2026-12-01", sector: "bills", name: "Phone", estimate: "600", position: 3 });
		expect(screen.queryByRole("button", { name: "Save category" })).toBeNull();
	});
});
