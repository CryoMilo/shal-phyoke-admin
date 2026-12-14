import { describe, expect, it } from "vitest";
import { NOTES, emptyNotes, isCoinBuy, notesTotal, smallNotesTotal, toNotesPayload } from "../cashNotes";

describe("cash notes", () => {
	it("lists the notes counted, biggest first", () => expect(NOTES).toEqual([1000, 500, 100, 50, 20]));
	it("adds up a count", () => expect(notesTotal({ 1000: 2, 500: 1, 100: 3, 50: 5, 20: 2 })).toBe(3090));
	it("treats no count as ฿0", () => expect(notesTotal(null)).toBe(0));
	it("adds up the small notes only", () => expect(smallNotesTotal({ 1000: 1, 100: 3, 50: 2, 20: 5 })).toBe(500));
	it("starts every note at zero", () => expect(emptyNotes()).toEqual({ 1000: 0, 500: 0, 100: 0, 50: 0, 20: 0 }));
	it("drops zero counts before saving", () => expect(toNotesPayload({ 1000: 0, 100: 3 })).toEqual({ 100: 3 }));
	it("knows a coin buy from the drawer", () => expect(isCoinBuy({ description: " coins ", paid_by: "cash_drawer" })).toBe(true));
	it("ignores Coins paid another way", () => expect(isCoinBuy({ description: "Coins", paid_by: "admin_transfer" })).toBe(false));
	it("needs the exact name", () => expect(isCoinBuy({ description: "Coin bag", paid_by: "cash_drawer" })).toBe(false));
});
