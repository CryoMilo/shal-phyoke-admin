import { describe, test, expect } from "vitest";
import { menuGroups, menuChips, defaultMenuFilters, MENU_FILTER_GROUPS, plainLabel } from "../menuFilters";

const dish = (o) => ({
	name_burmese: "",
	name_english: "",
	name_thai: "",
	price: 0,
	category: "Rice",
	tags: [],
	aliases: [],
	is_regular: true,
	is_combo: false,
	is_active: true,
	...o,
});
const ids = (groups) => groups.flatMap((g) => g.items.map((i) => i.id));

describe("menuGroups", () => {
	test("groups by ALL_CATEGORIES order, then other categories alphabetically, combos last", () => {
		const items = [
			dish({ id: "c", is_combo: true, category: "Combo" }),
			dish({ id: "d", category: "Discontinued" }),
			dish({ id: "n", category: "Noodles" }),
			dish({ id: "s", category: "Salad" }),
		];
		expect(menuGroups(items, [], "", defaultMenuFilters()).map((g) => g.key)).toEqual(["Salad", "Noodles", "Discontinued", "combos"]);
	});

	test("labels groups without emoji", () => {
		const groups = menuGroups([dish({ id: "r" }), dish({ id: "c", is_combo: true })], [], "", defaultMenuFilters());
		expect(groups.map((g) => g.label)).toEqual(["Rice Dishes", "Combos"]);
	});

	test("hides items that are neither regular nor combo", () => {
		expect(menuGroups([dish({ id: "x", is_regular: false })], [], "", defaultMenuFilters())).toEqual([]);
	});

	test("search matches burmese, english, thai, price, tag key and label, alias", () => {
		const items = [
			dish({ id: "a", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", name_thai: "โมฮิงกา", price: "60.00", tags: ["best-seller"], aliases: ["fish soup"] }),
		];
		for (const q of ["မုန့်", "mohinga", "โมฮิง", "60", "best-seller", "Best-Seller", "fish"]) expect(menuGroups(items, [], q, defaultMenuFilters()).length, q).toBe(1);
		expect(menuGroups(items, [], "61", defaultMenuFilters())).toEqual([]);
	});

	test("status filters: active, sold out, available, archived", () => {
		const items = [dish({ id: "on" }), dish({ id: "off", is_active: false })];
		const archived = [dish({ id: "old", archived_at: "2026-12-01" })];
		const by = (status) => ids(menuGroups(items, archived, "", { ...defaultMenuFilters(), status }));
		expect(by("active")).toEqual(["on", "off"]);
		expect(by("sold_out")).toEqual(["off"]);
		expect(by("available")).toEqual(["on"]);
		expect(by("archived")).toEqual(["old"]);
	});

	test("a dish held off by a shared item counts as sold out", () => {
		const items = [dish({ id: "on" }), dish({ id: "held", out_by: ["ကြက်ပေါင်"] })];
		const by = (status) => ids(menuGroups(items, [], "", { ...defaultMenuFilters(), status }));
		expect(by("sold_out")).toEqual(["held"]);
		expect(by("available")).toEqual(["on"]);
	});

	test("type filter and category filter", () => {
		const items = [dish({ id: "r" }), dish({ id: "c", is_combo: true, category: "Combo" })];
		expect(menuGroups(items, [], "", { ...defaultMenuFilters(), type: "combos" }).map((g) => g.key)).toEqual(["combos"]);
		expect(ids(menuGroups(items, [], "", { ...defaultMenuFilters(), type: "dishes" }))).toEqual(["r"]);
		expect(ids(menuGroups(items, [], "", { ...defaultMenuFilters(), category: "Rice" }))).toEqual(["r"]);
	});
});

describe("filters and chips", () => {
	test("category options are all plus the six categories, without emoji", () => {
		const cat = MENU_FILTER_GROUPS.find((g) => g.key === "category");
		expect(cat.wrap).toBe(true);
		expect(cat.options.map((o) => o.label)).toEqual(["All", "Salad", "Rice Dishes", "Noodles", "Drinks", "Extras & Sides", "Snack"]);
	});

	test("no chip for the default status", () => {
		expect(menuChips(defaultMenuFilters())).toEqual([]);
		expect(menuChips({ ...defaultMenuFilters(), status: "sold_out" })).toEqual([{ key: "status", label: "Sold out" }]);
	});

	test("plainLabel strips emoji", () => {
		expect(plainLabel("New 🆕")).toBe("New");
		expect(plainLabel("Day ☀️")).toBe("Day");
	});
});
