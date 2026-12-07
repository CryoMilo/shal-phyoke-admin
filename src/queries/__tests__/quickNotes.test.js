import { describe, it, expect } from "vitest";
import { activeNotes, notesByIds } from "../quickNotes";

const notes = [
	{ id: "1", label: "b", is_active: true },
	{ id: "2", label: "a", is_active: false },
	{ id: "3", label: "c", is_active: true },
];

describe("quick note selectors", () => {
	it("activeNotes keeps only active notes, sorted by label", () => {
		expect(activeNotes(notes).map((n) => n.id)).toEqual(["1", "3"]);
		expect(activeNotes([{ id: "z", label: "z", is_active: true }, ...notes]).map((n) => n.label)).toEqual(["b", "c", "z"]);
	});

	it("notesByIds gives the item's active notes in label order, as the POS always showed them", () => {
		expect(notesByIds(notes, ["3", "2", "x", "1"]).map((n) => n.id)).toEqual(["1", "3"]);
		expect(notesByIds(notes, null)).toEqual([]);
	});
});
