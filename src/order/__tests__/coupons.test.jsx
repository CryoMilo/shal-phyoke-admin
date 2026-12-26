// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Cart, Coupons, Place, Placed } from "../screens/Flow";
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

describe("Percent coupons and free delivery (2026-12-26)", () => {
	afterEach(cleanup);
	const cartWith = (over) => render(<Cart t={t} lang="en" cart={cart} byId={byId} gone={[]} over={{}} stamps={{ coupons: 1, value: 20, percent: true }} given={[{ id: "g1", amount: 10, percent: true }]} coupon={false} busy={false} block={null} onCoupon={() => {}} onRemove={() => {}} onSetQty={() => {}} onContinue={() => {}} {...over} />);
	it("offers them as a percent and takes that much off the food", () => {
		cartWith({ coupon: "g1" });
		expect(screen.getByRole("button", { name: /Use a 20% off coupon/ })).toBeTruthy();
		expect(screen.getByText("Coupon 10%")).toBeTruthy();
		expect(screen.getByText("−฿15")).toBeTruthy();
	});
	it("a delivery fee of 0 is FREE, any other its price", () => {
		cartWith({ resend: { fulfilment: "delivery", fee: 0 } });
		expect(screen.getByText("FREE")).toBeTruthy();
		cleanup();
		cartWith({ resend: { fulfilment: "delivery", fee: 20 } });
		expect(screen.queryByText("FREE")).toBeNull();
		cleanup();
		cartWith({ resend: { fulfilment: "pickup", fee: 0 } });
		expect(screen.queryByText("FREE")).toBeNull();
	});
	it("a place with no fee is FREE in the list", () => {
		render(<Place t={t} state={{ saved_place: { address: "Rich Park", phone: null } }} menu={{ places: [{ place: "Rich Park", fee: 0, buildings: [] }, { place: "Rye", fee: 10, buildings: [] }] }} food={100} busy={false} onPlace={() => {}} />);
		expect(screen.getAllByText("FREE").length).toBeGreaterThan(0);
		expect(screen.getByText("฿10")).toBeTruthy();
	});
	it("the placed order names the percent and the free delivery", () => {
		render(<Placed t={t} lang="en" state={{ draft: { fulfilment: "delivery" }, stamps: { card: 3 }, quote: { lines: [], subtotal: 300, discount: 30, discount_percent: 10, delivery_fee: 0, total: 270 } }} onTrack={() => {}} onMenu={() => {}} />);
		expect(screen.getByText("Coupon 10%")).toBeTruthy();
		expect(screen.getByText("FREE")).toBeTruthy();
	});
});

describe("Coupons screen: the stamp card, then every coupon", () => {
	afterEach(cleanup);
	it("a coupon's note is its headline, with its end date; no note falls back to its value", () => {
		render(<Coupons t={t} stamps={{ coupons: 1, card: 3, per: 10, value: 69 }} given={[{ id: "g1", amount: 100, note: "Thank you for 1 year", expires_on: "2027-01-31" }, { id: "g2", amount: 10, percent: true, note: null }]} />);
		expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual(["Your Stamp Card", "We Value You", "Coupons"]);
		expect(screen.getByText("Thank you for 1 year").tagName).toBe("STRONG");
		expect(screen.getByText("Until 31 Jan")).toBeTruthy();
		expect(screen.getByText("10% off coupon")).toBeTruthy();
		expect(screen.getByText("10 stamps collected")).toBeTruthy();
		expect(screen.queryByText("Coupon from Shal Phyoke")).toBeNull();
		expect(screen.getAllByText("One per order · use it in the cart")).toHaveLength(1);
	});
	it("says how many stamps are left only when there is no coupon at all", () => {
		render(<Coupons t={t} stamps={{ coupons: 0, card: 3, per: 10, value: 69 }} given={[]} />);
		expect(screen.getByText("No coupons yet: 7 more stamps to go")).toBeTruthy();
		cleanup();
		render(<Coupons t={t} stamps={{ coupons: 0, card: 3, per: 10, value: 69 }} given={[{ id: "g1", amount: 100 }]} />);
		expect(screen.queryByText(/No coupons yet/)).toBeNull();
	});
});
