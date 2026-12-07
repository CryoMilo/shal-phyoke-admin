import { describe, it, expect } from "vitest";
import { formatBaht } from "../money";

describe("formatBaht", () => {
	it("shows whole baht without decimals and the rest with two", () => {
		expect(formatBaht(385)).toBe("฿385");
		expect(formatBaht(385.5)).toBe("฿385.50");
		expect(formatBaht(1234)).toBe("฿1,234");
		expect(formatBaht("65")).toBe("฿65");
		expect(formatBaht(0.1 + 0.2)).toBe("฿0.30");
	});

	it("handles refunds and missing amounts", () => {
		expect(formatBaht(-120)).toBe("-฿120");
		expect(formatBaht(null)).toBe("฿0");
		expect(formatBaht(undefined)).toBe("฿0");
		expect(formatBaht("abc")).toBe("฿0");
	});
});
