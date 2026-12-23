// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import OrderPanel from "../OrderPanel";
import OrderActions from "../OrderActions";
import useOrderStore from "../../../../stores/orderStore";

vi.mock("../../../../queries/suggestions", () => ({ useNoteSuggestions: () => ({ data: undefined }) }));
vi.mock("../../../../queries/customers", () => ({ useCustomerSearch: () => ({ data: [], isFetching: false }) }));
vi.mock("../../../common/WaitingTimeClock", () => ({ default: () => <div>clock</div> }));

const line = (over = {}) => ({
	cart_id: "l1", menu_item_id: "a", name_burmese: "ရှမ်းခေါက်ဆွဲ", unit_price: 59, quantity: 1, note: "", extras: [], ...over,
});

const setup = (props = {}) => {
	const onEditNote = vi.fn();
	const onPay = vi.fn();
	render(<OrderPanel onEditNote={onEditNote} onPay={onPay} {...props} />);
	return { onEditNote, onPay };
};

beforeEach(() =>
	useOrderStore.setState({
		cart: [line()], orderType: "dine_in", tableNumber: null, discountAmount: 0, deliveryFee: 0,
		paymentMethod: "unpaid", customerInfo: { name: "", phone: "", address: "", buildingInfo: "" }, notes: "",
	}),
);
afterEach(cleanup);

describe("OrderPanel", () => {
	it("dine in: pick a table from the grid, no delivery fee", () => {
		setup();
		expect(screen.queryByText("Delivery fee")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Table/ }));
		fireEvent.click(screen.getByRole("button", { name: "4" }));
		expect(useOrderStore.getState().tableNumber).toBe(4);
		expect(screen.getByRole("button", { name: /Table/ }).textContent).toMatch("Table 4");
	});

	it("delivery: Name, Phone, Building and Address, a delivery fee, no table", () => {
		useOrderStore.setState({ orderType: "delivery" });
		setup();
		["Name", "Phone", "Building", "Address"].forEach((l) => expect(screen.getByLabelText(new RegExp(l))).toBeTruthy());
		expect(screen.getByText("Delivery fee")).toBeTruthy();
		expect(screen.queryByRole("button", { name: /Table/ })).toBeNull();
	});

	it("type buttons sit above the table: Takeaway makes it a Buzzer, Delivery hides it", () => {
		render(<OrderPanel onEditNote={() => {}} onPay={() => {}} isAdmin />);
		expect(screen.queryByRole("button", { name: "Dine in" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Takeaway" }));
		expect(useOrderStore.getState().orderType).toBe("takeaway");
		expect(screen.getByRole("button", { name: /Buzzer/ })).toBeTruthy();
		expect(screen.queryByRole("button", { name: /^Table/ })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Delivery" }));
		expect(screen.queryByRole("button", { name: /Buzzer|^Table/ })).toBeNull();
	});

	it("the type buttons in the cart are the compact size", () => {
		render(<OrderPanel onEditNote={() => {}} onPay={() => {}} />);
		const t = screen.getByRole("button", { name: "Takeaway" });
		expect(t.className).toContain("h-9");
		expect(t.className).not.toContain("flex-1");
	});

	it("bare: no heading or Copy inside (the sheet shows them)", () => {
		render(<OrderPanel onEditNote={() => {}} onPay={() => {}} bare />);
		expect(screen.queryByText("Current order")).toBeNull();
		expect(screen.queryByRole("button", { name: /Copy/ })).toBeNull();
	});

	it("discount opens a big amount box, for staff too", () => {
		setup();
		fireEvent.click(screen.getByRole("button", { name: /Discount/ }));
		fireEvent.change(screen.getByLabelText("Discount amount"), { target: { value: "20" } });
		fireEvent.click(screen.getByRole("button", { name: "Done" }));
		expect(useOrderStore.getState().discountAmount).toBe(20);
		expect(screen.getByRole("button", { name: /Discount/ }).textContent).toMatch("฿20");
	});

	it("Cash asks for payment, Unpaid sets it straight away", () => {
		useOrderStore.setState({ paymentMethod: "cash" });
		const { onPay } = setup();
		fireEvent.click(screen.getByRole("radio", { name: "Unpaid" }));
		expect(useOrderStore.getState().paymentMethod).toBe("unpaid");
		fireEvent.click(screen.getByRole("radio", { name: "Cash" }));
		expect(onPay).toHaveBeenCalledWith("cash");
	});

	it("Add note opens the note for that line; Split only when there are 2 or more", () => {
		const { onEditNote } = setup();
		expect(screen.queryByRole("button", { name: "Split" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Add note/ }));
		expect(onEditNote).toHaveBeenCalledWith(expect.objectContaining({ cart_id: "l1" }));
		cleanup();
		useOrderStore.setState({ cart: [line({ quantity: 2 })] });
		setup();
		expect(screen.getByRole("button", { name: "Split" })).toBeTruthy();
	});

	it("Process is blocked for a pickup without a name", () => {
		useOrderStore.setState({ orderType: "pickup" });
		render(<OrderActions processOrder={vi.fn()} isProcessing={false} newVersion={false} />);
		expect(screen.getByRole("button", { name: /Process order/ }).disabled).toBe(true);
		cleanup();
		useOrderStore.setState({ customerInfo: { name: "Ma Thida", phone: "", address: "", buildingInfo: "" } });
		render(<OrderActions processOrder={vi.fn()} isProcessing={false} newVersion={false} />);
		expect(screen.getByRole("button", { name: /Process order/ }).disabled).toBe(false);
	});

	it("pickup has no table or buzzer picker", () => {
		useOrderStore.setState({ orderType: "pickup" });
		setup();
		expect(screen.queryByRole("button", { name: /Table|Buzzer/ })).toBeNull();
	});

	it("Process is blocked for a delivery without a name", () => {
		useOrderStore.setState({ orderType: "delivery" });
		const processOrder = vi.fn();
		render(<OrderActions processOrder={processOrder} isProcessing={false} newVersion={false} />);
		expect(screen.getByRole("button", { name: /Process order/ }).disabled).toBe(true);
	});
});

describe("OrderPanel combo lines", () => {
	const picks = [
		{ step_id: "s1", menu_item_id: "m", name_burmese: "Mohinga", quantity: 1, extra_price: 0, note: "No onion" },
		{ step_id: "s2", menu_item_id: "p", name_burmese: "Pe kyaw", quantity: 2, extra_price: 10, note: null },
	];

	it("lists a combo's dishes and notes under it, with the charge in the price; tapping reopens the picks", () => {
		useOrderStore.setState({ cart: [line({ is_combo: true, unit_price: 99, choices: picks, choicesStale: false })] });
		const onEditPicks = vi.fn();
		render(<OrderPanel onEditNote={vi.fn()} onEditPicks={onEditPicks} onPay={vi.fn()} />);
		const tree = screen.getByRole("button", { name: /Change picks/ });
		expect(tree.textContent).toContain("Mohinga");
		expect(tree.textContent).toContain("→ No onion");
		expect(tree.textContent).toContain("2× Pe kyaw");
		expect(screen.getAllByText("฿109").length).toBeGreaterThan(0);
		fireEvent.click(tree);
		expect(onEditPicks).toHaveBeenCalled();
	});

	it("a stale combo asks to pick again and blocks Process", () => {
		useOrderStore.setState({ cart: [line({ is_combo: true, choices: picks, choicesStale: true })] });
		render(
			<>
				<OrderPanel onEditNote={vi.fn()} onEditPicks={vi.fn()} onPay={vi.fn()} />
				<OrderActions processOrder={vi.fn()} isProcessing={false} />
			</>
		);
		expect(screen.getByText("Choices changed. Tap to pick again")).toBeTruthy();
		expect(screen.getByRole("button", { name: /Process order/ }).disabled).toBe(true);
	});
});
