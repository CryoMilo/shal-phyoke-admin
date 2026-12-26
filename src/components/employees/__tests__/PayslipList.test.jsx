// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const mutate = vi.fn();
vi.mock("../../../queries/employees", () => ({ usePrintPayslip: () => ({ mutate, isPending: false }) }));

import PayslipList from "../PayslipList";

afterEach(cleanup);
const payslips = [{ id: "p1", month: "2026-11-01", status: "paid", paid_at: "2026-11-30T10:00:00Z", pay_method: "cash", net: 13020 }];

describe("PayslipList", () => {
	it("prints that payslip for an admin", () => {
		render(<PayslipList payslips={payslips} canPrint />);
		fireEvent.click(screen.getByRole("button", { name: "Print slip" }));
		expect(mutate).toHaveBeenCalledWith("p1");
	});

	it("shows staff the month and amount, with no print button", () => {
		render(<PayslipList payslips={payslips} />);
		expect(screen.getByText("November 2026")).toBeTruthy();
		expect(screen.queryByRole("button")).toBeNull();
	});
});
