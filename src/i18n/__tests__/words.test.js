import { describe, expect, it, vi } from "vitest";
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({}) }));
import { translator } from "../language";
import { WORDS } from "../words";

describe("words", () => {
	it("every word has both languages, of the same sort", () => {
		for (const [key, [en, my, ...rest]] of Object.entries(WORDS)) {
			expect([key, typeof en, rest.length]).toEqual([key, typeof my, 0]);
			// Cancel stays English on purpose. No full stops in Burmese.
			if (key !== "cancel" && typeof my === "string") expect(my).toMatch(/^[\u1000-\u109f\s]+$/);
			expect(String(my)).not.toMatch(/။|ရှင့်/);
		}
	});
	it("a name or error without Burmese stays as it is", () => {
		const t = translator("my");
		expect([t.label("Freezer"), t.label("Top shelf"), t.error("Already checked"), t.error("Odd")]).toEqual(["အခဲခန်း", "Top shelf", "စစ်ပြီးသွားပြီ", "Odd"]);
		expect(translator("en").label("Freezer")).toBe("Freezer");
	});
});
