import { describe, expect, it } from "vitest";
import { foldGroups } from "../../../../utils/menuGroups";

const item = (id, price, group_name = null, more = {}) => ({ id, name_burmese: id, price, group_name, is_active: true, ...more });

describe("foldGroups (POS menu grouping)", () => {
	it("folds items of a group into one entry at the first one's place, priced from the lowest", () => {
		const list = [item("salad", 59), item("z-b", 45, "ဇလုံ"), item("pork", 69), item("z-a", 40, "ဇလုံ")];
		const out = foldGroups(list);
		expect(out.map((i) => i.id)).toEqual(["salad", "group:ဇလုံ", "pork"]);
		expect(out[1]).toMatchObject({ isGroup: true, name_burmese: "ဇလုံ", price: 40 });
		expect(out[1].members.map((m) => m.id)).toEqual(["z-b", "z-a"]);
	});
	it("a group with one item left shows as that plain item", () => {
		expect(foldGroups([item("z-a", 40, "ဇလုံ"), item("pork", 69)]).map((i) => i.id)).toEqual(["z-a", "pork"]);
	});
});
