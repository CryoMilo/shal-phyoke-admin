// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

const add = vi.fn().mockResolvedValue(null);
const update = vi.fn().mockResolvedValue(null);
const remove = vi.fn().mockResolvedValue(null);
vi.mock("../../../queries/expenses", () => ({
	useAddExpense: () => ({ mutateAsync: add }),
	useUpdateExpense: () => ({ mutateAsync: update }),
	useDeleteExpense: () => ({ mutateAsync: remove }),
	useExpenseSuggestions: () => ({
		data: [
			{ name: "Ice", uses: 9, last_amount: "60.00", hidden: false },
			{ name: "Secret", uses: 5, last_amount: "1", hidden: true },
		],
	}),
}));
vi.mock("../../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "w", DESKTOP: "d" }));
import ExpenseSheet from "../ExpenseSheet";

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const row = { id: "e1", date: "2026-12-11", description: "Gas", amount: "320.00", paid_by: "bank", notes: "tank", recorded_by_name: "Ma Ei" };

describe("ExpenseSheet", () => {
	it("new: Coins is always the first suggestion and is paid from the drawer", async () => {
		render(<ExpenseSheet open="new" isAdmin={false} onClose={vi.fn()} />);
		const chips = screen.getByRole("group", { name: "Past expenses" }).querySelectorAll("button");
		expect(chips[0].textContent).toBe("Coins");
		fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "200" } });
		fireEvent.click(chips[0]);
		fireEvent.click(screen.getByRole("button", { name: /Save|Add/ }));
		await waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ description: "Coins", amount: "200", paid_by: "cash_drawer" })));
	});

	it("new: a past expense fills the name and its last amount; hidden ones are left out", async () => {
		const onClose = vi.fn();
		render(<ExpenseSheet open="new" isAdmin={false} onClose={onClose} />);
		expect(screen.queryByRole("button", { name: /Secret/ })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Ice/ }));
		expect(screen.queryByLabelText("Date")).toBeNull(); // staff never pick the day
		fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(add.mock.calls[0][0]).toMatchObject({ description: "Ice", amount: "60", paid_by: "cash_drawer" });
	});

	it("a row opens read-only; Edit turns it into the form, and a staff save keeps the row's day", async () => {
		render(<ExpenseSheet open={row} isAdmin={false} onClose={vi.fn()} />);
		expect(screen.getByText("Admin transfer")).toBeTruthy();
		expect(screen.getByText("Ma Ei")).toBeTruthy();
		expect(screen.queryByText("2026-12-11")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Edit" }));
		fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
		await waitFor(() => expect(update).toHaveBeenCalled());
		expect(update.mock.calls[0][0]).toEqual({
			id: "e1",
			expense: { date: undefined, description: "Gas", amount: "320", paid_by: "admin_transfer", notes: "tank" },
		});
	});

	it("admins see the date, and Delete asks first", async () => {
		render(<ExpenseSheet open={row} isAdmin onClose={vi.fn()} />);
		expect(screen.getByText("2026-12-11")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Edit" }));
		expect(screen.getByRole("button", { name: "Date: Fri 11 Dec 2026" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Delete expense" }));
		expect(remove).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));
		await waitFor(() => expect(remove).toHaveBeenCalledWith("e1"));
	});
});
