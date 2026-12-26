// The order page speaks one language at a time: Burmese by default, English from the globe (Damian, 2026-12-21).
// Burmese lines are drafts for Damian to reword; the ones he gave are marked.
import { useCallback, useState } from "react";

const my = {
	open_day: "ဖွင့်ထားပါတယ် · နေ့ Menu",
	open_night: "ဖွင့်ထားပါတယ် · ည Menu",
	closed_chip: "ဆိုင်ပိတ်ထားပါတယ်",
	stamps: "{n} / {of} stamps", // Damian
	stamps_sub: "฿{per} တိုင်း stamp 1 ခု",
	coupon_ready: "{v} လျှော့ coupon {n} ခု ရှိပါတယ်",
	popular: "လူကြိုက်များတာ",
	dishes: "{n} မျိုး",
	left: "{n} ပွဲ ကျန်",
	sold_out: "ဒီနေ့ ကုန်သွားပါပြီ",
	on_hold: "ခဏ ချန်ထားပါတယ်",
	out_wait: "ခဏ ကုန်နေပါတယ် · {n} မိနစ် ပိုစောင့်ရပါမယ်", // draft
	out_soon: "ခဏ ကုန်နေပါတယ် · မကြာခင် ရပါမယ်", // draft
	line_wait: "{n} မိနစ် ပိုစောင့်ရပါမယ်", // draft
	order_wait: "ဒီ order က {n} မိနစ်လောက် ပိုကြာပါမယ်", // draft
	change_cart: "မှာနေတုန်း ကုန်သွားတာရှိလို့ ခြင်းတောင်းကို ပြင်ပေးပါ", // draft
	continue: "ဆက်သွားမယ်", // Damian
	add: "ထည့်မယ်",
	extras: "အပိုထည့်စရာ", // draft
	includes: "Set ထဲမှာ ပါတာ", // draft
	add_ons_title: "ထပ်ထည့်စရာ",
	note_title: "မှတ်ချက်",
	pick_one: "တစ်မျိုး ရွေးပေးပါ",
	kinds: "{n} မျိုး", // draft
	from_price: "฿{p} မှစ", // draft
	addons_after: "ရွေးပြီးရင် ထပ်ထည့်စရာ ပြပါမယ်", // draft
	pick_curry: "ဟင်း ရွေးပေးပါ",
	sides_free: "အရံဟင်း {n} မျိုး အခမဲ့",
	pick_up_to: "{n} မျိုးအထိ ရွေးလို့ရပါတယ်",
	required: "ရွေးရန်",
	done: "ပြီးပြီ",
	of: "{n} မှာ {k}",
	optional: "မထည့်လည်းရ",
	each: "တစ်ခု +฿{p}",
	free: "အခမဲ့",
	for_kitchen: "မီးဖိုချောင်အတွက်",
	note_ph: "ဒီမှာ ရေးပါ…",
	close: "ပိတ်မယ်",
	back: "နောက်သို့",
	cart: "ခြင်းတောင်း",
	food: "အစားအသောက်",
	delivery: "ပို့ခ",
	next_step: "နောက်အဆင့်မှာ",
	discount: "Coupon လျှော့ငွေ",
	total: "စုစုပေါင်း",
	gone: "{names} ကုန်သွားပါပြီ ဖယ်ပြီး ဆက်သွားလို့ရပါတယ်",
	over: "{name} က {n} ပွဲပဲ ကျန်ပါတော့တယ်",
	set_to: "{n} ပွဲ ပြောင်းမယ်",
	remove: "ဖယ်မယ်",
	less: "တစ်ခု လျှော့မယ်", // draft
	more: "တစ်ခု ထပ်ထည့်မယ်", // draft
	empty_cart: "ခြင်းတောင်းထဲ ဘာမှ မရှိသေးပါ",
	use_coupon: "{v} လျှော့ coupon သုံးမယ်",
	coupon_on: "Coupon သုံးထားပါတယ်",
	where: "ပို့ပေးရမလား လာယူမလား",
	deliver: "ပို့ပေးပါ",
	pickup: "လာယူမယ်",
	saved: "နောက်ဆုံးသုံးခဲ့တဲ့ လိပ်စာ", // draft
	fill_once: "လိပ်စာ မပြောင်းသရွေ့ နောက်တစ်ခါ ဒီအကွက်တွေ ထပ်ဖြည့်စရာ မလိုတော့ပါဘူး", // draft
	resend_delivery: "ပို့ရမယ့် အချက်အလက်", // draft
	resend_pickup: "လာယူမယ့် အချက်အလက်", // draft
	resend_pick: "ဆိုင်မှာ လာယူမယ်", // draft
	resend_address: "လိပ်စာ", // draft
	until: "{d} အထိ", // draft
	nearby: "အနီးနားက နေရာများ",
	new_place: "တခြားနေရာ", // draft
	other_desc: "Bolt / Grab နဲ့ ပို့ပေးမယ် · ပို့ခ ဆိုင်က တွက်ပေးမယ်", // draft
	nearby_fold: "{n} နေရာ · {fee} ကစ", // draft
	address_lbl: "အဆောက်အအုံ / လိပ်စာ", // draft
	address_ph: "အဆောက်အအုံ နာမည် ဒါမှမဟုတ် လိပ်စာ", // draft
	which_building: "ဘယ်အဆောင်လဲ", // draft
	building_need: "အဆောင် တစ်ခု ရွေးပေးပါ", // draft
	place_need: "ပို့ရမယ့် နေရာ ရွေးပေးပါ", // draft
	phone: "ဖုန်းနံပါတ်",
	phone_ph: "08x xxx xxxx",
	phone_need: "ဖုန်းနံပါတ် ထည့်ပေးပါ",
	name: "နာမည်", // draft
	name_ph: "Messenger ကနာမည်နဲ့တူရပါမယ်",
	name_need: "နာမည် ထည့်ပေးပါ", // draft
	name_edit: "ပြင်မယ်", // draft
	name_edit_label: "နာမည် ပြင်မယ်", // draft
	name_keep: "Order တင်တဲ့အခါ ဒီနာမည်နဲ့ မှတ်ထားပါမယ်", // draft
	admin_fee: "ပို့ခ ဆိုင်က တွက်ပေးမယ်",
	pickup_note: "ဆိုင်မှာ လာယူရင် ပို့ခ မရှိပါ",
	waiting_title: "Order လေးအတည်ပြုပေးနေပါတယ်", // Damian
	waiting_stock: "မှာထားတဲ့ menu တချို့ ကုန်နေလား စစ်ပေးနေပါတယ်", // Damian
	waiting_fee: "ပို့ခ တွက်ပေးနေပါတယ်",
	checked: "စစ်ပြီးပါပြီ",
	confirm_title: "ငွေလွှဲတာ စစ်ပေးနေပါတယ်",
	confirm_sub: "စစ်ပြီးတာနဲ့ order တင်ပေးပါမယ်",
	browse_while: "မီနူး ဆက်ကြည့်မယ်",
	checking_bar: "ငွေလွှဲတာ စစ်ပေးနေပါတယ် · ပြန်ကြည့်မယ်",
	remind: "ငွေလွှဲတာ စစ်ပေးဖို့ သတိပေးမယ်",
	reminded: "ဆိုင်ကို သတိပေးလိုက်ပါပြီ",
	remind_shop: "ဆိုင်ကို သတိပေးမယ်", // draft
	pay: "ငွေပေးချေရန်",
	pay_bank: "ဘဏ်",
	copy: "Copy",
	copied: "Copy ကူးပြီးပါပြီ",
	upload: "ငွေလွှဲပြေစာ တင်မယ်",
	uploading: "တင်နေပါတယ်…",
	upload_bad: "ဓာတ်ပုံ (JPG, PNG) ပဲ တင်လို့ရပါတယ် ထပ်ကြိုးစားပေးပါ",
	kpay: "KPay နဲ့ ပေးမယ်",
	kpay_sub: "Admin က Messenger မှာ ဆက်ကူညီပေးပါမယ်",
	check_first: "ငွေမလွှဲခင် အောက်က order လေးကို သေချာ ပြန်စစ်ပေးပါ", // Damian's warning
	request: "အထူးမှာချင်တာ ရှိပါသလား",
	usual: "အရင်က ရေးဖူးတာတွေ",
	anything: "တခြား ပြောချင်တာ",
	send: "Order တင်မယ်",
	placed: "Order တင်ပြီးပါပြီ",
	track: "Order ကို ကြည့်မယ်",
	we_value: "We Value You",
	how: "฿{per} တိုင်း stamp 1 ခု · {of} ခု ပြည့်ရင် {v} လျှော့ coupon",
	off: "{v}\nOFF",
	closed: "ဆိုင်ပိတ်ထားပါတယ်",
	closed_sub: "တနင်္လာ မှ စနေ မနက် 9:30 ဖွင့်ပါတယ်",
	paused: "အခု order ခဏ ရပ်ထားပါတယ်", // draft
	paused_at: "{t} မှာ ပြန်လက်ခံပါမယ်", // draft
	paused_soon: "ခဏနေရင် ပြန်လက်ခံပါမယ်", // draft
	see_menu: "မီနူး ကြည့်မယ်",
	// draft: the 2-order cap and the shop's cancel (Damian, 2026-12-21)
	first_waiting: "ပထမ order အတည်ပြုပြီးမှ ဆက်လို့ရပါမယ်",
	two_open: "ယခင် order ၂ ခု ရောက်ပြီးမှ မှာလို့ရပါမယ်",
	cancelled: "order ကို ဖျက်လိုက်ပါတယ်",
	cancel_none: "ဆောရီးပါ ဒီ order ကို အခုလက်ခံပေးလို့ မရသေးပါဘူး",
	back_menu: "မီနူးကို ပြန်သွားမယ်",
	request_order: "Order တင်မယ်", // draft
	add_request: "အထူးမှာချင်တာ ရေးမယ်", // draft
	send_request: "ပို့မယ်", // draft
	request_sent: "အထူးမှာထားတာ", // draft
	wait_menu: "Menu ကြည့်မယ်",
	waiting_bar: "Order အတည်ပြုပေးနေပါတယ် · ပြန်ကြည့်မယ်", // draft
	cancel_order: "Cancel", // Damian, 2026-12-22
	sure_cancel: "Order ကို cancel လုပ်မှာ သေချာလား", // draft
	keep_order: "မဖျက်တော့ဘူး", // draft
	ask_cancel: "စောင့်ရတာ ကြာနေလို့ တောင်းပန်ပါတယ်", // draft
	ask_cancel_sub: "Cancel လုပ်မလား၊ ၅ မိနစ် ထပ်စောင့်မလား ရွေးပေးပါ", // draft
	wait_more: "၅ မိနစ် ထပ်စောင့်မယ်", // draft
	pay_left_short: "{n} မိနစ် ကျန်", // draft
	lapsed: "မိနစ် ၃၀ အတွင်း ငွေမရောက်လို့ order ပျက်သွားပါပြီ", // draft
	lapsed_menu: "Menu ကို ပြန်သွားမယ်", // draft
	not_serving: "အခု order လက်မခံနိုင်လို့ တောင်းပန်ပါတယ်", // draft
	in_chat: "Admin က Messenger မှာ ဆက်ကူညီပေးပါမယ်",
	in_chat_sub: "ဒီစာမျက်နှာကို ပိတ်ပြီး Messenger ကို ပြန်သွားလို့ရပါတယ်",
	expired: "ဒီ link သက်တမ်းကုန်သွားပါပြီ",
	expired_sub: "Messenger မှာ စာတစ်ကြောင်း ပို့ရင် link အသစ် ပို့ပေးပါမယ်",
	error: "ချိတ်ဆက်လို့ မရသေးပါ ထပ်ကြိုးစားပေးပါ",
	slow: "ခဏလေးစောင့်ပြီးမှ ထပ်ကြိုးစားပေးပါ", // draft
	retry: "ပြန်ကြိုးစားမယ်",
	coupons: "Coupons",
	coupons_none: "Coupon မရှိသေးပါ stamp {left} ခု ထပ်စုရင် ရပါမယ်",
	coupon_card: "{v} လျှော့ coupon",
	stamp_card: "Your Stamp Card", // Damian
	stamp_full: "Stamp {n} ခု ပြည့်ပါပြီ", // draft
	fee_free: "FREE", // Damian
	coupon_rule: "Order တစ်ခုမှာ တစ်ခုပဲ သုံးလို့ရပါတယ် · ခြင်းတောင်းမှာ သုံးပါ",
	coupons_used: "သုံးပြီးသား {n} ခု",
	lang: "ဘာသာစကား",
	view_menu_only: "ဆိုင်ပိတ်ချိန်မို့ ကြည့်ရုံပဲ ရပါတယ်",
	// My orders (2026-12-23), drafts
	about_pillow: "Pillow အကြောင်း", // draft
	privacy: "ကိုယ်ရေးအချက်အလက် မူဝါဒ", // draft
	my_orders: "မှာခဲ့တဲ့ Order များ", // draft
	my_orders_n: "မှာခဲ့တဲ့ Order များ · လက်ရှိ {n} ခု", // draft
	ongoing: "လက်ရှိ Order များ", // draft
	past_orders: "ပြီးခဲ့တဲ့ Order များ", // draft
	my_orders_sub: "ဒီနေ့ဈေးနဲ့ ထပ်မှာလို့ရပါတယ်", // draft
	my_orders_closed: "ဆိုင်ဖွင့်ချိန်မှာ ထပ်မှာလို့ရပါမယ်", // draft
	more_dishes: "+ နောက်ထပ် {n} မျိုး", // draft
	order_again: "ထပ်မှာမယ်", // draft
	again_has: "ခြင်းတောင်းထဲမှာ {n} မျိုး ရှိနေပါတယ်", // draft
	again_which: "{num} ကို အစားထိုးမလား ပေါင်းထည့်မလား", // draft
	again_replace: "အသစ်နဲ့ အစားထိုးမယ်", // draft
	again_add: "ထပ်ပေါင်းထည့်မယ်", // draft
	again_left: "{names} ဒီနေ့ မရနိုင်လို့ ချန်ထားပါတယ်", // draft
	again_dropped: "{names} အပိုမရတော့လို့ ဖယ်ထားပါတယ်", // draft
	again_none: "ဒီ Order ထဲက ဟင်းတွေ ဒီနေ့ မရနိုင်ပါ", // draft
};

const en = {
	open_day: "Open · day menu",
	open_night: "Open · night menu",
	closed_chip: "Closed now",
	stamps: "{n} / {of} stamps",
	stamps_sub: "1 stamp for every ฿{per}",
	coupon_ready: "{n} × {v} off coupon ready",
	popular: "Popular",
	dishes: "{n} dishes",
	left: "{n} left",
	sold_out: "Sold out today",
	on_hold: "On hold for a moment",
	out_wait: "Temporarily out · adds about {n} min",
	out_soon: "Temporarily out · back soon",
	line_wait: "Adds about {n} min",
	order_wait: "This order takes about {n} min longer",
	change_cart: "Some food was just taken. Please change your cart.",
	continue: "Continue",
	add: "Add",
	extras: "Extras",
	includes: "Comes with",
	add_ons_title: "Add-ons",
	note_title: "Note",
	pick_one: "Choose one",
	kinds: "{n} kinds",
	from_price: "from ฿{p}",
	addons_after: "Add-ons show after a pick",
	pick_curry: "Choose your curry",
	sides_free: "{n} sides, free",
	pick_up_to: "Choose up to {n}",
	required: "Required",
	done: "Done",
	of: "{k} of {n}",
	optional: "Optional",
	each: "+฿{p} each",
	free: "Free",
	for_kitchen: "For the kitchen",
	note_ph: "Type here…",
	close: "Close",
	back: "Back",
	cart: "Cart",
	food: "Food",
	delivery: "Delivery",
	next_step: "next step",
	discount: "Coupon",
	total: "Total",
	gone: "{names} just sold out. Remove it to go on.",
	over: "Only {n} {name} left",
	set_to: "Make it {n}",
	remove: "Remove",
	less: "One less",
	more: "One more",
	empty_cart: "Your cart is empty",
	use_coupon: "Use a {v} off coupon",
	coupon_on: "Coupon applied",
	where: "Delivery or pickup",
	deliver: "Deliver",
	pickup: "Pick up",
	saved: "Latest Address",
	fill_once: "You won't need to fill these fields next time as long as the address doesn't change.",
	resend_delivery: "Delivery details",
	resend_pickup: "Pickup details",
	resend_pick: "Pick up at the shop",
	resend_address: "Address",
	until: "Until {d}",
	nearby: "Nearby · we deliver",
	new_place: "Other",
	other_desc: "Deliver with Bolt/Grab · we work out the fee",
	nearby_fold: "{n} places · from {fee}",
	address_lbl: "Building / Address",
	address_ph: "Building name or Address",
	which_building: "Which building?",
	building_need: "Choose a building",
	place_need: "Choose where to deliver",
	phone: "Phone",
	phone_ph: "08x xxx xxxx",
	phone_need: "Please add a phone number",
	name: "Name",
	name_ph: "Same name as on Messenger",
	name_need: "Please add a name",
	name_edit: "Edit",
	name_edit_label: "Edit name",
	name_keep: "We'll keep this name when the order goes in",
	admin_fee: "The shop sets the fee",
	pickup_note: "No delivery fee when you pick up",
	waiting_title: "Waiting for the shop to approve",
	waiting_stock: "Checking nothing you ordered has run out",
	waiting_fee: "Working out the delivery fee",
	checked: "Checked",
	confirm_title: "Checking your payment",
	confirm_sub: "We'll put the order in once it's confirmed",
	browse_while: "Keep browsing the menu",
	checking_bar: "Checking your payment · tap to see",
	remind: "Remind the shop to check",
	reminded: "We've reminded the shop",
	remind_shop: "Remind the shop",
	pay: "Pay",
	pay_bank: "Bank",
	copy: "Copy",
	copied: "Copied",
	upload: "Upload payment slip",
	uploading: "Uploading…",
	upload_bad: "Only photos (JPG, PNG) can be uploaded. Please try again.",
	kpay: "Pay with KPay",
	kpay_sub: "An admin will help you in Messenger",
	check_first: "Please check your order below before you transfer",
	request: "Is there any special request?",
	usual: "Your usual",
	anything: "Anything else",
	send: "Send order",
	placed: "Your order is in",
	track: "Track your order",
	we_value: "We Value You",
	how: "1 stamp for every ฿{per} · {of} stamps = {v} off",
	off: "{v}\nOFF",
	closed: "Closed now",
	closed_sub: "Opens 9:30 AM, Monday to Saturday",
	paused: "Not taking orders right now",
	paused_at: "Taking orders again at {t}",
	paused_soon: "Back soon",
	see_menu: "See the menu",
	first_waiting: "You can continue once your first order is confirmed",
	two_open: "You can order again once your 2 orders arrive",
	cancelled: "Your order was cancelled",
	cancel_none: "Sorry we are unable to accept this order at the moment",
	back_menu: "Back to menu",
	request_order: "Request order",
	add_request: "Add a special request",
	send_request: "Send",
	request_sent: "Your special request",
	wait_menu: "Browse the menu",
	waiting_bar: "Waiting for the shop to approve · tap to see",
	cancel_order: "Cancel",
	sure_cancel: "Cancel this order?",
	keep_order: "Keep it",
	ask_cancel: "Sorry, this is taking a while",
	ask_cancel_sub: "Cancel, or wait 5 more minutes?",
	wait_more: "Wait 5 more minutes",
	pay_left_short: "{n} min left",
	lapsed: "This order expired: no payment in 30 minutes",
	lapsed_menu: "Back to menu",
	not_serving: "Sorry we are not able to serve now",
	in_chat: "An admin will continue with you in Messenger",
	in_chat_sub: "You can close this page and go back to Messenger",
	expired: "This link has expired",
	expired_sub: "Send us a message in Messenger and we'll send a new one",
	error: "Couldn't connect. Please try again.",
	slow: "Too many tries. Please wait a little and try again.",
	retry: "Try again",
	coupons: "Coupons",
	coupons_none: "No coupons yet: {left} more stamps to go",
	coupon_card: "{v} off coupon",
	stamp_card: "Your Stamp Card",
	stamp_full: "{n} stamps collected",
	fee_free: "FREE",
	coupon_rule: "One per order · use it in the cart",
	coupons_used: "{n} used",
	lang: "Language",
	view_menu_only: "We're closed, so the menu is to look at only",
	about_pillow: "About Pillow",
	privacy: "Privacy Policy",
	my_orders: "My orders",
	my_orders_n: "My orders, {n} ongoing",
	ongoing: "Ongoing",
	past_orders: "Past orders",
	my_orders_sub: "Order any of them again at today's prices",
	my_orders_closed: "You can order again when we're open",
	more_dishes: "+ {n} more",
	order_again: "Order again",
	again_has: "Your cart has {n} dishes",
	again_which: "Replace them with {num}, or add it to them?",
	again_replace: "Replace",
	again_add: "Add to it",
	again_left: "Left out, not available today: {names}",
	again_dropped: "Add-ons no longer offered: {names}",
	again_none: "None of these dishes is available today",
};

export const STRINGS = { my, en };
export const LANGS = [
	{ id: "my", label: "မြန်မာ" },
	{ id: "en", label: "English" },
];

const KEY = "order:lang";
export function useLang() {
	const [lang, setLangState] = useState(() => {
		try {
			return localStorage.getItem(KEY) === "en" ? "en" : "my";
		} catch {
			return "my";
		}
	});
	const setLang = useCallback((l) => {
		setLangState(l);
		try {
			localStorage.setItem(KEY, l);
		} catch {
			/* private mode: this visit only */
		}
	}, []);
	const t = useCallback((k, vars = {}) => (STRINGS[lang][k] ?? k).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? ""), [lang]);
	return { lang, setLang, t };
}
