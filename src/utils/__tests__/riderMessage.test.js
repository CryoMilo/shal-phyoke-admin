import { describe, it, expect } from "vitest";
import { riderMessage, dispatchInstruction, PICKUP_DIRECTIONS, fillDispatch, dispatchBlanksWrong } from "../riderMessage";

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

describe("editable dispatch texts", () => {
	it("an empty blank drops itself and the word before it", () => {
		expect(fillDispatch("วาง ตึก {building} • โทร {phone}", { building: "", phone: "081" })).toBe("วาง • โทร 081");
		expect(fillDispatch("{building} first", { building: "" })).toBe("first");
	});

	it("uses the texts an admin saved, the defaults for the rest", () => {
		const texts = { call: "Call {phone} at {building}", deliverHeading: "Deliver:", pickup: " " };
		expect(dispatchInstruction("call", "081", "B", texts)).toBe("Call 081 at B");
		expect(dispatchInstruction("call", "", "", texts)).toBe("Call ลูกค้า");
		expect(riderMessage("x", texts)).toBe(`ตอนรับของ:\n${PICKUP_DIRECTIONS}\n\nDeliver:\nx`);
	});

	it("knows which blanks each text may use", () => {
		expect(dispatchBlanksWrong("drop_phone", "ตึก {building} {tip}")).toEqual(["tip"]);
		expect(dispatchBlanksWrong("pickup", "{phone}")).toEqual(["phone"]);
		expect(dispatchBlanksWrong("call", "{phone}")).toEqual([]);
	});
});
