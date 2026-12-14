// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import CustomerSheet from "../CustomerSheet";

const { update } = vi.hoisted(() => ({ update: vi.fn(() => Promise.resolve({})) }));
vi.mock("../../../queries/customers", () => ({
	useUpdateCustomer: () => ({ mutateAsync: update, isPending: false }),
	useCustomerOrders: () => ({ data: [], isPending: false }),
}));
vi.mock("../../../utils/toastUtils", () => ({ showToast: { success: vi.fn() } }));

const HLA = { id: "c1", name: "Ma Hla", phone: "0811", building_info: "Rich Park B", delivery_address: "Soi 5", default_notes: "", total_orders: 4, last_delivery_fee: 40 };

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
});
afterEach(cleanup);

describe("CustomerSheet", () => {
	it("saves the edited details, never the last fee", async () => {
		const onClose = vi.fn();
		render(<CustomerSheet customer={HLA} onClose={onClose} onNewDelivery={vi.fn()} />);
		expect(screen.getByText("฿40")).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Building"), { target: { value: "Rich Park C" } });
		await act(() => fireEvent.click(screen.getByRole("button", { name: "Save" })));
		expect(update).toHaveBeenCalledWith({
			id: "c1",
			data: { name: "Ma Hla", phone: "0811", building_info: "Rich Park C", delivery_address: "Soi 5", default_notes: "" },
		});
		expect(onClose).toHaveBeenCalled();
	});

	it("an empty name can't be saved", () => {
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} onNewDelivery={vi.fn()} />);
		fireEvent.change(screen.getByLabelText("Name (required)"), { target: { value: " " } });
		expect(screen.getByRole("button", { name: "Save" }).disabled).toBe(true);
	});

	it("New delivery hands over the customer as edited; staff don't get it", () => {
		const onNewDelivery = vi.fn();
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} onNewDelivery={onNewDelivery} />);
		fireEvent.click(screen.getByRole("button", { name: "New delivery" }));
		expect(onNewDelivery).toHaveBeenCalledWith(expect.objectContaining({ id: "c1", last_delivery_fee: 40, building_info: "Rich Park B" }));
		cleanup();
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} onNewDelivery={null} />);
		expect(screen.queryByRole("button", { name: "New delivery" })).toBeNull();
	});
});
