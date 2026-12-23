// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Cart, Coupons, Place } from "../screens/Flow";
import { STRINGS } from "../i18n";

const t = (k, v = {}) => String(STRINGS.en[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? "");

describe("Address step: latest address and the note (2026-12-24)", () => {
	afterEach(cleanup);
	it("a chat with no customer gets the note", () => {
		render(<Place t={t} state={{ saved_place: null }} menu={{ places: [] }} food={100} busy={false} onPlace={() => {}} />);
		expect(screen.getByText("You won't need to fill these fields next time as long as the address doesn't change.")).toBeTruthy();
	});
	it("a returning customer sees Latest Address and no note", () => {
		render(<Place t={t} state={{ name: "Aye Aye", saved_place: { address: "Rich Park, Building B", phone: "0812345678" } }} menu={{ places: [] }} food={100} busy={false} onPlace={() => {}} />);
		expect(screen.getByText("Latest Address")).toBeTruthy();
		expect(screen.queryByText(/won't need to fill/)).toBeNull();
	});
});

const byId = { m1: { id: "m1", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: 150 } };
const cart = [{ key: "a", menu_item_id: "m1", quantity: 1, extras: [], choices: [], unit: 150 }];

describe("Cart: one coupon per order, given or stamp", () => {
	afterEach(cleanup);
	it("offers each given coupon and the stamp coupon; picking one sends it", () => {
		const onCoupon = vi.fn();
		render(<Cart t={t} lang="en" cart={cart} byId={byId} gone={[]} over={{}} stamps={{ coupons: 1, value: 69 }} given={[{ id: "g1", amount: 100 }]} coupon={false} busy={false} block={null} onCoupon={onCoupon} onRemove={() => {}} onSetQty={() => {}} onContinue={() => {}} />);
		expect(screen.getAllByRole("button", { pressed: false }).filter((b) => b.classList.contains("coupon"))).toHaveLength(2);
		fireEvent.click(screen.getByRole("button", { name: /฿100/ }));
		expect(onCoupon).toHaveBeenCalledWith("g1");
	});
	it("a picked given coupon takes its amount off, capped at the food", () => {
		render(<Cart t={t} lang="en" cart={cart} byId={byId} gone={[]} over={{}} stamps={{ coupons: 0, value: 69 }} given={[{ id: "g1", amount: 200 }]} coupon="g1" busy={false} block={null} onCoupon={() => {}} onRemove={() => {}} onSetQty={() => {}} onContinue={() => {}} />);
		expect(screen.getByText("−฿150")).toBeTruthy();
	});
});

describe("Coupons screen: given coupons first", () => {
	afterEach(cleanup);
	it("shows the coupon from the shop with its note and end date", () => {
		render(<Coupons t={t} stamps={{ coupons: 0, card: 3, per: 10, value: 69 }} given={[{ id: "g1", amount: 100, note: "Thank you for 1 year", expires_on: "2027-01-31" }]} />);
		expect(screen.getByText("Coupon from Shal Phyoke")).toBeTruthy();
		expect(screen.getByText("Thank you for 1 year")).toBeTruthy();
		expect(screen.getByText("Until 31 Jan")).toBeTruthy();
	});
});
