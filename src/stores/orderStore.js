import { create } from "zustand";
import { persist } from "zustand/middleware";
import * as api from "../api/orders";
import { showToast } from "../utils/toastUtils";
import { cartSubtotal, orderTotal } from "../utils/orderMath";
import { uuid } from "../utils/uuid";

const newCartId = () => `cart_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

const emptyCustomer = { name: "", phone: "", address: "", buildingInfo: "", customerId: null };
// A saved customer (search_customers / customers row) as the order's delivery details; lastFee is
// their last delivery fee, shown as a hint.
const customerFrom = (c) => ({
	name: c.name || "",
	phone: c.phone || "",
	address: c.delivery_address || "",
	buildingInfo: c.building_info || "",
	customerId: c.id,
	lastFee: c.last_delivery_fee != null ? Number(c.last_delivery_fee) : null,
});

// A cart line: { cart_id, menu_item_id, name_burmese, name_english, category, is_combo, unit_price,
// quantity, note, extras: [{ menu_item_id, name_burmese, unit_price, quantity }] }; a combo adds
// choices: [{ step_id, menu_item_id, name_burmese, quantity, extra_price, note }] and choicesStale (its
// combo changed since). Prices are a preview; the server prices the order.
const lineFromMenuItem = (item, { note = null, extras = [], quantity = 1, choices } = {}) => ({
	cart_id: newCartId(),
	menu_item_id: item.id,
	name_burmese: item.name_burmese,
	name_english: item.name_english,
	category: item.category,
	is_combo: Boolean(item.is_combo || item.isCombo),
	unit_price: Number(item.price),
	quantity,
	note: note || null,
	extras,
	...(choices ? { choices, choicesStale: false } : {}),
});
const sameChoices = (a, b) =>
	JSON.stringify((a || []).map((c) => [c.step_id, c.menu_item_id, c.note || null])) ===
	JSON.stringify((b || []).map((c) => [c.step_id, c.menu_item_id, c.note || null]));

// Carts saved before order_lines (drafts, a persisted cart) carried the menu item itself plus
// itemNotes / itemExtraPrices maps. Their extras were only a price, so they can't be rebuilt.
const convertLegacyCart = (cart = [], itemNotes = {}, itemExtraPrices = {}) => {
	let droppedExtras = false;
	const lines = cart.map((l) => {
		if (l.menu_item_id) return l;
		if (Number(itemExtraPrices[l.cart_id] || l.extra_price || 0) > 0) droppedExtras = true;
		return {
			cart_id: l.cart_id || newCartId(),
			menu_item_id: l.id,
			name_burmese: l.name_burmese,
			name_english: l.name_english,
			category: l.category,
			is_combo: Boolean(l.is_combo || l.isCombo),
			unit_price: Number(l.price),
			quantity: l.quantity,
			note: itemNotes[l.cart_id] || l.note || null,
			extras: [],
		};
	});
	if (droppedExtras) showToast.info("Re-add extras for this draft");
	return lines;
};

// A loaded combo line's picks, from its combo_member lines.
const comboChoices = (lines, line) => {
	if (!line.menu_items?.is_combo) return {};
	const choices = lines
		.filter((x) => x.parent_line_id === line.id && x.kind === "combo_member")
		.sort((a, b) => a.position - b.position)
		.map((x) => ({
			step_id: x.combo_step_id ?? null,
			menu_item_id: x.menu_item_id,
			name_burmese: x.name_burmese,
			quantity: x.quantity,
			extra_price: Number(x.unit_price),
			note: x.note || null,
		}));
	return { choices, choicesStale: choices.some((c) => !c.step_id) };
};

// The create_order / update_order_lines payload (design 5.3). No prices: the server prices it.
// Phone and address go only with delivery, the table never with it (as processOrder did), so a
// type switch mid-order can't print stale details or update a customer from a dine-in order.
export const buildOrderPayload = (state) => {
	const isDelivery = state.orderType === "delivery";
	const isPickup = state.orderType === "pickup";
	return {
		client_request_id: state.clientRequestId,
		order_type: state.orderType,
		table_number: isDelivery || isPickup ? null : state.tableNumber ?? null,
		customer: {
			id: state.customerInfo.customerId || null,
			name: state.customerInfo.name || "",
			phone: isDelivery || isPickup ? state.customerInfo.phone || "" : "",
			delivery_address: isDelivery ? state.customerInfo.address || "" : "",
		},
		delivery_provider: state.deliveryProvider ?? null,
		delivery_fee: Number(state.deliveryFee || 0),
		discount_amount: Number(state.discountAmount || 0),
		payment_method: state.paymentMethod === "cash" || state.paymentMethod === "qr" ? state.paymentMethod : null,
		notes: state.notes || "",
		lines: state.cart.map((l) => ({
			menu_item_id: l.menu_item_id,
			quantity: l.quantity,
			note: l.note || null,
			extras: (l.extras || []).map((e) => ({ menu_item_id: e.menu_item_id, quantity: e.quantity })),
			...(l.choices ? { choices: l.choices.map((c) => ({ step_id: c.step_id, menu_item_id: c.menu_item_id, note: c.note || null })) } : {}),
		})),
	};
};

// submitOrder keeps its { data, error } result; the cart survives a failure for a safe retry.
const settle = async (promise) => {
	try {
		return { data: await promise, error: null };
	} catch (error) {
		return { data: null, error };
	}
};

const useOrderStore = create(
	persist(
		(set, get) => ({
			cart: [],
			orderType: "dine_in",
			customerInfo: emptyCustomer,
			tableNumber: null,
			deliveryFee: 0,
			paymentMethod: "unpaid",
			discountAmount: 0,
			editingOrderId: null,
			editingDraftId: null,
			clientRequestId: null,
			drafts: [],
			notes: "",
			isNightMode: false,

			// Setters
			setOrderType: (type) => set({ orderType: type, deliveryFee: 0 }),
			setCustomerInfo: (info) =>
				set((state) => ({
					customerInfo: typeof info === "function" ? info(state.customerInfo) : info,
				})),
			setTableNumber: (num) => set({ tableNumber: num }),
			setDeliveryFee: (amount) => set({ deliveryFee: amount }),
			// Link a saved customer; their last fee fills the delivery fee only while it's still empty.
			linkCustomer: (c) =>
				set((state) => {
					const info = customerFrom(c);
					return { customerInfo: info, ...(!Number(state.deliveryFee) && info.lastFee > 0 ? { deliveryFee: info.lastFee } : {}) };
				}),
			// "New delivery for this customer" (Customers page). New Order resets to dine in when it opens,
			// except right after this (takeStartedDelivery).
			startedDelivery: false,
			startDelivery: (c) => {
				const info = customerFrom(c);
				set({ orderType: "delivery", customerInfo: info, deliveryFee: info.lastFee > 0 ? info.lastFee : 0, startedDelivery: true });
			},
			takeStartedDelivery: () => {
				const was = get().startedDelivery;
				if (was) set({ startedDelivery: false });
				return was;
			},
			setPaymentMethod: (method) => set({ paymentMethod: method }),
			setDiscountAmount: (amount) => set({ discountAmount: amount }),
			setNotes: (notes) => set({ notes }),
			setIsNightMode: (isNight) =>
				set((state) => ({
					isNightMode: typeof isNight === "function" ? isNight(state.isNightMode) : Boolean(isNight),
				})),
			toggleNightMode: () => set((state) => ({ isNightMode: !state.isNightMode })),

			// Edit an order: its item lines become cart lines, with their extras and a combo's picks.
			// A pick whose step was deleted since marks the line stale: it must be picked again.
			loadOrder: (order) => {
				const lines = order.order_lines || [];
				const items = lines.filter((l) => l.kind === "item").sort((a, b) => a.position - b.position);
				set({
					editingOrderId: order.id,
					clientRequestId: null,
					cart: items.map((l) => ({
						cart_id: newCartId(),
						menu_item_id: l.menu_item_id,
						name_burmese: l.name_burmese,
						name_english: l.name_english ?? undefined,
						category: l.menu_items?.category,
						is_combo: Boolean(l.menu_items?.is_combo),
						unit_price: Number(l.unit_price),
						quantity: l.quantity,
						note: l.note || null,
						extras: lines
							.filter((x) => x.parent_line_id === l.id && x.kind === "extra")
							.sort((a, b) => a.position - b.position)
							.map((x) => ({
								menu_item_id: x.menu_item_id,
								name_burmese: x.name_burmese,
								unit_price: Number(x.unit_price),
								quantity: x.quantity,
							})),
						...comboChoices(lines, l),
					})),
					orderType: order.order_type || "dine_in",
					customerInfo: {
						name: order.customer_name || "",
						phone: order.customer_phone || "",
						address: order.delivery_address || "",
						buildingInfo: order.building_info || order.customers?.building_info || "",
						customerId: order.customer_id || null,
					},
					tableNumber: order.table_number || null,
					deliveryFee: Number(order.delivery_fee || 0),
					paymentMethod: order.payment_method || "unpaid",
					discountAmount: Number(order.discount_amount || 0),
					notes: order.notes || "",
				});
			},

			saveCurrentToDraft: () => {
				const { cart, orderType, customerInfo, tableNumber, deliveryFee, discountAmount, notes, drafts, editingDraftId } = get();
				if (cart.length === 0) return;

				const draftData = {
					cart,
					orderType,
					customerInfo,
					tableNumber,
					deliveryFee,
					discountAmount,
					notes,
					updated_at: new Date().toISOString(),
				};

				if (editingDraftId) {
					set({ drafts: drafts.map((d) => (d.id === editingDraftId ? { ...d, ...draftData } : d)) });
				} else {
					set({ drafts: [{ id: `draft_${Date.now()}`, created_at: new Date().toISOString(), ...draftData }, ...drafts] });
				}
				get().clearCart();
			},
			loadDraft: (draft) => {
				set({
					editingDraftId: draft.id,
					cart: convertLegacyCart(draft.cart, draft.itemNotes, draft.itemExtraPrices),
					orderType: draft.orderType,
					customerInfo: { ...emptyCustomer, ...draft.customerInfo },
					tableNumber: draft.tableNumber,
					deliveryFee: draft.deliveryFee,
					discountAmount: draft.discountAmount,
					notes: draft.notes,
				});
			},
			deleteDraft: (draftId) => {
				set({ drafts: get().drafts.filter((d) => d.id !== draftId) });
			},

			// A plain item (no note, no extras) joins an existing plain line of the same item; a combo,
			// only one with the same picks and notes.
			addToCart: (menuItem, { note = null, extras = [], quantity = 1, choices } = {}) => {
				const { cart } = get();
				const plain = !note && extras.length === 0;
				const i = plain
					? cart.findIndex(
							(l) => l.menu_item_id === menuItem.id && !l.note && l.extras.length === 0 && !l.choicesStale && sameChoices(l.choices, choices)
						)
					: -1;
				if (i !== -1) {
					set({ cart: cart.map((l, j) => (j === i ? { ...l, quantity: l.quantity + quantity } : l)) });
				} else {
					set({ cart: [...cart, lineFromMenuItem(menuItem, { note, extras, quantity, choices })] });
				}
			},

			updateQuantity: (cartId, change) => {
				set({
					cart: get()
						.cart.map((l) => (l.cart_id === cartId ? { ...l, quantity: Math.max(0, l.quantity + change) } : l))
						.filter((l) => l.quantity > 0),
				});
			},

			splitItem: (cartId) => {
				const { cart } = get();
				const line = cart.find((l) => l.cart_id === cartId);
				if (!line || line.quantity <= 1) return;
				const singles = Array.from({ length: line.quantity }, () => ({ ...line, quantity: 1, cart_id: newCartId() }));
				set({ cart: [...cart.filter((l) => l.cart_id !== cartId), ...singles] });
			},

			updateChoices: (cartId, choices) => {
				set({ cart: get().cart.map((l) => (l.cart_id === cartId ? { ...l, choices, choicesStale: false } : l)) });
			},

			updateItemNote: (cartId, { note, extras }) => {
				set({
					cart: get().cart.map((l) =>
						l.cart_id === cartId ? { ...l, note: note || null, extras: extras ?? l.extras } : l
					),
				});
			},

			clearCart: () => {
				set({
					cart: [],
					customerInfo: emptyCustomer,
					tableNumber: null,
					deliveryFee: 0,
					discountAmount: 0,
					notes: "",
					paymentMethod: "unpaid",
					editingOrderId: null,
					editingDraftId: null,
					clientRequestId: null,
				});
			},

			// Creates the order, or replaces the lines of the order being edited. The same
			// client_request_id is kept until clearCart, so a retry never makes a second order.
			submitOrder: async () => {
				if (!get().clientRequestId) set({ clientRequestId: uuid() });
				const p = buildOrderPayload(get());
				const { editingOrderId } = get();
				return settle(editingOrderId ? api.updateOrderLines(editingOrderId, p) : api.createOrder(p));
			},

			// Live preview only (orderMath mirrors the server's money rules).
			getSubtotal: () => cartSubtotal(get().cart),
			getTotalAmount: () => {
				const { deliveryFee, discountAmount } = get();
				return orderTotal({ subtotal: get().getSubtotal(), discount: discountAmount, deliveryFee });
			},
		}),
		{
			name: "pos-order-storage",
			version: 1,
			// v0 carts held menu items plus itemNotes / itemExtraPrices maps.
			migrate: (persisted, version) => {
				if (version >= 1 || !persisted) return persisted;
				const { itemNotes, itemExtraPrices, ...rest } = persisted;
				return { ...rest, cart: convertLegacyCart(rest.cart, itemNotes, itemExtraPrices) };
			},
			partialize: (state) => ({
				cart: state.cart,
				orderType: state.orderType,
				customerInfo: state.customerInfo,
				tableNumber: state.tableNumber,
				deliveryFee: state.deliveryFee,
				paymentMethod: state.paymentMethod,
				discountAmount: state.discountAmount,
				editingOrderId: state.editingOrderId,
				editingDraftId: state.editingDraftId,
				clientRequestId: state.clientRequestId,
				drafts: state.drafts,
				notes: state.notes,
				isNightMode: state.isNightMode,
			}),
		}
	)
);

export default useOrderStore;
