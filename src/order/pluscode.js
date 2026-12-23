// Plus codes (Open Location Code, an open standard): what staff paste into Bolt (Damian, 2026-12-23).
const DIGITS = "23456789CFGHJMPQRVWX";
const BANGKOK = [13.7563, 100.5018];

// The 10-digit code: a square of about 14 m.
export function plusCode(lat, lng) {
	let y = Math.floor(Math.round((Math.min(Math.max(lat, -90), 89.9999) + 90) * 8000 * 1e6) / 1e6);
	let x = Math.floor(Math.round((((((lng + 180) % 360) + 360) % 360) * 8000) * 1e6) / 1e6);
	let code = "";
	for (let i = 0; i < 5; i++) {
		code = DIGITS[y % 20] + DIGITS[x % 20] + code;
		y = Math.floor(y / 20);
		x = Math.floor(x / 20);
	}
	return `${code.slice(0, 8)}+${code.slice(8)}`;
}

// Near Bangkok the short form plus the city, as Bolt and Google Maps take it; farther out, the full code.
export const plusLabel = (lat, lng) =>
	Math.max(Math.abs(lat - BANGKOK[0]), Math.abs(lng - BANGKOK[1])) < 0.3 ? `${plusCode(lat, lng).slice(4)} Bangkok` : plusCode(lat, lng);
