import { describe, expect, it } from "vitest";
import { homeBanners, homeCards } from "../logic";

describe("App home cards (2026-12-23)", () => {
	const cats = ["Combos", "Rice", "Noodles"];
	it("with nothing set: every category in menu order, built-in titles, colours and pictures", () => {
		expect(homeCards(cats, null, "my")).toEqual([
			{ cat: "Combos", title: "Set Menu များ", colour: "#ffc21a", path: null, picture: "cat-combos.webp" },
			{ cat: "Rice", title: "ထမင်း Menu များ", colour: "#f39c12", path: null, picture: "cat-rice.webp" },
			{ cat: "Noodles", title: "ခေါက်ဆွဲ Menu များ", colour: "#9cc46b", path: null, picture: "cat-noodles.webp" },
		]);
	});
	it("follows the saved order, hides cards turned off, and an empty title falls back", () => {
		const home = { cards: [{ cat: "Noodles", on: true, my: "", en: "Noodle bar", color: "#e0584a", path: "home/n.jpg" }, { cat: "Combos", on: false }] };
		expect(homeCards(cats, home, "en").map((c) => [c.cat, c.title, c.colour, c.path])).toEqual([
			["Noodles", "Noodle bar", "#e0584a", "home/n.jpg"],
			["Rice", "Rice", "#f39c12", null], // not saved yet: after the saved ones
		]);
		expect(homeCards(cats, home, "my")[0].title).toBe("ခေါက်ဆွဲ Menu များ");
	});
	it("a saved card for a category with no dishes stays hidden", () => {
		expect(homeCards(["Rice"], { cards: [{ cat: "Drink", on: true }] }, "en").map((c) => c.cat)).toEqual(["Rice"]);
	});
});

describe("App home banners", () => {
	it("only banners that are on and have a picture", () => {
		const home = { banners: [{ id: "a", path: "home/a.jpg", on: true }, { id: "b", path: "home/b.jpg", on: false }, { id: "c", on: true }] };
		expect(homeBanners(home).map((b) => b.id)).toEqual(["a"]);
		expect(homeBanners(null)).toEqual([]);
	});
});
