import { describe, expect, it } from "vitest";
import { answered, arrivalLines, cleanNumber, countDiff, dayText, isLow, kindOf, lastText, leftText, matches, messageFor, nextText, personText, shareEvenly, staffTasks, stepTimes, stepsFor, listText, orderSections, pageText, stockText } from "../buyingLogic";
import { translator } from "../../../i18n/language";
import { setUnits } from "../units";
import { SOME_UNITS } from "./someUnits";

setUnits(SOME_UNITS);
const NOW = new Date("2027-01-05T03:00:00Z"); // Tuesday 10:00 in Bangkok

const [en, my] = ["en", "my"].map(translator);

describe("counting", () => {
	it("steps go up to the amount kept", () => {
		expect(stepsFor(3)).toEqual(["0", "1/2", "1", "2", "3+"]);
		expect(stepsFor(1)).toEqual(["0", "1/2", "1+"]);
	});
	it("a big or broken amount is typed instead of ten narrow buttons", () => {
		expect(kindOf({ kind: "steps", target: 3 })).toBe("steps");
		expect(kindOf({ kind: "steps", target: 12 })).toBe("num");
		expect(kindOf({ kind: "steps", target: 0 })).toBe("num");
		expect(kindOf({ kind: "steps", target: 1.5 })).toBe("num");
		expect(kindOf({ kind: "words", target: 0 })).toBe("words");
	});
	it("an item in two states needs both", () => {
		expect(answered({ parts: ["a", "b"] }, ["5"])).toBe(false);
		expect(answered({ parts: ["a", "b"] }, [undefined, "5"])).toBe(false);
		expect(answered({ parts: ["a", "b"] }, ["5", "0"])).toBe(true);
		expect(answered({ parts: null }, undefined)).toBe(false);
		expect(answered({ parts: null }, ["low"])).toBe(true);
	});
	it("only numbers the database takes can be typed", () => {
		expect(cleanNumber("12.5")).toBe("12.5");
		expect(cleanNumber("1.2.3")).toBe("1.23");
		expect(cleanNumber("12345")).toBe("1234");
		expect(cleanNumber("3.456")).toBe("3.45");
		expect(cleanNumber("abc")).toBeUndefined();
		expect(cleanNumber(".")).toBeUndefined();
	});
	it("sends only what is new or changed, as tidy numbers", () => {
		const lines = [
			{ item: "a", counted: true, left_parts: ["5"] },
			{ item: "b", counted: true, left_parts: ["5"] },
			{ item: "c", counted: false, left_parts: null },
		];
		expect(countDiff(lines, { b: ["6."], c: ["1/2"] })).toEqual([{ item: "b", parts: ["6"], buy: false }, { item: "c", parts: ["1/2"], buy: false }]);
	});
	it("Buy switched on or off is a change by itself", () => {
		const lines = [{ item: "a", counted: true, left_parts: ["5"], buy: false }, { item: "b", counted: true, left_parts: ["5"], buy: true }, { item: "c", counted: true, left_parts: ["5"], buy: true }];
		expect(countDiff(lines, { "buy a": { on: true }, "buy b": { on: false } })).toEqual([{ item: "a", parts: ["5"], buy: true }, { item: "b", parts: ["5"], buy: false }]);
	});
	it("the last count, and what is low", () => {
		const l = { kind: "num", unit: "pack", target: 3, parts: null };
		expect(lastText({ ...l, left_parts: null }, en)).toBe("Not counted yet");
		expect(lastText({ ...l, left_parts: ["1/2"] }, en)).toBe("1/2 bag");
		expect(lastText({ ...l, left_parts: ["2+"] }, en)).toBe("2+ bags");
		expect(lastText({ ...l, left_parts: ["5", "7"], parts: ["a", "b"] }, en)).toBe("12 bags");
		expect(lastText({ ...l, left_parts: ["0"] }, en)).toBe("Out");
		expect(lastText({ ...l, left_parts: ["1/2"] }, my)).toBe("1/2 ထုပ်");
		expect(lastText({ ...l, left_parts: null }, my)).toBe("မစစ်ရသေးဘူး");
		expect(stockText({ ...l, left_parts: ["1"] })).toBe("1 bag left, keep 3");
		expect(stockText({ ...l, kind: "words", left_parts: ["low"] })).toBe("နည်း");
	});
	it("one person's part", () => {
		const p = { id: "p", items: 3, open: 2, free: 2, helpers: [], off: false, gone: false };
		expect(personText(p)).toBe("2 items left to count");
		expect(personText({ ...p, off: true, free: 0, helpers: ["Su Su"] })).toBe("Off today, Su Su volunteered");
		expect(personText({ ...p, gone: true })).toBe("No longer here, 2 items left to count");
		expect(personText({ ...p, id: null, gone: true })).toBe("2 items left to count");
		expect(personText({ ...p, open: 0, free: 0, off: true })).toBe("3 items");
	});
	it("says what is left", () => {
		expect(leftText({ unit: "kg", kind: "num", left_parts: ["5", "0"], parts: ["နှပ်ပြီး", "ရိုးရိုး"] })).toBe("5 kg left (5 နှပ်ပြီး)");
		expect(leftText({ unit: "kg", kind: "num", left_parts: ["0"], parts: null })).toBe("ကုန်");
		expect(leftText({ unit: "pack", kind: "steps", left_parts: ["1/2"], parts: null })).toBe("1/2 bag left");
		expect(leftText({ kind: "words", left_parts: ["low"], parts: null })).toBe("နည်း");
		expect(leftText({ unit: "kg", kind: "num", left_parts: null, parts: null })).toBe("");
	});
});

describe("search and messages", () => {
	it("finds an item in any of the three languages", () => {
		const egg = { my: "ကြက်ဥ", en: "Eggs", th: "ไข่ไก่" };
		for (const q of ["ไข่", "egg", "ကြက်ဥ", " EGG "]) expect(matches(egg, q)).toBe(true);
		expect(matches(egg, "milk")).toBe(false);
	});
	const lines = [{ item: "a", my: "နန်းကြီးဖတ်", en: "Thick rice noodles", th: "เส้นขนมจีนใหญ่", buy_unit: "pack", qty: 10 }, { item: "b", my: "ရှမ်းဖတ်", en: "Shan noodles", th: "x", buy_unit: "pack", qty: 0 }];
	it("preset text, a blank line, then what to buy in the vendor's language", () => {
		expect(messageFor({ intro: "สวัสดี", lang: "th" }, lines)).toBe("สวัสดี\n\nเส้นขนมจีนใหญ่ - 10 ถุง");
		expect(messageFor({ intro: "  ", lang: "my" }, lines)).toBe("နန်းကြီးဖတ် - 10 ထုပ်");
	});
	it("arrivals: ticked is what came, unticked is none", () => {
		const l = [{ item: "a", ordered: 10 }, { item: "b", ordered: 3 }, { item: "c", ordered: 2 }];
		expect(arrivalLines(l, { a: { done: true }, b: { done: true, qty: 1 }, c: { qty: 2 } })).toEqual([{ item: "a", came: 10 }, { item: "b", came: 1 }, { item: "c", came: 0 }]);
	});
});

describe("days", () => {
	it("today, a weekday, or the full date", () => {
		expect(dayText("2027-01-05", NOW)).toBe("today");
		expect(dayText("2027-01-06", NOW)).toBe("Wed");
		expect(dayText("2027-01-20", NOW)).toBe("Wed 20 Jan");
	});
	it("when the count is due", () => {
	});
});

describe("shareEvenly", () => {
	const people = ["p1", "p2", "p3"];
	const items = [...Array(10)].map((_, n) => ({ id: `a${n}`, vendor_id: "v1", place: n < 5 ? "Fridge" : "Dry", position: n })).concat([...Array(4)].map((_, n) => ({ id: `b${n}`, vendor_id: "v2", place: "", position: n })));
	const share = shareEvenly(items, people);
	const spread = (list) => { const n = people.map((p) => list.filter((i) => share[i.id] === p).length); return Math.max(...n) - Math.min(...n); };
	it("gives everything out, evenly in total and for each vendor", () => {
		expect(Object.keys(share)).toHaveLength(14);
		expect(spread(items)).toBeLessThanOrEqual(1);
		expect(spread(items.slice(0, 10))).toBeLessThanOrEqual(1);
		expect(spread(items.slice(10))).toBeLessThanOrEqual(1);
	});
	it("keeps neighbours on a shelf together", () => {
		const order = [...items.slice(5, 10), ...items.slice(0, 5)].map((i) => share[i.id]);
		expect(order.filter((p, i) => i && p !== order[i - 1])).toHaveLength(2);
	});
	it("nobody chosen: nothing changes", () => expect(shareEvenly(items, [])).toEqual({}));
});

it("what is below the amount to keep is bought without asking", () => {
	const l = { kind: "num", target: 3 };
	expect([["2"], ["1/2", "2"], ["3"], ["3+"], ["1", "2"]].map((v) => isLow(l, v))).toEqual([true, true, false, false, false]);
	expect(["out", "low", "have"].map((v) => isLow({ kind: "words", target: null }, [v]))).toEqual([true, true, false]);
	expect(isLow({ kind: "num", target: null }, ["0"])).toBe(false);
});

describe("staffTasks", () => {
	const line = (x) => ({ item: Math.random(), counted: false, ...x });
	const who = (x) => ({ id: x.name, off: false, gone: false, free: 2, ...x });
	const mine = {
		emergency: { names: ["ဆီ"], open: true },
		rounds: [{ id: "r1", vendor: "Makro", count_by: "2027-01-05T15:00:00Z", lines: [line(), line({ counted: true })] }],
		arrivals: [{ round: "r2", vendor: "Veg", arrives_at: "2027-01-05T07:00:00Z", lines: [{}, {}] }],
		help: [{ people: [who({ name: "Nilar", off: true }), who({ name: "Ko Min" })] }],
	};
	it("count, emergency, arrival, volunteer, in that order", () => {
		expect(staffTasks(mine, en, NOW).map((c) => [c.kind, c.title, c.sub, c.to])).toEqual([
			["count", "Count for Makro", "Today before 22:00", "/stock/count/r1"],
			["emergency", "Emergency order", "ဆီ ran out. Do you need anything?", "/stock/emergency"],
			["arrival", "Check Veg", "It's here now", "/stock/arrival/r2"],
			["help", "Nilar is off today", "2 items need a volunteer", "/stock/volunteer"],
		]);
		expect(staffTasks(mine, en, NOW)[0].short).toBe("count for Makro before 22:00");
	});
	it("the same in Burmese", () => {
		expect(staffTasks(mine, my, NOW).map((c) => [c.title, c.sub])).toEqual([
			["Makro လက်ကျန်စစ်ရန်", "ဒီနေ့ 22:00 မတိုင်ခင်"],
			["အရေးပေါ်ဝယ်စရာ", "ဆီ ကုန်နေပြီ၊ တခြားလိုတာရှိလား"],
			["Veg ပစ္စည်း စစ်ရန်", "အခု ရောက်နေပြီ"],
			["Nilar ဒီနေ့နားတယ်", "ပစ္စည်း 2 မျိုး ကူစစ်ပေးမယ့်သူ လိုတယ်"],
		]);
		expect(staffTasks(mine, my, NOW)[0].short).toBe("Makro လက်ကျန်၊ 22:00 မတိုင်ခင်");
		expect(dayText("2027-01-08", NOW, "my")).toBe("သောကြာ");
		expect(dayText("2027-01-04", NOW, "my")).toBe("ဇန်နဝါရီ 4 တနင်္လာ");
	});
	it("a count started by hand has no time", () => {
		const [c] = staffTasks({ ...mine, rounds: [{ ...mine.rounds[0], count_by: null }] }, en, NOW);
		expect([c.sub, c.short]).toEqual(["Now", "count for Makro"]);
	});
	const help = (...people) => staffTasks({ ...mine, help: [{ people }] }, en, NOW).filter((c) => c.kind === "help").map((c) => [c.title, c.sub]);
	it("asks for a volunteer only for people who are away, until someone has taken it", () => {
		expect(help(who({ name: "Ko Min" }), who({ name: "Nilar", off: true, free: 0 }))).toEqual([]);
		expect(help(who({ name: "Nilar", off: true, free: 1 }))).toEqual([["Nilar is off today", "1 item needs a volunteer"]]);
		expect(help(who({ name: "Nilar", off: true }), who({ name: "Su", off: true }))).toEqual([["Nilar and Su are off today", "4 items need a volunteer"]]);
		expect(help(who({ name: "Nobody", gone: true }))).toEqual([["Some items have nobody", "2 items need a volunteer"]]);
	});
	it("nothing once counted, answered and checked", () => {
		expect(staffTasks({ emergency: { names: [], open: false }, rounds: [{ ...mine.rounds[0], lines: [line({ counted: true })] }], arrivals: [], help: [] }, en, NOW)).toEqual([]);
		expect(staffTasks(undefined, en, NOW)).toEqual([]);
	});
});

describe("an order's five steps", () => {
	const now = new Date("2027-01-06T03:30:00Z"); // Wednesday 10:30 in Bangkok
	const r = (x) => ({ vendor: "Veg", order_on: "2027-01-06", order_at: "09:00", count_by: "2027-01-05T15:00:00Z", ready_at: "2027-01-05T14:10:00Z", ordered_at: "2027-01-06T02:12:00Z", arrives_at: "2027-01-06T03:00:00Z", here_at: null, arrived_at: null, people: [], lines: [], ...x });
	it("when each was done, and what the one now waits for", () => {
		expect(stepTimes(r({ state: "counting" }), now)).toEqual(["By 22:00", "Today 09:00", "", "", ""]);
		expect(stepTimes(r({ state: "counting", count_by: null, emergency: true }), now)).toEqual(["Now", "", "", "", ""]);
		expect(stepTimes(r({ state: "ready" }), now)).toEqual(["Tue 21:10", "Now", "", "", ""]);
		expect(stepTimes(r({ state: "ordered" }), now)).toEqual(["Tue 21:10", "Today 09:12", "Due 10:00", "", ""]);
		expect(stepTimes(r({ state: "ordered", arrives_at: "2027-01-07T03:00:00Z" }), now)[2]).toBe("Thu 10:00");
		expect(stepTimes(r({ state: "arrived", here_at: "2027-01-06T03:05:00Z", arrived_at: "2027-01-06T03:20:00Z" }), now)).toEqual(["Tue 21:10", "Today 09:12", "Today 10:05", "Today 10:20", "Now"]);
		expect(stepTimes(r({ state: "ready", ready_at: undefined }), now)[0]).toBe("");
	});
	it("nothing to buy, an emergency, and nobody to check it", () => {
		expect(listText(r({ state: "ready" }))).toBe("Nothing to buy");
		expect(listText(r({ state: "ready", emergency: true, lines: [{ need: 1 }] }))).toBe("1 to buy");
		expect(listText(r({ state: "ordered", here_at: "2027-01-06T03:05:00Z", checker: null }))).toBe("Nobody. Check it yourself");
		expect(pageText(r({ state: "ready", emergency: true }))).toBe("Buy from Lotus, Grab or any app");
	});
	it("missed first and bought last, only when it is ticked off", () => {
		const list = [{ my: "a", missed: true }, { my: "b", buy_name: "Su" }, { my: "c" }, { my: "d", done: true, buy_name: "Su" }];
		const show = (x) => orderSections(x, list).map(([t, rows]) => `${t}: ${rows.map((l) => l.my)}`);
		expect(show({ by_message: false })).toEqual(["Missed on the last trip: a", "Staff say buy: b", "Low, below what you keep: c", "Bought: d"]);
		expect(show({ by_message: true })).toEqual(["Staff say buy: b,d", "Low, below what you keep: a,c"]);
		expect(show({ emergency: true })).toEqual(["Missed on the last trip: a", "To buy: b,c", "Bought: d"]);
	});
});

describe("closed days on a vendor", () => {
	const v = { next_order: "2027-01-16", order_at: "09:00", count_on: "2027-01-15", count_usual: "2027-01-15", skipped: null };
	it("nothing extra on normal days", () => expect(nextText(v)).not.toContain("closed"));
	it("a cancelled count: says so, not when it would be counted", () => {
		expect(nextText({ ...v, count_closed: true, count_on: "2027-01-16" }).split("\n").slice(1)).toEqual(["Its count is closed"]);
	});
	it("says which order is skipped and where the count went", () => {
		expect(nextText({ ...v, skipped: "2027-01-13" }).split("\n")[1]).toBe("Wed 13 Jan skipped, the shop is closed");
		expect(nextText({ ...v, count_on: "2027-01-14" }).split("\n")[1]).toBe("Counted Thu 14 Jan, the shop is closed the day before");
		expect(nextText({ ...v, count_on: "2027-01-16" }).split("\n")[1]).toBe("Counted Sat 16 Jan morning, the shop is closed the day before");
	});
});
