// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Cart } from "../screens/Flow";
import { resendOf } from "../logic";
import { STRINGS } from "../i18n";

const t = (k, v = {}) => String(STRINGS.en[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? "");

describe("resendOf (mockup section 4, 2026-12-24)", () => {
	const sent = { status: "collecting", fulfilment: "delivery", address: "Rich Park, Building B", phone: "081 234 5678", messenger_name: "Aye Aye", fee: 20, fee_done: true, stock_done: false };
	it("a cart not sent yet has none", () => expect(resendOf({ ...sent, fulfilment: null })).toBeNull());
	it("a chat draft turned into a cart (never counted) has none", () => expect(resendOf({ ...sent, stock_done: null })).toBeNull());
	it("a request still with the shop has none", () => expect(resendOf({ ...sent, status: "approval_wait" })).toBeNull());
	it("a request the stock count sent back keeps its details", () =>
		expect(resendOf(sent)).toEqual({ fulfilment: "delivery", address: "Rich Park, Building B", phone: "081 234 5678", name: "Aye Aye", fee: 20 }));
});

const byId = { m1: { id: "m1", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: 138 } };
const cart = [{ key: "a", menu_item_id: "m1", quantity: 1, extras: [], choices: [], unit: 138 }];
const props = { t, lang: "en", cart, byId, gone: [], over: {}, stamps: null, coupon: false, busy: false, block: null, onCoupon() {}, onRemove() {}, onSetQty() {} };

describe("Cart after a stock check", () => {
	afterEach(cleanup);
	it("shows the details under the totals and sends with them", () => {
		const onResend = vi.fn();
		const onContinue = vi.fn();
		render(<Cart {...props} resend={{ fulfilment: "delivery", address: "Rich Park, Building B", phone: "081 234 5678", name: "Aye Aye", fee: 20 }} onResend={onResend} onContinue={onContinue} />);
		expect(screen.getByText("Delivery details")).toBeTruthy();
		expect(screen.getByText("Rich Park, Building B")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /Send order/ }));
		expect(onResend).toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Edit" }));
		expect(onContinue).toHaveBeenCalled();
	});
	it("a pickup has no address", () => {
		render(<Cart {...props} resend={{ fulfilment: "pickup", address: null, phone: null, name: "Aye Aye", fee: 0 }} onResend={() => {}} onContinue={() => {}} />);
		expect(screen.getByText("Pickup details")).toBeTruthy();
		expect(screen.getByText("Pick up at the shop")).toBeTruthy();
		expect(screen.queryByText("Address")).toBeNull();
	});
	it("a first cart is unchanged", () => {
		render(<Cart {...props} onContinue={() => {}} />);
		expect(screen.queryByText("Delivery details")).toBeNull();
		expect(screen.getByRole("button", { name: /Continue/ })).toBeTruthy();
	});
});
