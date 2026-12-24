import { describe, expect, it } from "vitest";
import { catTitle, homeBanners, homeCards, homeTags, tagItems } from "../logic";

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

describe("Tag cards and text colour (2026-12-23)", () => {
	const items = [
		{ id: 1, category: "Rice", tags: ["recommend", "day"] },
		{ id: 2, category: "Noodles", tags: ["new"] },
	];
	it("offers a card for each menu tag that has dishes, never night or day", () => {
		expect(homeTags(items)).toEqual(["tag:recommend", "tag:new"]);
	});
	it("tag cards start off; turned on they show with the tag's title, picture and text colour", () => {
		const keys = ["Rice", ...homeTags(items)];
		expect(homeCards(keys, null, "en").map((c) => c.cat)).toEqual(["Rice"]);
		const home = { cards: [{ cat: "tag:new", on: true, text: "#ffffff" }] };
		const [card] = homeCards(keys, home, "en");
		expect(card).toMatchObject({ cat: "tag:new", title: "New", picture: "tag-new.webp", text: "#ffffff" });
	});
	it("a tag's dishes are the ones carrying it", () => {
		expect(tagItems("tag:recommend", items).map((i) => i.id)).toEqual([1]);
		expect(catTitle("tag:recommend", "en")).toBe("Recommended");
	});
});

describe("Your Picks card (2026-12-24)", () => {
	const cats = ["Rice", "tag:recommend", "picks"];
	const on = (cards) => homeCards(cats, { cards }, "en").map((c) => c.cat);
	it("not placed yet: right above Recommended, or on top when Recommended is off", () => {
		expect(on([{ cat: "Rice", on: true }, { cat: "tag:recommend", on: true }])).toEqual(["Rice", "picks", "tag:recommend"]);
		expect(on([])).toEqual(["picks", "Rice"]);
	});
	it("follows the place, switch and title saved in App home", () => {
		expect(on([{ cat: "Rice", on: true }, { cat: "picks", on: true }])).toEqual(["Rice", "picks"]);
		expect(on([{ cat: "picks", on: false }])).toEqual(["Rice"]);
		expect(homeCards(cats, null, "en")[0]).toMatchObject({ cat: "picks", title: "Your Picks", colour: "#9cc46b" });
	});
	it("a customer without picks has no card, even when it is saved on", () => {
		expect(homeCards(["Rice"], { cards: [{ cat: "picks", on: true }] }, "en").map((c) => c.cat)).toEqual(["Rice"]);
	});
});
