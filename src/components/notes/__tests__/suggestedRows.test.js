import { describe, it, expect } from "vitest";
import { suggestedRows } from "../suggestedRows";

describe("suggestedRows", () => {
	it("order notes as they are; a dish note once, its uses summed over the dishes", () => {
		const rows = suggestedRows(
			{ general: [{ text: "Will pick up", uses: 32 }], items: { a: [{ text: "Extra lime", uses: 3 }], b: [{ text: "Extra lime", uses: 4 }, { text: "No ice", uses: 9 }] } },
			(id) => ({ a: "Mohinga", b: "Tea" })[id]
		);
		expect(rows).toEqual([
			{ kind: "order_note", text: "Will pick up", uses: 32, where: "Order notes" },
			{ kind: "item_note", text: "No ice", uses: 9, where: "Tea" },
			{ kind: "item_note", text: "Extra lime", uses: 7, where: "Mohinga, Tea" },
		]);
	});
});
