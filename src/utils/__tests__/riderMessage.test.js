import { describe, it, expect } from "vitest";
import { riderMessage, PICKUP_DIRECTIONS } from "../riderMessage";

describe("riderMessage", () => {
	it("pickup directions first, then the delivery instruction", () => {
		expect(riderMessage(" วางไว้ที่จุดรับส่งอาหาร ตึก A ")).toBe(
			`ตอนรับของ:\n${PICKUP_DIRECTIONS}\n\nตอนส่งของ:\nวางไว้ที่จุดรับส่งอาหาร ตึก A`
		);
	});
});
