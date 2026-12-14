import { describe, it, expect, vi, afterEach } from "vitest";
import { uuid } from "../uuid";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => vi.restoreAllMocks());

describe("uuid", () => {
	it("uses crypto.randomUUID when the page is secure", () => {
		vi.spyOn(crypto, "randomUUID").mockReturnValue("11111111-1111-4111-8111-111111111111");
		expect(uuid()).toBe("11111111-1111-4111-8111-111111111111");
	});

	it("makes a valid v4 id on plain http, where randomUUID is missing", () => {
		const real = crypto.randomUUID;
		Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
		try {
			const a = uuid();
			expect(a).toMatch(V4);
			expect(uuid()).not.toBe(a);
		} finally {
			Object.defineProperty(crypto, "randomUUID", { value: real, configurable: true });
		}
	});
});
