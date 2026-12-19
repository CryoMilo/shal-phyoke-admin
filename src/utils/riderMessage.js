// What we paste into the Grab / Bolt chat: how to find the shop, then how to hand the food over.
// Text only: their chats take no images. Admins edit every part in Settings › Dispatch message
// (app_settings "dispatch_message"); these are the defaults.
export const PICKUP_DIRECTIONS =
	"ถึงหมุดแล้วมองเข้าไปในตลาด ร้านสีส้มตัดดำ มีป้ายเมนูไฟ LED อยู่ข้างร้านสีขาวหัวมุม รอหน้าร้านได้เลย เดี๋ยวพนักงานจะนำของมาให้";

const BASKET = "หากเป็นไปได้ รบกวนส่งหมายเลขตะกร้าเข้ามาในแชท";

// key: [label, description, default, blanks]
export const DISPATCH_FIELDS = {
	pickup: ["Pickup directions", "How to find the shop. Goes first in every message.", PICKUP_DIRECTIONS, []],
	drop_phone: ["Drop off, customer gave a phone", "Used for Drop off when the customer left a phone.", `วางไว้ที่จุดรับส่งอาหาร ตึก {building} • ${BASKET}`, ["phone", "building"]],
	drop_nophone: ["Drop off, no phone", "Used for Drop off when there is no phone.", `วางไว้ที่จุดรับส่งอาหาร ตึก {building} • ไม่ต้องติดต่อลูกค้า • ${BASKET}`, ["phone", "building"]],
	call: ["Call on arrival", "Used when staff pick Call on the Dispatch screen.", "ถึงแล้วโทรหา {phone} ตึก {building}", ["phone", "building"]],
	pickupHeading: ["Before pickup", "The line before the pickup directions.", "ตอนรับของ:", []],
	deliverHeading: ["Before handover", "The line before how to hand it over.", "ตอนส่งของ:", []],
};

export const dispatchText = (key, texts) => (texts?.[key]?.trim() ? texts[key].trim() : DISPATCH_FIELDS[key][2]);

export const dispatchBlanksWrong = (key, value) => {
	const allowed = DISPATCH_FIELDS[key][3];
	return [...new Set([...value.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]).filter((b) => !allowed.includes(b)))];
};

// Fills {blanks}; an empty one drops itself and the word before it ("ตึก {building}" with no building).
export const fillDispatch = (value, values) =>
	value
		.replace(/(\S+ +)?\{([a-z_]+)\}/g, (all, before = "", name) => (values[name]?.trim() ? `${before}${values[name].trim()}` : ""))
		.replace(/ {2,}/g, " ")
		.trim();

// deliver: the drop-off / call instruction as staff left it.
export const riderMessage = (deliver, texts) =>
	`${dispatchText("pickupHeading", texts)}\n${dispatchText("pickup", texts)}\n\n${dispatchText("deliverHeading", texts)}\n${(deliver || "").trim()}`;

// The delivery half, as the Dispatch screen builds it: "drop" (leave at the food pickup point) or
// "call" (call the customer on arrival; needs a phone).
export const dispatchInstruction = (mode, phone, building, texts) => {
	const tel = phone?.trim() || "";
	const key = mode === "call" ? "call" : tel ? "drop_phone" : "drop_nophone";
	return fillDispatch(dispatchText(key, texts), { phone: tel || (mode === "call" ? "ลูกค้า" : ""), building: building || "" });
};
