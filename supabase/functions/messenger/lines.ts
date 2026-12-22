// Every line the code writes to a customer or to Telegram, in Burmese and English.
// Gemini never writes these: amounts, hours, links and statuses come from the database through here.
// Burmese lines marked "real" are the admins' own (2026-12-21 study); "draft" ones wait for Damian's OK.
export type Lang = "my" | "en";
type Part = "day" | "night";

const my = {
	checkingStock: "ခဏလေးနော် ရှိမရှိ စစ်ပေးပါမယ်ရှင့်", // real
	checkingFee: "ခဏလေးနော် ပို့ခ ကြည့်ပေးပါမယ်ရှင့်", // real
	pay: "ဟုတ်ကဲ့ Order လေးစစ်ကြည့်ပြီးမှန်ရင်လွှဲလို့ရပါပြီ\n\nလွှဲပြီးရင် slip လေးပို့ပေးပါရှင့်🙏🏼\nPayment Slip လေး confirm ဖြစ်မှ order တင်ပေးတာမို့လို့ပါရှင့်🙏🏼", // real
	slip: "Slip လေး ရပါပြီရှင့် ခဏလေး စစ်ပေးပါမယ်", // real
	waiting: "ခဏလေးနော်ရှင့်", // real
	// Draft copy, Damian may reword; never an amount.
	wrongAmount: "Slip ထဲက ငွေပမာဏ order နဲ့ မကိုက်ညီလို့ပါရှင့်\nဆိုင်ကနေ ခဏနေ ပြန်ဆက်သွယ်ပေးပါမယ်ရှင့်",
	addressChanged: "လိပ်စာပြောင်းထားတာလားရှင့်", // a bound customer gave another place (Damian, 2026-12-21)
	addressKeep: "ဟုတ်ကဲ့ ပြောင်းပြီ",
	addressOnce: "ဒီတစ်ခါပဲ",
	eta: "မိနစ် 30 လောက်ကြာပါမယ်ရှင့်", // "how long?" is always this (Damian, 2026-12-21)
	handover: "ခဏလေးနော် ပြန်ဖြေပေးပါမယ်ရှင့်", // real
	cancelled: "ဟုတ်ကဲ့ order လေး ဖျက်လိုက်ပါပြီရှင့်",
	cancelNoReason: "ဆောရီးပါ ဒီ order ကို အခုလက်ခံပေးလို့ မရသေးပါဘူးရှင့်", // draft
	cancelledByShop: "ဆောရီးပါ ဒီ order ကို ဖျက်လိုက်ရပါတယ်ရှင့်", // draft
	delivered: "ပို့ခဲ့ပါပြီရှင့်", // real
	thanks: "ကျေးဇူးပါရှင့် အရသာအဆင်မပြေတာ လိုအပ်တာရှိရင် ပြောပေးပါအုံးရှင့် 🙏🏼", // real
	needItems: "ဟုတ်ကဲ့ပါရှင့်၊ ဘာသုံးဆောင်မလဲရှင့်", // real
	needFulfilment: "ပို့ပေးရမလား ဆိုင်မှာ လာယူမလားရှင့်",
	needAddress: "ဘယ်ကိုပို့ပေးရမလဲရှင့်", // real
	hours: "ဆိုင်ဖွင့်ချိန် မနက် 9:30AM မှ ည 10:00PM အထိပါရှင့်\nအော်ဒါကို ည 9:30PM အထိ လက်ခံပါတယ်ရှင့်\nSunday တိုင်း ဆိုင်ပိတ်ပါတယ်", // real, shortened; last-orders line: draft (Damian, 2026-12-20)
	codNo: "Deli ကို bolt နဲ့ ပို့ပေးပါတယ်ရှင့် COD မရသေးပါဘူးရှင့်", // real
	codNote: "ဟုတ်ကဲ့ COD နဲ့ တင်ပေးပါမယ်ရှင့်", // draft
	voiceNote: "မင်္ဂလာပါရှင့် ကျွန်မက Shal Phyoke မှာ order လက်ခံပေးနေတဲ့ AI Pillow ပါ အသံကို လူတွေလို နားမထောင်နိုင်လို့ တောင်းပန်ပါတယ်ရှင့် စာလေးနဲ့ ရိုက်ပေးပါနော်", // draft (Damian's content)
	whoAmI: "ကျွန်မက Shal Phyoke ရဲ့ AI assistant Pillow ပါရှင့် လိုအပ်တာ ပြောပေးပါနော်", // draft
	feedbackAsk: "ကျွန်မက Shal Phyoke ရဲ့ AI assistant Pillow ပါရှင့် ဒီနေ့ order လေး အဆင်ပြေရဲ့လားရှင့်", // draft
	feedbackUp: "👍 အဆင်ပြေတယ်",
	feedbackDown: "👎 အဆင်မပြေဘူး",
	feedbackThanks: "ကျေးဇူးပါရှင့် 🙏🏼", // real
	noted: "ဟုတ်ကဲ့ရှင့်", // a note after paying, passed to admins (Damian, 2026-12-21)
	// Right after the summary, before any way to pay (Damian's words, 2026-12-21).
	aiNote: "အခု order လက်ခံပေးနေတဲ့ တာက Shal Phyoke ရဲ့ AI assistant, Pillow ဖြစ်ပါတယ်ရှင့်\n\nPillow က AI ဖြစ်လို့ မှားနိုင်ပါတယ်ရှင့်\nငွေမလွှဲခင် order လေးပြန်စစ်ပေးပါရှင်",
	// The order page (all draft, 2026-12-21 plan).
	pageFirst: "မင်္ဂလာပါရှင့် ဒီမှာ မီနူးကြည့်ပြီး မှာလို့ရပါတယ်ရှင့်", // draft
	pageSecond: "မီနူးကနေ မှာရင် ပိုမြန်ပါတယ်ရှင့် နှိပ်ပြီး မှာပေးပါရှင့်", // draft
	pageButton: "မီနူးကြည့်ပြီး မှာမယ်", // draft, Messenger cuts button titles at 20
	kpayPage: "KPay နဲ့ ဆက်လုပ်ပေးပါမယ်ရှင့် admin က ဒီမှာ ပြန်ဖြေပေးပါမယ်ရှင့်", // draft
	pageTimeout: "ခဏစောင့်ပေးပါရှင့် admin က ဒီမှာ ဆက်ကူညီပေးပါမယ်ရှင့်", // draft
	approved: "Order အတည်ပြုပြီးပါပြီ၊ App မှာ ငွေလွှဲ slip လေးတင်ပေးပါ", // Damian, 2026-12-23
	payRemind: "Order လေး ငွေလွှဲဖို့ စောင့်နေပါတယ်၊ App မှာ slip လေးတင်ပေးပါ", // draft: the shop's Remind on Order requests
	notServing: "အခု order လက်မခံနိုင်လို့ တောင်းပန်ပါတယ်", // draft (approved mockup)
	payExpired: "မိနစ် ၃၀ အတွင်း ငွေမရောက်လို့ order ပျက်သွားပါပြီ", // draft
};

const en: typeof my = {
	checkingStock: "One moment, let me check it's available",
	checkingFee: "One moment, let me check the delivery fee",
	pay: "Please check your order, and if it's right you can pay now\n\nSend us the slip once you've paid 🙏🏼\nWe place the order once the slip is confirmed 🙏🏼",
	slip: "Got your slip, one moment while we check it",
	waiting: "One moment please",
	eta: "မိနစ် 30 လောက်ကြာပါမယ်ရှင့်",
	wrongAmount: "Slip ထဲက ငွေပမာဏ order နဲ့ မကိုက်ညီလို့ပါရှင့်\nဆိုင်ကနေ ခဏနေ ပြန်ဆက်သွယ်ပေးပါမယ်ရှင့်",
	addressChanged: "လိပ်စာပြောင်းထားတာလားရှင့်",
	addressKeep: "ဟုတ်ကဲ့ ပြောင်းပြီ",
	addressOnce: "ဒီတစ်ခါပဲ",
	handover: "One moment, we'll get back to you",
	cancelled: "Okay, your order is cancelled",
	cancelNoReason: "Sorry we are unable to accept this order at the moment",
	cancelledByShop: "Sorry, we had to cancel this order",
	delivered: "Your order has been delivered",
	thanks: "Thank you! If anything about the taste wasn't right, please let us know 🙏🏼",
	needItems: "Sure, what would you like to order?",
	needFulfilment: "Shall we deliver it, or will you pick it up at the shop?",
	needAddress: "Where should we deliver it?",
	hours: "We're open 9:30 AM to 10:00 PM, last orders 9:30 PM\nClosed every Sunday",
	codNo: "We deliver with Bolt, so cash on delivery isn't available yet",
	codNote: "Okay, we'll place it as cash on delivery",
	voiceNote: "Hello! I'm Pillow, Shal Phyoke's AI assistant taking orders. Sorry, I can't listen to voice messages like a person can. Could you type it for me?",
	whoAmI: "I'm Pillow, Shal Phyoke's AI assistant. How can I help?",
	feedbackAsk: "I'm Pillow, Shal Phyoke's AI assistant. Did your order go smoothly today?",
	feedbackUp: "👍 Yes",
	feedbackDown: "👎 Not really",
	feedbackThanks: "Thank you! 🙏🏼",
	aiNote: "အခု order လက်ခံပေးနေတဲ့ တာက Shal Phyoke ရဲ့ AI assistant, Pillow ဖြစ်ပါတယ်ရှင့်\n\nPillow က AI ဖြစ်လို့ မှားနိုင်ပါတယ်ရှင့်\nငွေမလွှဲခင် order လေးပြန်စစ်ပေးပါရှင်",
	noted: "ဟုတ်ကဲ့ရှင့်",
	pageFirst: "Hello! You can see the menu and order here",
	pageSecond: "Ordering from the menu is faster, tap to order",
	pageButton: "See the menu",
	kpayPage: "We'll go on with KPay, an admin will reply here",
	pageTimeout: "Please wait a moment, an admin will help you here",
	approved: "Your order is approved, please pay on the page",
	payRemind: "Your order is waiting for payment, please send the slip on the page",
	notServing: "Sorry we are not able to serve now",
	payExpired: "The order expired because payment didn't arrive in 30 minutes",
};

export const SAY = { my, en };

// The link goes as its own message after this one (Damian, 2026-12-23), so Messenger shows it as a link card.
export const placed = (lang: Lang) =>
	lang === "en"
		? "Your order is placed\nWe deliver within 30 minutes 🙏🏼\n\nYou can follow it with the link below"
		: "Order လေးတင်ထားပါပြီ\nမိနစ် ၃၀ အတွင်းအမြန်ဆုံးပို့ပေးပါတယ် 🙏🏼\n\nအော်ဒါအခြေအနေလေးကို အောက်က link မှာစောင့်ကြည့်လို့ရပါတယ်"; // real, last line draft

export const priceText = (lang: Lang, items: { name: string; english?: string | null; price: number }[]) =>
	items.map((i) => (lang === "en" ? `${i.english || i.name} is ฿${i.price}` : `${i.name} ${i.price} ပါရှင့်`)).join("\n");

export const feeText = (lang: Lang, place: string, fee: number) =>
	lang === "en" ? `Delivery to ${place} is ฿${fee}` : `${place} ကို ပို့ခ ${fee} ပါရှင့်`; // draft

export const menuLinkText = (lang: Lang, part: Part, link: string) =>
	lang === "en"
		? `Here's our ${part === "day" ? "day menu (9:30 AM to 6 PM)" : "night menu (6 PM to 9:30 PM)"}\n${link}`
		: `${part === "day" ? "မနက် 9:30 ကနေ ညနေ ၆:၀၀ နာရီအထိရတဲ့" : "ညနေ ၆:၀၀ ကနေ ည 9:30 အထိရတဲ့"} Menu လေးပါ\n${link}`; // day real, night draft

// part = the part of the day the dish belongs to.
export const notNowText = (lang: Lang, dish: string, part: Part) =>
	lang === "en"
		? `${dish} is only available ${part === "day" ? "until 6 PM" : "from 6 PM"}`
		: part === "day"
			? `${dish}က ညနေ ၆ အထိပဲ ရတာပါရှင့်` // real
			: `${dish}က ညနေ ၆ နာရီကစပြီး ရတာပါရှင့်`; // draft

export function statusText(lang: Lang, status: string, trackLink: string, rideLink: string | null) {
	const e = lang === "en";
	if (status === "out_for_delivery") return `${e ? "It's on the way" : "လာပို့နေပါပြီရှင့်"}\n${rideLink || trackLink}`;
	if (status === "ready") return `${e ? "It's ready and about to go out" : "ပြင်ဆင်ပြီးပါပြီ ပို့ပေးပါတော့မယ်ရှင့်"}\n${trackLink}`;
	if (status === "completed") return SAY[lang].delivered;
	return `${e ? "We're cooking it now, it won't be long" : "ချက်ပေးနေပါပြီရှင့် ခဏလေးစောင့်ပေးပါနော်"}\n${trackLink}`; // drafts
}

// Telegram notes (Admins / Staff).
const who = (name: string | null) => name || "A Messenger customer";
export const exchangeNote = (name: string | null) => `${who(name)} ဘတ်လာလဲနေပါတယ်`; // Damian
export const handoverNote = (reason: string, name: string | null, text: string, order?: string | null) =>
	`${reason === "cancel_paid" ? "💸 Refund needed: cancel after paying" : `Needs a person (${reason})`}${order ? ` · order ${order}` : ""}\n${who(name)} wrote: ${text}`;
export const addonNote = (orderNumber: string) => `[add-on] combine into #${orderNumber}`; // Damian
export const feedbackDownNote = (name: string | null, orderNumber: string) => `👎 ${who(name)} order #${orderNumber} အဆင်မပြေဘူးလို့ ပြောပါတယ်`;

// ---- Ways to pay (Settings › Pillow › Payment methods). The code copies the numbers; Gemini never writes them.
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
// KPay is paid in kyat: an admin sends the amount (Damian, 2026-12-20, option A).
export const wayText = (lang: "my" | "en", w: PayWay) => {
	const to = [w.bank, w.number].filter(Boolean).join(" ") + (w.name ? ` (${w.name})` : "");
	const line = lang === "en" ? `Please transfer to ${to}` : `${to} ကို လွှဲပေးပါရှင့်`;
	if (w.method !== "kpay") return line;
	return line + (lang === "en" ? "\nAn admin will send you the kyat amount 🙏🏼" : "\nကျပ်ငွေ ပမာဏကို admin က ပြောပေးပါမယ်ရှင့်");
};
export const kpayNote = (name: string | null) => `[KPay] ${name || "A Messenger customer"} is paying by KPay: send the MMK amount in the chat`;

// The add-on question, written by the code with the menu's prices (Damian, 2026-12-20). Draft wording.
export const addonText = (lang: "my" | "en", i: { name: string; english?: string | null; addons?: { name: string; price: number }[] }) => {
	const list = (i.addons ?? []).map((a) => `${a.name} +${lang === "en" ? "฿" : ""}${a.price}`);
	return lang === "en"
		? [`Anything to add to your ${i.english || i.name}?`, ...list, "No add-ons"].join("\n")
		: [`${i.name}မှာ ဘာထည့်ဦးမလဲရှင့်`, ...list, "ဘာမှမထည့်ပါဘူး"].join("\n");
};
