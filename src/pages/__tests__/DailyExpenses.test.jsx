// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { toBangkokDateString } from "../../utils/dateUtils";

const auth = { isAdmin: false };
const between = vi.fn();
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true }));
vi.mock("../../queries/expenses", () => ({ useExpensesBetween: (...a) => between(...a) }));
vi.mock("../../components/expenses/ExpenseSheet", () => ({ default: ({ open }) => (open ? <div>sheet:{open === "new" ? "new" : open.id}</div> : null) }));
vi.mock("../../components/expenses/ExpenseSuggestions", () => ({ default: () => <div>suggestions list</div> }));
import DailyExpenses from "../DailyExpenses";

afterEach(cleanup);
const today = toBangkokDateString();
const rows = [
	{ id: "a", date: today, description: "Ice", amount: "60", paid_by: "cash_drawer", created_at: "2" },
	{ id: "b", date: today, description: "Gas", amount: "300", paid_by: "admin_transfer", created_at: "1" },
];

describe("Daily expenses", () => {
	it("staff: today's total, + Expense and the rows; no range tools or suggestions", () => {
		auth.isAdmin = false;
		between.mockReturnValue({ data: rows, isPending: false });
		render(<DailyExpenses />);
		expect(screen.getAllByText("฿360").length).toBeGreaterThan(0);
		expect(screen.queryByRole("radio", { name: "Week" })).toBeNull();
		expect(screen.queryByRole("radio", { name: "Suggestions" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Ice/ }));
		expect(screen.getByText("sheet:a")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Expense" }));
		expect(screen.getByText("sheet:new")).toBeTruthy();
	});

	it("admin: Calendar switches to the month; Suggestions shows the library", () => {
		auth.isAdmin = true;
		between.mockReturnValue({ data: rows, isPending: false });
		render(<DailyExpenses />);
		fireEvent.click(screen.getByRole("radio", { name: "Calendar" }));
		expect(screen.getByRole("radio", { name: "Month" }).getAttribute("aria-checked")).toBe("true");
		expect(between).toHaveBeenLastCalledWith(`${today.slice(0, 7)}-01`, expect.stringMatching(/-3[01]$|-2[89]$/));
		fireEvent.click(screen.getByRole("radio", { name: "Suggestions" }));
		expect(screen.getByText("suggestions list")).toBeTruthy();
	});
});
