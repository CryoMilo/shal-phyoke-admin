import { describe, it, expect } from "vitest";
import { run, ApiError } from "../client";

describe("run", () => {
	it("returns data", async () => {
		await expect(run(Promise.resolve({ data: [1], error: null }))).resolves.toEqual([1]);
	});

	it("throws an ApiError carrying code and cause", async () => {
		const error = { message: "duplicate key", code: "23505" };
		const err = await run(Promise.resolve({ data: null, error })).catch((e) => e);
		expect(err).toBeInstanceOf(ApiError);
		expect(err.message).toBe("duplicate key");
		expect(err.code).toBe("23505");
		expect(err.cause).toBe(error);
	});

	it("turns a failed fetch into a network message", async () => {
		const err = await run(Promise.reject(new TypeError("Failed to fetch"))).catch((e) => e);
		expect(err).toBeInstanceOf(ApiError);
		expect(err.message).toBe("Network problem, try again");
	});
});
