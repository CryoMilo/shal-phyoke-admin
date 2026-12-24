import { describe, expect, it } from "vitest";
import { cardLook, dishMove, catTitle, homeBanners, homeCards, homeTags, tagItems } from "../logic";

describe("App home cards (2026-12-23)", () => {
	const cats = ["Combos", "Rice", "Noodles"];
	const look = (home, list = cats) => homeCards(list, home, "en").map((c) => [c.cat, c.wide]);
	it("with nothing set: the approved layout, Rice across the top, then pairs, sets and extras last", () => {
		const all = ["Combos", "Rice", "Noodles", "Salad", "Snack", "Extra", "Drink"];
		expect(look(null, all)).toEqual([["Rice", true], ["Noodles", false], ["Salad", false], ["Snack", false], ["Drink", false], ["Combos", false], ["Extra", false]]);
		expect(homeCards(all, null, "my").slice(0, 3)).toEqual([
			{ cat: "Rice", title: "ထမင်း", colour: "#f0924c", text: "#1c1a17", wide: true, path: "/dishes/rice.webp", pos: null },
			{ cat: "Noodles", title: "ခေါက်ဆွဲ", colour: "#f2c12e", text: "#1c1a17", wide: false, path: "/dishes/noodles.webp", pos: null },
			{ cat: "Salad", title: "အသုပ်", colour: "#3b7d3e", text: "#ffffff", wide: false, path: "/dishes/salad.webp", pos: expect.any(Object) },
		]);
		expect(homeCards(all, null, "my")[5].title).toBe("Set Menu");
	});
	it("a half card with no half beside it fills its row", () => {
		const cards = (...widths) => ({ cards: widths.map((width, i) => ({ cat: cats[i], width })) });
		expect(look(cards("half", "full", "half")).map((c) => c[1])).toEqual([true, true, true]);
		expect(look(cards("half", "half", "half")).map((c) => c[1])).toEqual([false, false, true]);
		expect(look(cards("full", "half", "half")).map((c) => c[1])).toEqual([true, false, false]);
	});
	it("a card turned off leaves no gap", () => {
		expect(look({ cards: [{ cat: "Combos", width: "half" }, { cat: "Rice", on: false }, { cat: "Noodles", width: "half" }] })).toEqual([["Combos", false], ["Noodles", false]]);
	});
	it("a dish sits where it was dragged; nonsense or far-off places are pulled back", () => {
		expect(dishMove(homeCards(["Rice"], { cards: [{ cat: "Rice", pos: { x: 5, y: -10, z: 1.2 } }] }, "en")[0].pos)).toBe("translate(5%, -10%) scale(1.2)");
		expect(dishMove(null)).toBeUndefined();
		expect(dishMove({ x: 900, y: "a", z: 9 })).toBe("translate(100%, 0%) scale(2)");
	});
	it("the built-in dish gives way to an uploaded one, and its position with it", () => {
		expect(cardLook({ cat: "Salad" })).toMatchObject({ path: "/dishes/salad.webp", pos: { z: 1.2 } });
		expect(cardLook({ cat: "Salad", path: "home/mine.webp" })).toMatchObject({ path: "home/mine.webp", pos: null });
		expect(cardLook({ cat: "Combos" }).path).toBeNull();
	});
	it("a new background colour doesn't keep the old colour's text", () => {
		expect(cardLook({ cat: "Salad" }).text).toBe("#ffffff");
		expect(cardLook({ cat: "Salad", color: "#ffd9b8" }).text).toBe("#1c1a17");
		expect(cardLook({ cat: "Salad", color: "#ffd9b8", text: "#ffffff" }).text).toBe("#ffffff");
	});
	it("follows the saved order, hides cards turned off, and an empty title falls back", () => {
		const home = { cards: [{ cat: "Noodles", on: true, my: "", en: "Noodle bar", color: "#e0584a", path: "home/n.webp" }, { cat: "Combos", on: false }] };
		expect(homeCards(cats, home, "en").map((c) => [c.cat, c.title, c.colour, c.path])).toEqual([
			["Noodles", "Noodle bar", "#e0584a", "home/n.webp"],
			["Rice", "Rice", "#f0924c", "/dishes/rice.webp"], // not saved yet: after the saved ones
		]);
		expect(homeCards(cats, home, "my")[0].title).toBe("ခေါက်ဆွဲ");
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
	it("tag cards start off; turned on they show with the tag's title and text colour", () => {
		const keys = ["Rice", ...homeTags(items)];
		expect(homeCards(keys, null, "en").map((c) => c.cat)).toEqual(["Rice"]);
		const home = { cards: [{ cat: "tag:new", on: true, text: "#ffffff" }] };
		const [card] = homeCards(keys, home, "en");
		expect(card).toMatchObject({ cat: "tag:new", title: "New", text: "#ffffff" });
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
		expect(homeCards(cats, null, "en")[0]).toMatchObject({ cat: "picks", title: "Your Picks" });
	});
	it("a customer without picks has no card, even when it is saved on", () => {
		expect(homeCards(["Rice"], { cards: [{ cat: "picks", on: true }] }, "en").map((c) => c.cat)).toEqual(["Rice"]);
	});
});
