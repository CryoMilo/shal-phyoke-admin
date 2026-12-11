import { describe, it, expect } from "vitest";
import { riderMessage, dispatchInstruction, PICKUP_DIRECTIONS } from "../riderMessage";

describe("riderMessage", () => {
	it("pickup directions first, then the delivery instruction", () => {
		expect(riderMessage(" วางไว้ที่จุดรับส่งอาหาร ตึก A ")).toBe(
			`ตอนรับของ:\n${PICKUP_DIRECTIONS}\n\nตอนส่งของ:\nวางไว้ที่จุดรับส่งอาหาร ตึก A`
		);
	});
});

describe("dispatchInstruction", () => {
	it("drop off: the building, and 'don't contact the customer' only without a phone", () => {
		expect(dispatchInstruction("drop", "", " A 12 ")).toBe(
			"วางไว้ที่จุดรับส่งอาหาร ตึก A 12 • ไม่ต้องติดต่อลูกค้า • หากเป็นไปได้ รบกวนส่งหมายเลขตะกร้าเข้ามาในแชท"
		);
		expect(dispatchInstruction("drop", "081", "")).toBe(
			"วางไว้ที่จุดรับส่งอาหาร • หากเป็นไปได้ รบกวนส่งหมายเลขตะกร้าเข้ามาในแชท"
		);
	});
	it("call on arrival: the phone and building", () => {
		expect(dispatchInstruction("call", "081", "B")).toBe("ถึงแล้วโทรหา 081 ตึก B");
	});
});
