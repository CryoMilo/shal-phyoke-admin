import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../../api/orders", () => ({
	createOrder: vi.fn(),
	updateOrderLines: vi.fn(),
	payOrder: vi.fn(),
	completeOrder: vi.fn(),
	setOutForDelivery: vi.fn(),
	cancelOrder: vi.fn(),
	reprintKitchenTicket: vi.fn(),
}));
vi.mock("../../utils/toastUtils", () => ({ showToast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }));

import * as api from "../../api/orders";
import { showToast } from "../../utils/toastUtils";
import useOrderStore, { buildOrderPayload } from "../orderStore";

const A = { id: "A", name_burmese: "A-mm", name_english: "A", category: "Rice", price: 50 };
const B = { id: "B", name_burmese: "B-mm", name_english: "B", category: "Noodles", price: 40 };
const E = { id: "E", name_burmese: "E-mm", unit_price: 10 };
const store = () => useOrderStore.getState();

describe("orderStore - cart", () => {
	beforeEach(() => {
		store().clearCart();
		useOrderStore.setState({ drafts: [], isNightMode: false });
		vi.clearAllMocks();
	});

	it("adds items and merges a plain repeat into the same line", () => {
		store().addToCart(A);
		store().addToCart(A);
		expect(store().cart).toHaveLength(1);
		expect(store().cart[0]).toMatchObject({ menu_item_id: "A", unit_price: 50, quantity: 2, note: null, extras: [] });
	});

	it("keeps a line with extras apart from a plain one", () => {
		store().addToCart(B, { extras: [{ menu_item_id: "E", name_burmese: "E-mm", unit_price: 10, quantity: 1 }] });
		store().addToCart(B);
		expect(store().cart).toHaveLength(2);
	});

	it("removes a line when its quantity reaches 0", () => {
		store().addToCart(A);
		store().updateQuantity(store().cart[0].cart_id, -1);
		expect(store().cart).toHaveLength(0);
	});

	it("splits a line into single-quantity lines that keep note and extras", () => {
		store().addToCart(B, { quantity: 3, note: "Less spicy", extras: [{ menu_item_id: "E", unit_price: 10, quantity: 1 }] });
		store().splitItem(store().cart[0].cart_id);
		expect(store().cart).toHaveLength(3);
		for (const l of store().cart) expect(l).toMatchObject({ quantity: 1, note: "Less spicy", extras: [{ menu_item_id: "E" }] });
	});

	it("previews subtotal and total from unit prices and extras", () => {
		store().addToCart(A);
		store().addToCart(B, { quantity: 2 });
		store().updateItemNote(store().cart[1].cart_id, { note: "x", extras: [{ menu_item_id: "E", unit_price: 10, quantity: 1 }] });
		expect(store().getSubtotal()).toBe(150); // 50 + (40 + 10) × 2
		store().setDeliveryFee(30);
		store().setDiscountAmount(15);
		expect(store().getTotalAmount()).toBe(165);
	});

	it("saves to a draft and loads it back", () => {
		store().addToCart(A);
		store().setTableNumber(5);
		store().saveCurrentToDraft();
		expect(store().cart).toHaveLength(0);
		store().loadDraft(store().drafts[0]);
		expect(store().cart[0].menu_item_id).toBe("A");
		expect(store().tableNumber).toBe(5);
	});
});

describe("orderStore - talking to the order functions", () => {
	beforeEach(() => {
		store().clearCart();
		vi.clearAllMocks();
		useOrderStore.setState({ drafts: [] });
		for (const fn of Object.values(api)) fn.mockResolvedValue({ id: "o1" });
	});

	it("buildOrderPayload sends ids, quantities, notes and extras, never prices", () => {
		store().addToCart(B, { quantity: 2, note: "Less spicy", extras: [{ menu_item_id: "E", name_burmese: "E-mm", unit_price: 10, quantity: 1 }] });
		store().addToCart(A);
		store().setOrderType("delivery");
		store().setCustomerInfo({ name: "Ma Ma", phone: "0899", address: "Rich Park", buildingInfo: "", customerId: null });
		store().setDeliveryFee(20);
		store().setDiscountAmount(15);
		const p = buildOrderPayload({ ...store(), clientRequestId: "req-1" });
		expect(p).toEqual({
			client_request_id: "req-1",
			order_type: "delivery",
			table_number: null,
			customer: { id: null, name: "Ma Ma", phone: "0899", delivery_address: "Rich Park" },
			delivery_provider: null,
			delivery_fee: 20,
			discount_amount: 15,
			payment_method: null,
			notes: "",
			lines: [
				{ menu_item_id: "B", quantity: 2, note: "Less spicy", extras: [{ menu_item_id: "E", quantity: 1 }] },
				{ menu_item_id: "A", quantity: 1, note: null, extras: [] },
			],
		});
		expect(JSON.stringify(p)).not.toMatch(/price/);
	});

	it("buildOrderPayload drops delivery details on dine-in and the table on delivery", () => {
		store().addToCart(A);
		store().setOrderType("delivery");
		store().setCustomerInfo({ name: "Ma Ma", phone: "0899", address: "Rich Park", buildingInfo: "", customerId: "c1" });
		useOrderStore.setState({ tableNumber: 5 });
		expect(buildOrderPayload(store()).table_number).toBe(null);
		store().setOrderType("dine_in");
		const p = buildOrderPayload(store());
		expect(p.table_number).toBe(5);
		expect(p.customer).toEqual({ id: "c1", name: "Ma Ma", phone: "", delivery_address: "" });
	});

	it("buildOrderPayload sends a pickup's name and phone, no table or address", () => {
		store().addToCart(A);
		store().setOrderType("pickup");
		store().setCustomerInfo({ name: "Ma Thida", phone: "0811", address: "x", buildingInfo: "", customerId: null });
		useOrderStore.setState({ tableNumber: 5 });
		const p = buildOrderPayload(store());
		expect(p.order_type).toBe("pickup");
		expect(p.table_number).toBe(null);
		expect(p.customer).toEqual({ id: null, name: "Ma Thida", phone: "0811", delivery_address: "" });
	});

	it("an unpaid order sends payment_method null; cash is sent as cash", () => {
		store().addToCart(A);
		expect(buildOrderPayload(store()).payment_method).toBe(null);
		store().setPaymentMethod("cash");
		expect(buildOrderPayload(store()).payment_method).toBe("cash");
	});

	it("submitOrder retries with the same client_request_id until the cart is cleared", async () => {
		store().addToCart(A);
		await store().submitOrder();
		await store().submitOrder();
		const [first, second] = api.createOrder.mock.calls.map((c) => c[0].client_request_id);
		expect(first).toBeTruthy();
		expect(second).toBe(first);
		store().clearCart();
		store().addToCart(A);
		await store().submitOrder();
		expect(api.createOrder.mock.calls[2][0].client_request_id).not.toBe(first);
	});

	it("a failed createOrder leaves the cart, drafts and client_request_id as they were", async () => {
		store().addToCart(A);
		store().saveCurrentToDraft();
		store().addToCart(B);
		api.createOrder.mockRejectedValueOnce(Object.assign(new Error("Network problem, try again"), { name: "ApiError" }));
		const before = { cart: store().cart, drafts: store().drafts };
		const { data, error } = await store().submitOrder();
		expect(data).toBe(null);
		expect(error.message).toBe("Network problem, try again");
		const id = store().clientRequestId;
		expect(id).toBeTruthy();
		expect(store().cart).toEqual(before.cart);
		expect(store().drafts).toEqual(before.drafts);
		await store().submitOrder();
		expect(api.createOrder.mock.calls[1][0].client_request_id).toBe(id);
	});

	it("submitOrder creates, or updates the order being edited", async () => {
		store().addToCart(A);
		expect(await store().submitOrder()).toEqual({ data: { id: "o1" }, error: null });
		expect(api.createOrder).toHaveBeenLastCalledWith(expect.objectContaining({ lines: expect.any(Array) }));
		useOrderStore.setState({ editingOrderId: "o9" });
		await store().submitOrder();
		expect(api.updateOrderLines).toHaveBeenLastCalledWith("o9", expect.any(Object));
	});

	it("loadOrder rebuilds the cart from order_lines, extras under their item", () => {
		store().loadOrder({
			id: "o1", order_type: "dine_in", table_number: 4, payment_method: null, customer_building_info: null,
			order_lines: [
				{ id: "l2", parent_line_id: null, kind: "item", position: 2, menu_item_id: "A", name_burmese: "A-mm", unit_price: 50, quantity: 1, note: null, menu_items: { category: "Rice", is_combo: false } },
				{ id: "l1", parent_line_id: null, kind: "item", position: 1, menu_item_id: "B", name_burmese: "B-mm", unit_price: 40, quantity: 2, note: "Less spicy", menu_items: { category: "Noodles", is_combo: false } },
				{ id: "l3", parent_line_id: "l1", kind: "extra", position: 1, menu_item_id: "E", name_burmese: "E-mm", unit_price: 10, quantity: 1, note: null },
			],
		});
		expect(store().editingOrderId).toBe("o1");
		expect(store().paymentMethod).toBe("unpaid");
		expect(store().cart.map(({ cart_id, ...l }) => (expect(cart_id).toBeTruthy(), l))).toEqual([
			{ menu_item_id: "B", name_burmese: "B-mm", name_english: undefined, category: "Noodles", is_combo: false, unit_price: 40, quantity: 2, note: "Less spicy",
			  extras: [{ menu_item_id: "E", name_burmese: "E-mm", unit_price: 10, quantity: 1 }] },
			{ menu_item_id: "A", name_burmese: "A-mm", name_english: undefined, category: "Rice", is_combo: false, unit_price: 50, quantity: 1, note: null, extras: [] },
		]);
	});

	const SET = { id: "S", name_burmese: "SET-mm", name_english: "SET A", category: "Rice", price: 99, is_combo: true };
	const PICKS = [
		{ step_id: "s1", menu_item_id: "A", name_burmese: "A-mm", quantity: 1, extra_price: 0, note: "No onion" },
		{ step_id: "s2", menu_item_id: "B", name_burmese: "B-mm", quantity: 2, extra_price: 10, note: null },
	];

	it("a combo line carries its picks; the payload sends them without names or prices", () => {
		store().addToCart(SET, { choices: PICKS });
		store().addToCart(SET, { choices: PICKS });
		expect(store().cart).toHaveLength(1);
		expect(store().cart[0].quantity).toBe(2);
		expect(buildOrderPayload({ ...store(), clientRequestId: "r" }).lines).toEqual([
			{ menu_item_id: "S", quantity: 2, note: null, extras: [], choices: [
				{ step_id: "s1", menu_item_id: "A", note: "No onion" },
				{ step_id: "s2", menu_item_id: "B", note: null },
			] },
		]);
	});

	it("a combo with other picks stays its own line; updateChoices replaces them", () => {
		store().addToCart(SET, { choices: PICKS });
		store().addToCart(SET, { choices: [PICKS[0]] });
		expect(store().cart).toHaveLength(2);
		const id = store().cart[1].cart_id;
		useOrderStore.setState({ cart: store().cart.map((l) => (l.cart_id === id ? { ...l, choicesStale: true } : l)) });
		store().updateChoices(id, PICKS);
		expect(store().cart[1]).toMatchObject({ choices: PICKS, choicesStale: false });
	});

	it("loadOrder rebuilds a combo's picks; a pick whose step is gone marks the line stale", () => {
		store().loadOrder({
			id: "o2", order_type: "dine_in",
			order_lines: [
				{ id: "c", parent_line_id: null, kind: "item", position: 1, menu_item_id: "S", name_burmese: "SET-mm", unit_price: 99, quantity: 1, note: null, menu_items: { category: "Rice", is_combo: true } },
				{ id: "m1", parent_line_id: "c", kind: "combo_member", position: 1, menu_item_id: "A", combo_step_id: "s1", name_burmese: "A-mm", unit_price: 0, quantity: 1, note: "No onion" },
				{ id: "m2", parent_line_id: "c", kind: "combo_member", position: 2, menu_item_id: "B", combo_step_id: null, name_burmese: "B-mm", unit_price: 10, quantity: 2, note: null },
			],
		});
		expect(store().cart[0].choices).toEqual([
			{ step_id: "s1", menu_item_id: "A", name_burmese: "A-mm", quantity: 1, extra_price: 0, note: "No onion" },
			{ step_id: null, menu_item_id: "B", name_burmese: "B-mm", quantity: 2, extra_price: 10, note: null },
		]);
		expect(store().cart[0].choicesStale).toBe(true);
	});

	const HLA = { id: "c1", name: "Ma Hla", phone: "0811", delivery_address: "Soi 5", building_info: "Rich Park B", last_delivery_fee: 40 };

	it("linking a customer fills an empty delivery fee with their last fee, never over a typed one", () => {
		store().setOrderType("delivery");
		store().linkCustomer(HLA);
		expect(store().customerInfo).toEqual({ name: "Ma Hla", phone: "0811", address: "Soi 5", buildingInfo: "Rich Park B", customerId: "c1", lastFee: 40 });
		expect(store().deliveryFee).toBe(40);
		store().setDeliveryFee(25);
		store().linkCustomer({ ...HLA, last_delivery_fee: 60 });
		expect(store().deliveryFee).toBe(25);
	});

	it("startDelivery sets up a delivery for a customer and survives New Order's dine-in reset once", () => {
		store().startDelivery(HLA);
		expect(store().orderType).toBe("delivery");
		expect(store().deliveryFee).toBe(40);
		expect(store().takeStartedDelivery()).toBe(true);
		expect(store().takeStartedDelivery()).toBe(false);
	});

	it("converts an old-shape draft: note kept, extra price dropped with a toast", () => {
		store().loadDraft({
			id: "d1", orderType: "dine_in", tableNumber: 2, customerInfo: { name: "" }, deliveryFee: 0, discountAmount: 0, notes: "",
			cart: [{ id: "B", cart_id: "c1", name_burmese: "B-mm", category: "Noodles", price: 40, quantity: 1 }],
			itemNotes: { c1: "E-mm, Less spicy" }, itemExtraPrices: { c1: 10 },
		});
		expect(store().cart[0]).toMatchObject({ menu_item_id: "B", unit_price: 40, note: "E-mm, Less spicy", extras: [] });
		expect(showToast.info).toHaveBeenCalledWith("Re-add extras for this draft");
	});
});
