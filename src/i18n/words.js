// [English, Burmese]. Burmese drafts: docs/overhaul/2026-12-29-buying-burmese.md. Pages move here one by one; so far the staff buying screens.
const items = (n) => `${n} item${n === 1 ? "" : "s"}`;
const all = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);
const allMy = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join("၊ ")} နဲ့ ${list.at(-1)}`);

export const WORDS = {
	back: ["Back", "ပြန်မယ်"],
	cancel: ["Cancel", "Cancel"],
	save: ["Save", "သိမ်းမယ်"],
	saved: ["Saved", "သိမ်းပြီးပြီ"],
	done: ["Done", "ပြီးပြီ"],
	search: ["Search", "ရှာရန်"],
	couldntLoad: ["Couldn't load this page", "ဖွင့်လို့မရဘူး"],
	checkConnection: ["Check the connection and try again.", "အင်တာနက် စစ်ပြီး ထပ်စမ်းကြည့်ပါ"],
	tryAgain: ["Try again", "ထပ်စမ်းမယ်"],
	myItems: ["My items", "ကိုယ့်ပစ္စည်းတွေ"],

	// To do: under the top bar on every page, and on My items
	thingsToDo: [({ n }) => `${n} things to do`, ({ n }) => `လုပ်စရာ ${n} ခုရှိတယ်`],
	first: [({ text }) => `First, ${text[0].toLowerCase()}${text.slice(1)}`, ({ text }) => text],
	firstCount: [({ vendor, by }) => `count for ${vendor}${by}`, ({ vendor, by }) => `${vendor} လက်ကျန်${by && `၊ ${by}`}`],
	toDo: ["To do", "လုပ်စရာ"],
	countFor: [({ vendor }) => `Count for ${vendor}`, ({ vendor }) => `${vendor} လက်ကျန်စစ်ရန်`],
	before: [({ day, time }) => `${day} before ${time}`, ({ day, time }) => `${day} ${time} မတိုင်ခင်`],
	now: ["Now", "အခု"],
	emergencyOrder: ["Emergency order", "အရေးပေါ်ဝယ်စရာ"],
	needAnything: [({ names }) => `${names.join(", ")} ran out. Do you need anything?`, ({ names }) => `${names.join("၊ ")} ကုန်နေပြီ၊ တခြားလိုတာရှိလား`],
	checkVendor: [({ vendor }) => `Check ${vendor}`, ({ vendor }) => `${vendor} ပစ္စည်း စစ်ရန်`],
	itIsHere: ["It's here now", "အခု ရောက်နေပြီ"],
	arrives: [({ day, time }) => `Arrives ${day}, ${time}`, ({ day, time }) => `${day} ${time} ရောက်မယ်`],
	offToday: [({ names }) => `${all(names)} ${names.length > 1 ? "are" : "is"} off today`, ({ names }) => `${allMy(names)} ဒီနေ့နားတယ်`],
	someHaveNobody: ["Some items have nobody", "တာဝန်ယူမယ့်သူ မရှိတဲ့ ပစ္စည်းတွေရှိတယ်"],
	needVolunteer: [({ n }) => `${items(n)} ${n === 1 ? "needs" : "need"} a volunteer`, ({ n }) => `ပစ္စည်း ${n} မျိုး ကူစစ်ပေးမယ့်သူ လိုတယ်`],

	// My items
	noItems: ["No items are yours yet", "ကိုယ့်ပစ္စည်း မရှိသေးဘူး"],
	lastCount: ["Last count", "နောက်ဆုံးလက်ကျန်"],
	notCounted: ["Not counted yet", "မစစ်ရသေးဘူး"],
	countedChange: ["Counted, change it", "စစ်ပြီးပြီ၊ ပြန်ပြင်မယ်"],
	ranOut: ["Something ran out", "ကုန်နေတာရှိတယ်"],
	volunteerForOthers: ["Volunteer for others", "တခြားသူကို ကူစစ်ပေးမယ်"],
	openEmergency: ["Open emergency order", "အရေးပေါ်ဝယ်စရာ ကြည့်မယ်"],
	openMyItems: ["Open My items", "ကိုယ့်ပစ္စည်းတွေ ကြည့်မယ်"],
	whatRanOut: ["What ran out?", "ဘာကုန်နေလဲ"],
	tickItems: ["Tick items", "ရွေးပါ"],
	sendItems: [({ n }) => `Send ${items(n)}`, ({ n }) => `${n} မျိုး ပို့မယ်`],
	everyonesItems: ["Show everyone's items", "အားလုံးရဲ့ပစ္စည်းတွေ ပြပါ"],
	noneFound: ["No emergency item found", "ရှာမတွေ့ဘူး"],

	// Counting
	whatIsLeft: ["What is left?", "ဘယ်လောက်ကျန်လဲ"],
	out: ["Out", "ကုန်"],
	low: ["Low", "နည်း"],
	have: ["Enough", "ရှိ"],
	left: [({ name }) => `${name} left`, ({ name }) => `${name} လက်ကျန်`],
	willBeBought: ["Will be bought", "ဝယ်မှာပါ"],
	buyAnyway: ["Buy anyway", "ဝယ်ပေးပါ"],
	buy: ["Buy", "ဝယ်ပေးပါ"],
	leftToCount: [({ n }) => `${n} left to count`, ({ n }) => `စစ်စရာ ${n} မျိုးကျန်သေးတယ်`],
	theirItems: [({ name }) => `${name}'s items`, ({ name }) => `${name} ရဲ့ပစ္စည်းတွေ`],
	nobodysItems: ["Items nobody has", "တာဝန်ယူမယ့်သူ မရှိတာ"],
	giveBack: ["Give back", "ပြန်ပေးမယ်"],
	nothingToCount: ["Nothing to count here", "စစ်စရာမရှိတော့ဘူး"],

	// Volunteering
	volunteerTitle: ["Volunteer", "ကူစစ်ပေးရန်"],
	volunteer: ["Volunteer", "ကူစစ်မယ်"],
	offTodayTitle: ["Off today", "ဒီနေ့နားတဲ့သူ"],
	workingToday: ["Working today", "ဒီနေ့ဆင်းတဲ့သူ"],
	countSome: [({ n, vendor }) => `Count ${n} for ${vendor}`, ({ n, vendor }) => `${vendor} လက်ကျန် ${n} မျိုး`],
	nobodyNeedsHelp: ["Nobody needs help now", "အခု ကူစရာမရှိဘူး"],

	// Arrivals
	comingDeliveries: ["Coming deliveries", "ရောက်လာမယ့်ပစ္စည်း"],
	arrivesWith: [({ when, n }) => `${when}. ${items(n)}`, ({ when, n }) => `${when}၊ ${n} မျိုး`],
	whatOrdered: ["Ordered", "မှာထားတာ"],
	nItems: [({ n }) => items(n), ({ n }) => `${n} မျိုး`],
	notOnTheWay: ["Not on the way any more", "ရောက်လာမယ့်ထဲမှာ မရှိတော့ဘူး"],
	tickWhatCame: ["Tick what came", "ရောက်တာကို အမှန်ခြစ်ပါ"],
	ordered: [({ n }) => `Ordered ${n}`, ({ n }) => `မှာထားတာ ${n}`],
	came: [({ name }) => `Came: ${name}`, ({ name }) => `${name} ရောက်တယ်`],
	changeAmount: [({ name }) => `Change amount of ${name}`, ({ name }) => `${name} အရေအတွက် ပြင်မယ်`],
	less: ["Less", "လျှော့"],
	more: ["More", "တိုး"],
	saveMissing: [({ n }) => `Save, ${n} didn't come`, ({ n }) => `သိမ်းမယ်၊ ${n} မျိုး မရောက်ဘူး`],
	nothingCame: ["Nothing came", "ဘာမှမရောက်ဘူး"],
	nothingCameSure: ["Nothing came?", "ဘာမှမရောက်တာ သေချာလား"],
	reportMissing: [({ n }) => `${items(n)} will be reported as missing`, ({ n }) => `${n} မျိုး မရောက်ဘူးလို့ အကြောင်းကြားမယ်`],
	yesNothing: ["Yes, nothing came", "ဟုတ်တယ်၊ မရောက်ဘူး"],
	nothingToCheck: ["Nothing to check here", "စစ်စရာမရှိတော့ဘူး"],

	// Emergency order
	emergency: ["Emergency", "အရေးပေါ်"],
	nothingForMe: ["Nothing for me", "ဘာမှမလိုဘူး"],
	needSomething: ["Add item", "လိုတာရှိတယ်"],
	addItem: ["Add item", "ပစ္စည်းထည့်မယ်"],
	whatNeeded: ["What do you need?", "ဘာလိုလဲ"],
	waitingFor: [({ names }) => `Waiting for ${all(names)}`, ({ names }) => `${allMy(names)} မဖြေရသေးဘူး`],
	answerForThem: ["Answer for them", "သူတို့အစား ဖြေပေးမယ်"],
	notAnswered: ["Not answered yet", "မဖြေရသေးတဲ့သူ"],
	nothing: ["Nothing", "မလိုဘူး"],
	nothingFor: [({ name }) => `Nothing for ${name}`, ({ name }) => `${name} မလိုဘူး`],
	nothingForAll: ["Nothing for all of them", "သူတို့အားလုံး မလိုဘူး"],
	noEmergency: ["No emergency order is open", "အရေးပေါ်ဝယ်စရာ မရှိဘူး"],
};

export const NAMES = {
	"My items": "ကိုယ့်ပစ္စည်းတွေ",
	Freezer: "အခဲခန်း",
	Fridge: "ရေခဲသေတ္တာ",
	"Dry shelf": "ကုန်ခြောက်စင်",
	Spices: "ဟင်းခတ်ပစ္စည်း",
	Packing: "ပါဆယ်ပစ္စည်း",
	Cleaning: "သန့်ရှင်းရေးသုံး",
	Front: "ဆိုင်ရှေ့",
	Drinks: "အအေး",
	Other: "တခြား",
	Nobody: "တာဝန်ယူမယ့်သူ မရှိဘူး",
};

export const ERRORS = {
	"Someone else is doing this item. Reload the page": "ဒါကို တခြားသူ စစ်နေပြီ",
	"Someone else is checking this. Reload the page": "ဒါကို တခြားသူ စစ်နေပြီ",
	"Someone already did these": "တခြားသူ စစ်ပြီးသွားပြီ",
	"Already checked": "စစ်ပြီးသွားပြီ",
	"Already ordered": "မှာပြီးသွားပြီ",
};
