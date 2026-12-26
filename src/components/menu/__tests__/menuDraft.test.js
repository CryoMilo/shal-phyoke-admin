import { describe, it, expect } from "vitest";
import { toFormValues, toPayload, shouldBlock } from "../menuDraft";
import { menuSchema } from "../../../validations/menuSchema";

const stored = {
	id: "m1",
	name_burmese: "မုန့်ဟင်းခါး",
	name_english: "Mohinga",
	name_thai: null,
	price: "60.00",
	category: "Discontinued",
	taste_profile: "Savoury",
	sensitive_ingredients: ["fish"],
	requires_stock_check: true,
	aliases: ["fish soup", "mohinga"],
	tags: ["day"],
	quick_note_ids: ["n1"],
	description: null,
	image_url: null,
	is_active: true,
	is_vegan: false,
	requires_addon: false,
	extras: [],
	available_extras: [],
	combo_steps: [],
};

describe("toFormValues", () => {
	it("fills a stored dish, joining aliases and turning nulls into empty text", () => {
		const v = toFormValues(stored);
		expect(v).toMatchObject({ category: "Discontinued", price: 60, aliases: "fish soup, mohinga", name_thai: "", description: "", image_url: "" });
		expect(menuSchema.safeParse(v).success).toBe(true);
	});

	it("starts a new dish as Rice, available, empty", () => {
		expect(toFormValues(null)).toMatchObject({ name_burmese: "", category: "Rice", is_active: true, tags: [], quick_note_ids: [] });
	});
});

describe("toPayload", () => {
	it("sends the stock check switch, never the untouched fields or the count", () => {
		const p = toPayload({ ...toFormValues(stored), taste_profile: "x", sensitive_ingredients: "y", requires_stock_check: false });
		expect(p.requires_stock_check).toBe(false);
		expect(toFormValues({ ...stored, left: 4 })).toMatchObject({ requires_stock_check: true, left: "4" });
		expect(toFormValues(stored).left).toBe("");
		for (const k of ["taste_profile", "sensitive_ingredients", "left", "extras", "available_extras", "combo_steps", "id"]) expect(p).not.toHaveProperty(k);
	});

	it("the safe number survives the form's check; empty is none", () => {
		const v = toFormValues({ ...stored, safe_count: 3 });
		expect(v.safe_count).toBe("3");
		expect(toPayload(menuSchema.parse(v)).safe_count).toBe(3);
		expect(toPayload(menuSchema.parse(toFormValues(stored))).safe_count).toBeNull();
	});

	it("splits search words on commas and marks it a regular dish", () => {
		const p = toPayload({ ...toFormValues(null), aliases: "khao pad, fried rice ,", tags: ["night"] });
		expect(p.aliases).toEqual(["khao pad", "fried rice"]);
		expect(p).toMatchObject({ is_regular: true, is_combo: false, tags: ["night"] });
	});
});

describe("If out, suggest", () => {
	it("keeps the suggested dish, and sends none as null", () => {
		expect(toFormValues({ name_burmese: "A", suggest_id: "m2" }).suggest_id).toBe("m2");
		expect(toPayload({ ...toFormValues({ name_burmese: "A", suggest_id: "m2" }) }).suggest_id).toBe("m2");
		expect(toPayload(toFormValues(null)).suggest_id).toBe(null);
	});
});

describe("shouldBlock", () => {
	it("lets the dish hop to its own pages", () => {
		expect(shouldBlock({ dirty: true, to: "/regular-menu/abc/quick-notes", itemId: "abc" })).toBe(false);
		expect(shouldBlock({ dirty: true, to: "/regular-menu/abc", itemId: "abc" })).toBe(false);
	});
	it("asks before leaving the dish with unsaved edits", () => {
		expect(shouldBlock({ dirty: true, to: "/regular-menu", itemId: "abc" })).toBe(true);
		expect(shouldBlock({ dirty: true, to: "/orders", itemId: "abc" })).toBe(true);
		expect(shouldBlock({ dirty: true, to: "/regular-menu/abcd", itemId: "abc" })).toBe(true);
	});
	it("never asks when nothing changed", () => {
		expect(shouldBlock({ dirty: false, to: "/orders", itemId: "abc" })).toBe(false);
	});
});

describe("menuSchema price", () => {
	it("an empty price asks for one in plain words", () => {
		const r = menuSchema.safeParse({ ...toFormValues(null), name_burmese: "a", name_english: "b", price: Number.NaN });
		expect(r.error.issues.find((i) => i.path[0] === "price").message).toBe("Enter a price");
	});
});

describe("group name (menu grouping, 2026-12-23)", () => {
	it("saves the name trimmed, and an empty box as no group", () => {
		expect(toPayload({ ...toFormValues(null), group_name: "  ဇလုံ " }).group_name).toBe("ဇလုံ");
		expect(toPayload({ ...toFormValues(null), group_name: "" }).group_name).toBeNull();
		expect(toFormValues({ name_burmese: "x", price: 40, group_name: "ဇလုံ" }).group_name).toBe("ဇလုံ");
	});
});
