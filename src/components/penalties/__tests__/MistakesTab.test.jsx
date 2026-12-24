// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const q = vi.hoisted(() => ({ months: [], list: {}, save: vi.fn(() => Promise.resolve()), remove: vi.fn(() => Promise.resolve()) }));
vi.mock("../../../queries/penalties", () => ({
	useMistakes: (m) => (q.months.push(m), q.list),
	useSaveMistake: () => ({ mutateAsync: q.save, isPending: false }),
	useDeleteMistake: () => ({ mutateAsync: q.remove, isPending: false }),
}));
vi.mock("../../../queries/employees", () => ({
	useEmployees: () => ({
		data: [
			{ id: "a", name: "Aung Ko", is_active: true, salary: 15000 },
			{ id: "s", name: "Su Su", is_active: true, salary: 12000 },
			{ id: "e", name: "Ei Phyu", is_active: true, salary: 9000 },
			{ id: "x", name: "Left", is_active: false, salary: 9000 },
		],
	}),
	usePhotoUrls: () => ({}),
}));
vi.mock("../../../queries/settings", () => ({ useStaffAccess: () => ({ data: { openingDays: [1, 2, 3, 4, 5, 6] } }) }));
import MistakesTab from "../MistakesTab";
import { shiftMonth, thisMonth } from "../../employees/employeeLogic";

const month = thisMonth();
const shares = [["a", 208], ["s", 167], ["e", 125]].map(([employee_id, amount]) => ({ employee_id, amount, pay_month: `${month}-01` }));
beforeEach(() => {
	q.months = [];
	q.list = {
		data: [
			{ id: "1", what: "Wrong order sent", amount: 500, happened_on: `${month}-01`, order_ref: "1042", locked: false, shares },
			{ id: "2", what: "Broken lid", amount: 350, happened_on: `${month}-01`, order_ref: null, locked: true, shares: [{ employee_id: "x", amount: 350, pay_month: `${month}-01` }] },
		],
		refetch: () => {},
	};
});
afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});
const tick = (name) => fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(name) }));

describe("Employees › Mistakes", () => {
	it("lists the month and steps through months, never past this one", () => {
		render(<MistakesTab />);
		expect(screen.getByText("2 mistakes · ฿850")).toBeTruthy();
		expect(screen.getByText(/· 3 people$/)).toBeTruthy();
		expect(screen.getByText(/· Left$/)).toBeTruthy();
		expect(screen.getByRole("button", { name: "Next month" }).disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
		expect(q.months.at(-1)).toBe(shiftMonth(month, -1));
	});
	it("splits by salary as people are ticked, then saves", async () => {
		render(<MistakesTab />);
		fireEvent.click(screen.getByRole("button", { name: "Add" }));
		const form = within(await screen.findByRole("dialog"));
		expect(form.queryByText("Left")).toBeNull();
		fireEvent.click(form.getByRole("button", { name: "Save" }));
		expect(await form.findByText("Say what happened")).toBeTruthy();
		fireEvent.change(form.getByLabelText("What happened"), { target: { value: "Wrong order sent" } });
		fireEvent.change(form.getByLabelText("Amount"), { target: { value: "500" } });
		fireEvent.change(form.getByLabelText("Order, optional"), { target: { value: "#1042" } });
		fireEvent.click(form.getByRole("button", { name: "Save" }));
		expect(await form.findByText("Choose who is responsible")).toBeTruthy();
		tick("Aung Ko");
		tick("Su Su");
		tick("Ei Phyu");
		for (const share of ["฿208", "฿167", "฿125"]) expect(form.getByText(share)).toBeTruthy();
		expect(form.getByText("3 people")).toBeTruthy();
		fireEvent.click(form.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(q.save).toHaveBeenCalledWith(expect.objectContaining({ id: null, what: "Wrong order sent", amount: 500, order: "1042", people: ["a", "s", "e"] })));
	});
	it("points out a share over 10% of someone's month", async () => {
		render(<MistakesTab />);
		fireEvent.click(screen.getByRole("button", { name: "Add" }));
		await screen.findByRole("dialog");
		fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "901" } });
		tick("Ei Phyu");
		expect(screen.getByText("Over 10% of the month’s pay for Ei Phyu.")).toBeTruthy();
	});
	it("shows who pays what, edits, and asks before deleting", async () => {
		render(<MistakesTab />);
		fireEvent.click(screen.getByRole("button", { name: /Wrong order sent/ }));
		expect(await screen.findByText("#1042")).toBeTruthy();
		expect(screen.getAllByText(/payslip$/)).toHaveLength(3);
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));
		expect(q.remove).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
		await waitFor(() => expect(q.remove).toHaveBeenCalledWith("1"));
		fireEvent.click(await screen.findByRole("button", { name: /Wrong order sent/, hidden: true }));
		fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
		expect((await screen.findByLabelText("Amount")).value).toBe("500");
	});
	it("can't change one that is already paid", async () => {
		render(<MistakesTab />);
		fireEvent.click(screen.getByRole("button", { name: /Broken lid/ }));
		expect(await screen.findByText("Part of this is already paid, so it can’t be changed.")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
	});
});
