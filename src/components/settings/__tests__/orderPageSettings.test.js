import { describe, expect, it } from "vitest";
import { pauseState } from "../orderPageSettings";

describe("pauseState (Settings › Pillow, S3)", () => {
	const now = new Date("2026-12-23T07:13:00Z");
	it("off with no pause or one that ended", () => {
		expect(pauseState(null, now)).toBeNull();
		expect(pauseState({ until: "2026-12-23T07:00:00Z" }, now)).toBeNull();
	});
	it("says how long is left, or that it has no end", () => {
		expect(pauseState({ until: "2026-12-23T07:42:00Z" }, now).sub).toMatch(/· 29 min left$/);
		expect(pauseState({ until: null }, now).sub).toBe("No end time");
	});
});
