import { describe, it, expect, vi } from "vitest";
import { checkVersion } from "../useVersionCheck";

const serving = (body, ok = true) => vi.fn().mockResolvedValue({ ok, json: () => Promise.resolve(body) });

describe("checkVersion", () => {
	it("is false when the server has the same build", async () => {
		expect(await checkVersion("abc", serving({ version: "abc" }))).toBe(false);
	});

	it("is true when the server has a different build", async () => {
		expect(await checkVersion("abc", serving({ version: "def" }))).toBe(true);
	});

	it("asks past every cache", async () => {
		const fetchFn = serving({ version: "abc" });
		await checkVersion("abc", fetchFn);
		expect(fetchFn.mock.calls[0][0]).toMatch(/^\/version\.json\?ts=\d+$/);
		expect(fetchFn.mock.calls[0][1]).toEqual({ cache: "no-store" });
	});

	it("is false when the check fails (offline, no file, not JSON)", async () => {
		expect(await checkVersion("abc", vi.fn().mockRejectedValue(new Error("offline")))).toBe(false);
		expect(await checkVersion("abc", serving({}, false))).toBe(false);
		expect(await checkVersion("abc", vi.fn().mockResolvedValue({ ok: true, json: () => Promise.reject(new SyntaxError()) }))).toBe(false);
	});
});
