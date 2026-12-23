import { describe, expect, it } from "vitest";
import { cardRows, moveItem, unusedPictures } from "../appHome";

describe("App home settings", () => {
	it("lists every menu category: saved order first, then the rest in the app's order", () => {
		const rows = cardRows(["Rice", "Noodles", "Combos"], [{ cat: "Noodles", on: false, color: "#e0584a" }]);
		expect(rows.map((r) => [r.cat, r.on])).toEqual([
			["Noodles", false],
			["Combos", true],
			["Rice", true],
		]);
	});
	it("moves an item to a new place", () => {
		expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
		expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
		expect(moveItem(["a", "b", "c"], 1, 9)).toEqual(["a", "c", "b"]);
	});
});

describe("App home tag cards and picture clean-up", () => {
	it("tag rows come after the categories and start off", () => {
		expect(cardRows(["Rice", "tag:new"], []).map((r) => [r.cat, r.on])).toEqual([
			["Rice", true],
			["tag:new", false],
		]);
	});
	it("pictures no banner or card uses any more are the ones to delete", () => {
		const home = { banners: [{ id: "a", path: "home/a.jpg" }], cards: [{ cat: "Rice", path: "home/r.jpg" }, { cat: "Noodles" }] };
		expect(unusedPictures(["a.jpg", "r.jpg", "old.jpg", "picked-then-closed.jpg"], home)).toEqual(["home/old.jpg", "home/picked-then-closed.jpg"]);
	});
});
