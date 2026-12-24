import { expect, it } from "vitest";
import { visibleBox } from "../compressImage";

it("finds the dish inside the empty edges a background remover leaves", () => {
	const data = new Uint8ClampedArray(6 * 4 * 4);
	const show = (x, y, alpha = 255) => (data[(y * 6 + x) * 4 + 3] = alpha);
	show(0, 0, 10); // a faint speck doesn't count
	show(2, 1);
	show(4, 2);
	expect(visibleBox(data, 6, 4)).toEqual({ x: 2, y: 1, w: 3, h: 2 });
	expect(visibleBox(new Uint8ClampedArray(16), 2, 2)).toBeNull();
});
