// What we paste into the Grab / Bolt chat: how to find the shop, then how to hand the food over.
// Text only: their chats take no images.
export const PICKUP_DIRECTIONS =
	"ถึงหมุดแล้วมองเข้าไปในตลาด ร้านสีส้มตัดดำ มีป้ายเมนูไฟ LED อยู่ข้างร้านสีขาวหัวมุม รอหน้าร้านได้เลย เดี๋ยวพนักงานจะนำของมาให้";

// deliver: the existing drop-off / call instruction.
export const riderMessage = (deliver) =>
	`ตอนรับของ:\n${PICKUP_DIRECTIONS}\n\nตอนส่งของ:\n${(deliver || "").trim()}`;

// The delivery half, as the Dispatch screen builds it: "drop" (leave at the food pickup point) or
// "call" (call the customer on arrival; needs a phone).
export const dispatchInstruction = (mode, phone, building) => {
	const bldg = building?.trim() ? `ตึก ${building.trim()}` : "";
	const tel = phone?.trim() || "";
	if (mode === "call") return `ถึงแล้วโทรหา ${tel || "ลูกค้า"}${bldg ? ` ${bldg}` : ""}`;
	const base = bldg ? `วางไว้ที่จุดรับส่งอาหาร ${bldg}` : "วางไว้ที่จุดรับส่งอาหาร";
	return tel
		? `${base} • หากเป็นไปได้ รบกวนส่งหมายเลขตะกร้าเข้ามาในแชท`
		: `${base} • ไม่ต้องติดต่อลูกค้า • หากเป็นไปได้ รบกวนส่งหมายเลขตะกร้าเข้ามาในแชท`;
};
