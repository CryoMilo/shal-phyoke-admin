// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));
let step;
const record = vi.fn();
vi.mock("../../../queries/cash", () => ({
	useCashNextStep: () => ({ data: step }),
	useRecordCashCount: () => ({ mutate: (v, o) => { record(v); o?.onSuccess?.(); }, isPending: false }),
}));

import { CashButton } from "../CashCount";

afterEach(cleanup);
beforeEach(() => record.mockClear());

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("Cash count on the POS", () => {
	it("the morning opening asks for the change bag and the income drawer, and shows only Saved", () => {
		step = { next: "opening", closes: 0 };
		render(<CashButton />);
		fireEvent.click(screen.getByRole("button", { name: /Cash count/ }));
		type("Change bag", "2200");
		type("Income drawer", "0");
		fireEvent.click(screen.getByRole("button", { name: "Save count" }));
		expect(record).toHaveBeenCalledWith({ kind: "opening", changeBag: "2200", income: "0" });
		expect(screen.getByText("Saved")).toBeTruthy();
		expect(screen.queryByText(/expected|variance/i)).toBeNull();
	});

	it("a close asks for the rolled income and what's left in the change bag", () => {
		step = { next: "close", closes: 0 };
		render(<CashButton />);
		fireEvent.click(screen.getByRole("button", { name: /Cash count/ }));
		expect(screen.getByText("Close the morning")).toBeTruthy();
		type("Rolled income", "4000");
		type("Change bag left", "2100");
		fireEvent.click(screen.getByRole("button", { name: "Save count" }));
		expect(record).toHaveBeenCalledWith({ kind: "close", changeBag: "2100", income: "4000" });
	});

	it("needs both amounts", () => {
		step = { next: "close", closes: 1 };
		render(<CashButton />);
		fireEvent.click(screen.getByRole("button", { name: /Cash count/ }));
		expect(screen.getByRole("button", { name: "Save count" }).disabled).toBe(true);
	});
});
