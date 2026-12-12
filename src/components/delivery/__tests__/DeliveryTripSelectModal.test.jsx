// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

vi.mock("../../../queries/employees", () => ({
	useStaffDirectory: () => ({
		data: [
			{ id: "e1", name: "Ko Min", position: "Cashier", is_active: true },
			{ id: "e2", name: "Ma Thida", position: "Kitchen", is_active: true },
			{ id: "e3", name: "Old Hand", position: "Cashier", is_active: false },
		],
		isPending: false,
	}),
}));
vi.mock("../../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));

import DeliveryTripSelectModal from "../DeliveryTripSelectModal";

afterEach(cleanup);

describe("Record delivery trip sheet", () => {
	it("is a kit sheet listing active staff only", () => {
		render(<DeliveryTripSelectModal isOpen onClose={() => {}} onStartSelection={() => {}} />);
		expect(screen.getByRole("dialog", { name: "Record delivery trip" })).toBeTruthy();
		expect(screen.getByRole("button", { name: /Ko Min/ })).toBeTruthy();
		expect(screen.queryByRole("button", { name: /Old Hand/ })).toBeNull();
	});

	it("needs someone, then starts order selection with the rider and fee", () => {
		const start = vi.fn();
		const close = vi.fn();
		render(<DeliveryTripSelectModal isOpen onClose={close} onStartSelection={start} />);
		const next = screen.getByRole("button", { name: /Next: pick orders/ });
		expect(next.disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: /Ma Thida/ }));
		fireEvent.change(screen.getByLabelText("Trip fee"), { target: { value: "35" } });
		fireEvent.click(next);
		expect(start).toHaveBeenCalledWith({ type: "staff", employee: expect.objectContaining({ id: "e2" }), tripFee: 35 });
		expect(close).toHaveBeenCalled();
	});
});
