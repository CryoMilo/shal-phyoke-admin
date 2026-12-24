import { describe, expect, it } from "vitest";
import { moveItem, unusedPictures } from "../appHome";
import { cardRows } from "../../../order/logic";

describe("App home settings", () => {
	it("lists every menu category: saved order first, then the rest in the Home layout's order", () => {
		const rows = cardRows(["Rice", "Noodles", "Combos"], [{ cat: "Noodles", on: false, color: "#e0584a" }]);
		expect(rows.map((r) => [r.cat, r.on])).toEqual([
			["Noodles", false],
			["Rice", true],
			["Combos", true],
		]);
	});
	it("Your Picks sits above Recommended until it is placed", () => {
		const cats = ["Rice", "tag:recommend", "picks"];
		expect(cardRows(cats, [{ cat: "Rice", on: true }, { cat: "tag:recommend", on: true }]).map((r) => [r.cat, r.on])).toEqual([["Rice", true], ["picks", true], ["tag:recommend", true]]);
		expect(cardRows(cats, [{ cat: "Rice", on: true }, { cat: "picks", on: false }]).map((r) => r.cat)).toEqual(["Rice", "picks", "tag:recommend"]);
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
	it("pictures no banner or card uses, and older than a day, are the ones to delete", () => {
		const now = Date.parse("2026-12-23T12:00:00Z");
		const old = "2026-12-21T12:00:00Z";
		const home = { banners: [{ id: "a", path: "home/a.jpg" }], cards: [{ cat: "Rice", path: "home/r.jpg" }, { cat: "Noodles" }] };
		const files = [
			{ name: "a.jpg", created_at: old },
			{ name: "r.jpg", created_at: old },
			{ name: "old.jpg", created_at: old },
			{ name: "just-picked.jpg", created_at: "2026-12-23T11:30:00Z" }, // maybe in a sheet someone has open
		];
		expect(unusedPictures(files, home, now)).toEqual(["home/old.jpg"]);
	});
});
