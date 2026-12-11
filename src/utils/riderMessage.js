// What we paste into the Grab / Bolt chat: how to find the shop, then how to hand the food over.
// Text only: their chats take no images.
export const PICKUP_DIRECTIONS =
	"ถึงหมุดแล้วมองเข้าไปในตลาด ร้านสีส้มตัดดำ มีป้ายเมนูไฟ LED อยู่ข้างร้านสีขาวหัวมุม รอหน้าร้านได้เลย เดี๋ยวพนักงานจะนำของมาให้";

// deliver: the existing drop-off / call instruction.
export const riderMessage = (deliver) =>
	`ตอนรับของ:\n${PICKUP_DIRECTIONS}\n\nตอนส่งของ:\n${(deliver || "").trim()}`;
