const DIGITS = ["သုည", "တစ်", "နှစ်", "သုံး", "လေး", "ငါး", "ခြောက်", "ခုနစ်", "ရှစ်", "ကိုး"];
// [value, unit, creaky form used when a smaller unit follows]
const UNITS = [
	[1e6, "သန်း", "သန်း"],
	[1e5, "သိန်း", "သိန်း"],
	[1e4, "သောင်း", "သောင်း"],
	[1e3, "ထောင်", "ထောင့်"],
	[100, "ရာ", "ရာ့"],
	[10, "ဆယ်", "ဆယ့်"],
];

const words = (n) => {
	if (n >= 1e7) return `${words(Math.floor(n / 1e6))}သန်း${n % 1e6 ? words(n % 1e6) : ""}`;
	let out = "";
	for (const [v, unit, creaky] of UNITS) {
		const d = Math.floor(n / v);
		if (!d) continue;
		n %= v;
		out += DIGITS[d] + (n ? creaky : unit);
	}
	return out + (n ? DIGITS[n] : "");
};

// A whole-baht amount in Burmese words, for the payslip ("… ဘတ်တိတိ" = "… baht only").
export const bahtInBurmese = (amount) => {
	const n = Math.round(Math.abs(Number(amount) || 0));
	return n ? `${words(n)} ဘတ်တိတိ` : "သုည ဘတ်";
};
