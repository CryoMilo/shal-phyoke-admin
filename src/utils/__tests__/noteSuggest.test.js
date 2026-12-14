import { describe, it, expect } from "vitest";
import { typedPiece, replacePiece, pickSuggestions } from "../noteSuggest";

describe("note suggestions", () => {
	it("the piece being typed is what follows the last comma", () => {
		expect(typedPiece("")).toBe("");
		expect(typedPiece("No onion, ext")).toBe("ext");
		expect(typedPiece("No onion, ")).toBe("");
	});

	it("tapping replaces the piece being typed and adds a comma", () => {
		expect(replacePiece("", "Will pick up")).toBe("Will pick up, ");
		expect(replacePiece("No onion, ext", "Extra lime")).toBe("No onion, Extra lime, ");
		expect(replacePiece("No onion", "Extra lime")).toBe("Extra lime, ");
	});

	const shop = [{ text: "Will pick up" }, { text: "Extra lime" }, { text: "No onion" }, { text: "Same as before" }];
	const customer = [{ text: "Ring twice" }, { text: "Will pick up" }];

	it("a linked customer's notes come first, then the shop's, three at most, no repeats", () => {
		expect(pickSuggestions({ customer, shop, value: "" })).toEqual(["Ring twice", "Will pick up", "Extra lime"]);
		expect(pickSuggestions({ shop, value: "" })).toEqual(["Will pick up", "Extra lime", "No onion"]);
	});

	it("while typing, only notes containing the text, any case", () => {
		expect(pickSuggestions({ customer, shop, value: "No onion, PICK" })).toEqual(["Will pick up"]);
		expect(pickSuggestions({ shop, value: "zz" })).toEqual([]);
	});

	it("leaves out notes already in the field, quick-note options and Takeaway", () => {
		expect(pickSuggestions({ shop: [...shop, { text: "Takeaway" }], value: "Extra lime, ", exclude: ["No onion"] })).toEqual([
			"Will pick up",
			"Same as before",
		]);
	});
});
