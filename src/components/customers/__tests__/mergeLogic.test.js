import { describe, it, expect } from "vitest";
import { appFirst, mergeRows, sameParts, whySame } from "../mergeLogic";

const app = { id: "a", name: "Aye Aye", messenger_psid: "p", phone: "086 555 0119", delivery_address: "Rich Park, 7C", total_orders: 2, total_spent: 340, last_order_at: "2026-12-24T05:00:00Z" };
const old = { id: "b", name: "Ma Aye", phone: "0865550119", delivery_address: "Rich Park", default_notes: "Less spicy", total_orders: 31, total_spent: 5270, last_order_at: "2026-12-19T05:00:00Z" };
const row = (rows, label) => rows.find((r) => r.label === label);

describe("merge preview: says what merge_customers does", () => {
	it("adds up orders and spent, and says where the rest comes from", () => {
		expect(mergeRows(app, old, 1)).toEqual([
			{ label: "Orders", value: "33", from: "2 + 31" },
			{ label: "Spent", value: "฿5,610", from: "฿340 + ฿5,270" },
			{ label: "Phone", value: "086 555 0119", from: "same" },
			{ label: "Address", value: "Rich Park, 7C", from: "latest order" },
			{ label: "Notes", value: "Less spicy", from: "from Ma Aye" },
			{ label: "Coupons", value: "1", from: "kept" },
		]);
	});
	it("the app phone stays though the old name ordered last; the address is the last one", () => {
		const rows = mergeRows({ ...app, phone: "0811111111" }, { ...old, last_order_at: "2026-12-25T05:00:00Z" });
		expect(row(rows, "Phone")).toEqual({ label: "Phone", value: "0811111111", from: "replaces 0865550119" });
		expect(row(rows, "Address").value).toBe("Rich Park");
	});
	it("a request with no customer yet shows the old orders plus this one", () => {
		const rows = mergeRows({ pending: true, name: "Aye Aye", messenger_psid: "p" }, old);
		expect(row(rows, "Orders")).toEqual({ label: "Orders", value: "31", from: "plus this one" });
		expect(row(rows, "Phone").from).toBe("from Ma Aye");
	});
});

describe("look-alikes", () => {
	it("the Messenger customer goes first", () => {
		expect(appFirst(old, app)).toEqual([app, old]);
		expect(appFirst(old, { ...old, id: "c" })[0]).toBe(old);
	});
	it("says why two look the same; a short phone never counts", () => {
		expect(whySame(app, old)).toBe("Same phone and address");
		expect(whySame(app, { ...app, phone: null, delivery_address: "Lumpini" })).toBe("Same name only, so check first");
		expect(whySame(app, { ...app, phone: null })).toBe("Same name and building");
		expect(whySame(app, { ...old, delivery_address: "Lumpini" })).toBe("Same phone only, so check first");
		expect(sameParts({ phone: "123" }, { phone: "123" }).phone).toBe(false);
	});
});
