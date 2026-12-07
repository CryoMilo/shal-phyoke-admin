import { describe, it, expect } from "vitest";
import { nextCustomerOffset } from "../customers";

describe("customers paging", () => {
	it("asks for the next 50 after a full page and stops after a short one", () => {
		const full = Array(50).fill({});
		expect(nextCustomerOffset(full, [full])).toBe(50);
		expect(nextCustomerOffset(full, [full, full])).toBe(100);
		expect(nextCustomerOffset(Array(49).fill({}), [full, Array(49).fill({})])).toBeUndefined();
	});
});
