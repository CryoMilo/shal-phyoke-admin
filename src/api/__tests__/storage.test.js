import { describe, it, expect, vi } from "vitest";

const upload = vi.hoisted(() => vi.fn(() => Promise.resolve({ data: {}, error: null })));
vi.mock("../../services/supabase", () => ({
	supabase: { storage: { from: () => ({ upload, getPublicUrl: (p) => ({ data: { publicUrl: `https://x/${p}` } }) }) } },
}));
import { fitSize, uploadImage } from "../storage";

describe("fitSize", () => {
	it("scales the long side down to 600", () => expect(fitSize(1200, 900)).toEqual({ w: 600, h: 450 }));
	it("never scales up", () => expect(fitSize(400, 300)).toEqual({ w: 400, h: 300 }));
	it("tall photos too", () => expect(fitSize(900, 1800)).toEqual({ w: 300, h: 600 }));
});

describe("uploadImage", () => {
	it("caches for a year (no canvas here, so the file goes as it is)", async () => {
		const file = new File(["x"], "dish.jpg", { type: "image/jpeg" });
		await uploadImage("menu_items", file);
		expect(upload).toHaveBeenCalledWith(expect.stringMatching(/\.jpg$/), file, expect.objectContaining({ cacheControl: "31536000" }));
	});
});
