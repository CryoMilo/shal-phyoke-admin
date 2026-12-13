// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

let step;
let fail = null;
let today = [];
const record = vi.fn();
const undo = vi.fn();
vi.mock("../../queries/cash", () => ({
	useCashNextStep: () => ({ data: step }),
	useRecordCashCount: () => ({
		mutate: (v, o) => {
			record(v);
			if (fail) o?.onError?.(new Error(fail));
			else o?.onSuccess?.();
		},
		isPending: false,
	}),
	useTodaysCounts: () => ({ data: today }),
	useUndoCashCount: () => ({ mutate: (v, o) => { undo(v); o?.onSuccess?.(); }, isPending: false }),
}));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ profile: { full_name: "Su Su" } }) }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children, to, ...p }) => <a href={to} {...p}>{children}</a> }));
const toastError = vi.fn();
vi.mock("../../utils/toastUtils", () => ({ showToast: { error: (m) => toastError(m), success: vi.fn() } }));

import CountCash from "../CountCash";

afterEach(cleanup);
beforeEach(() => {
	record.mockClear();
	undo.mockClear();
	today = [];
	toastError.mockClear();
	fail = null;
});
const add = (note, times = 1) => {
	for (let i = 0; i < times; i++) fireEvent.click(screen.getByRole("button", { name: `Add one ${note}` }));
};
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));

describe("Count cash", () => {
	it("the opening counts the change bag only", () => {
		step = { next: "opening", closes: 0 };
		render(<CountCash />);
		expect(screen.getByText("Opening count")).toBeTruthy();
		expect(screen.queryByRole("tab", { name: /Drawer/ })).toBeNull();
		add(100, 22);
		click("Save count");
		expect(record).toHaveBeenCalledWith({ kind: "opening", drawerNotes: null, bagNotes: { 1000: 0, 500: 0, 100: 22, 50: 0, 20: 0 } });
	});

	it("the evening close counts the drawer, then the bag, and shows only the staff's own totals", () => {
		step = { next: "close", closes: 1 };
		render(<CountCash />);
		expect(screen.getByText("Close the evening")).toBeTruthy();
		add(1000, 3);
		expect(screen.getByText("Drawer counted")).toBeTruthy();
		click("Next: change bag");
		add(100, 22);
		click("Save count");
		expect(record).toHaveBeenCalledWith(expect.objectContaining({ kind: "close", drawerNotes: expect.objectContaining({ 1000: 3 }) }));
		expect(screen.getByText("Evening count saved")).toBeTruthy();
		expect(screen.getByText("The slip is printing. Roll the drawer money with it.")).toBeTruthy();
		expect(screen.getByText("฿3,000")).toBeTruthy();
		expect(screen.getByText("฿2,200")).toBeTruthy();
		expect(screen.getByText("Su Su")).toBeTruthy();
		expect(screen.getByText("Back to orders")).toBeTruthy();
		expect(screen.queryByText(/expected|short|over|should/i)).toBeNull();
	});

	it("saves a count of ฿0", () => {
		step = { next: "close", closes: 0 };
		render(<CountCash />);
		click("Next: change bag");
		click("Save count");
		expect(record).toHaveBeenCalledWith(expect.objectContaining({ kind: "close" }));
	});

	it("the morning close is titled for the morning", () => {
		step = { next: "close", closes: 0 };
		render(<CountCash />);
		expect(screen.getByText("Close the morning")).toBeTruthy();
	});

	it("says so when both sessions are counted", () => {
		step = { next: "done", closes: 2 };
		render(<CountCash />);
		expect(screen.getByText("Both sessions are counted today.")).toBeTruthy();
	});

	it("keeps the counts when saving fails", () => {
		step = { next: "opening", closes: 0 };
		fail = "this close is already saved";
		render(<CountCash />);
		add(100, 2);
		click("Save count");
		expect(toastError).toHaveBeenCalledWith("this close is already saved");
		expect(screen.getAllByText("฿200").length).toBeGreaterThan(0);
	});

	describe("today's counts", () => {
		const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
		const counts = (closeAgo) => [
			{ id: "c", kind: "close", income: 3000, change_bag: 2200, drawer_notes: { 1000: 3 }, bag_notes: { 100: 22 }, created_at: ago(closeAgo), created_by_name: "Su Su", can_undo: closeAgo < 20 },
			{ id: "o", kind: "opening", income: 0, change_bag: 2200, bag_notes: { 100: 22 }, created_at: ago(500), created_by_name: "Ko Thu", can_undo: false },
		];

		it("lists them, with only their counted totals", () => {
			step = { next: "close", closes: 1 };
			today = counts(1);
			render(<CountCash />);
			const list = screen.getByRole("region", { name: "Today's counts" });
			expect(list.textContent).toContain("Morning close");
			expect(list.textContent).toContain("Opening");
			expect(list.textContent).toContain("฿3,000");
			expect(list.textContent).not.toMatch(/should|short|over/i);
		});

		it("undoes the latest count after asking, then counts it again with its notes", () => {
			step = { next: "close", closes: 1 };
			today = counts(1);
			render(<CountCash />);
			expect(screen.getByText("You can undo for 19 more minutes")).toBeTruthy();
			click("Undo");
			click("Undo and count again");
			expect(undo).toHaveBeenCalledWith("c");
			expect(screen.getByRole("tab", { name: /Drawer/, hidden: true }).textContent).toContain("฿3,000"); // the closing sheet still hides the page from the tree
		});

		it("has no undo after 20 minutes", () => {
			step = { next: "close", closes: 1 };
			today = counts(25);
			render(<CountCash />);
			expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
			expect(screen.getByText("Counted wrong earlier? Ask an admin to fix it.")).toBeTruthy();
		});
	});
});
