// Every line Pillow writes to a customer or to Telegram. Pillow is not an AI (Damian, 2026-12-24): customers
// order in the Order App and Pillow keeps them posted. Burmese only; "draft" lines wait for Damian's OK.
export type Lang = "my";

const my = {
	pageFirst: "မင်္ဂလာပါရှင့် ဒီမှာ မီနူးကြည့်ပြီး မှာလို့ရပါတယ်ရှင့်",
	pageSecond: "မီနူးကနေ မှာရင် ပိုမြန်ပါတယ်ရှင့် နှိပ်ပြီး မှာပေးပါရှင့်",
	pageButton: "မီနူးကြည့်ပြီး မှာမယ်",
	kpayPage: "KPay နဲ့ ဆက်လုပ်ပေးပါမယ်ရှင့် admin က ဒီမှာ ပြန်ဖြေပေးပါမယ်ရှင့်",
	approved: "Order အတည်ပြုပြီးပါပြီ၊ App မှာ ငွေလွှဲ slip လေးတင်ပေးပါ",
	payRemind: "Order လေး ငွေလွှဲဖို့ စောင့်နေပါတယ်၊ App မှာ slip လေးတင်ပေးပါ",
	notServing: "အခု order လက်မခံနိုင်လို့ တောင်းပန်ပါတယ်",
	payExpired: "မိနစ် ၃၀ အတွင်း ငွေမရောက်လို့ order ပျက်သွားပါပြီ",
	cancelledByShop: "ဆောရီးပါ ဒီ order ကို ဖျက်လိုက်ရပါတယ်ရှင့်",
	cancelNoReason: "ဆောရီးပါ ဒီ order ကို အခုလက်ခံပေးလို့ မရသေးပါဘူးရှင့်",
	delivered: "ပို့ခဲ့ပါပြီရှင့်",
	thanks: "ကျေးဇူးပါရှင့် အရသာအဆင်မပြေတာ လိုအပ်တာရှိရင် ပြောပေးပါအုံးရှင့် 🙏🏼",
	feedbackUp: "👍 အဆင်ပြေတယ်",
	feedbackDown: "👎 အဆင်မပြေဘူး",
	feedbackThanks: "ကျေးဇူးပါရှင့် 🙏🏼",
	handover: "ခဏလေးနော် ပြန်ဖြေပေးပါမယ်ရှင့်",
	// Order status (Damian's words, 2026-12-24).
	ready: "လာယူလို့ရပါပြီ",
	outForDelivery: "လာပို့နေပါပြီရှင့်",
	feedbackAsk: "ကျွန်မက Shal Phyoke ရဲ့ Automated Order Taking Assistant Pillow ပါ ဒီနေ့ order လေး အဆင်ပြေရဲ့လား", // draft
	feedbackDownReply: "ကျေးဇူးပါရှင့် 🙏🏼 အဆင်ပြေရင် အကြံပြုချက်လေး ရေးပေးသွားပါဦးရှင့်", // Damian
};

export const SAY = { my };

// The link goes as its own message after this one (Damian, 2026-12-23), so Messenger shows it as a link card.
export const placed = (_lang?: Lang) =>
	"Order လေးတင်ထားပါပြီ\nမိနစ် ၃၀ အတွင်းအမြန်ဆုံးပို့ပေးပါတယ် 🙏🏼\n\nအော်ဒါအခြေအနေလေးကို အောက်က link မှာစောင့်ကြည့်လို့ရပါတယ်"; // real, last line draft

// Telegram notes.
const who = (name: string | null) => name || "A Messenger customer";
export const addonNote = (orderNumber: string) => `[add-on] combine into #${orderNumber}`; // Damian
export const feedbackDownNote = (name: string | null, orderNumber: string) => `👎 ${who(name)} order #${orderNumber} အဆင်မပြေဘူးလို့ ပြောပါတယ်`;

export type PayWay = {
	method: "promptpay" | "truemoney" | "kpay";
	kind: "qr" | "account" | "phone";
	bank: string | null;
	name: string | null;
	number: string | null;
	image_path: string | null;
	is_default: boolean;
	enabled: boolean;
};
// The payment-method preview on Settings › Pillow (the Order App shows the same accounts).
export const wayText = (lang: "my" | "en", w: PayWay) => {
	const to = [w.bank, w.number].filter(Boolean).join(" ") + (w.name ? ` (${w.name})` : "");
	const line = lang === "en" ? `Please transfer to ${to}` : `${to} ကို လွှဲပေးပါရှင့်`;
	if (w.method !== "kpay") return line;
	return line + (lang === "en" ? "\nAn admin will send you the kyat amount 🙏🏼" : "\nကျပ်ငွေ ပမာဏကို admin က ပြောပေးပါမယ်ရှင့်");
};
export const kpayNote = (name: string | null) => `[KPay] ${name || "A Messenger customer"} is paying by KPay: send the MMK amount in the chat`;
