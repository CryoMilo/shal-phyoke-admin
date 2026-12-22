import { describe, expect, it } from "vitest";
import { countRows, dishFigure, sharedFigure } from "../countLogic";

describe("count bar figures", () => {
	it("a dish's count is the shared count divided by its use, rounded down, lowest over dishes", () => {
		expect(dishFigure(6, [{ uses: 2 }])).toBe(3);
		expect(dishFigure(7, [{ uses: 2 }, { uses: 3 }])).toBe(2);
	});
	it("a shared count from a dish count", () => expect(sharedFigure(3, 2)).toBe(6));
	it("rows keep the ask order and mark shared items", () => {
		const rows = countRows({
			asks: [
				{ index: 1, kind: "shared", name: "Chicken", need: 3, dishes: [{ name: "Rice", uses: 1 }] },
				{ index: 0, kind: "dish", name: "Mohinga", need: 1, dishes: [] },
			],
		});
		expect(rows.map((r) => [r.index, r.shared])).toEqual([
			[1, true],
			[0, false],
		]);
		expect(rows[0].dishes).toEqual([{ name: "Rice", uses: 1 }]);
	});
});
