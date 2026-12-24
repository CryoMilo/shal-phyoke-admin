// Staff check-in, the parts without a screen. The database decides who passes; staff are never told why not.

// One id per phone, for "one phone per account". Signing out keeps it.
const PHONE_KEY = "shop-phone-id";
export const phoneId = () => {
	try {
		const id = localStorage.getItem(PHONE_KEY) ?? crypto.randomUUID();
		localStorage.setItem(PHONE_KEY, id);
		return id;
	} catch {
		return crypto.randomUUID(); // storage blocked: a new id each time, so an admin approves
	}
};

// The phone's place, or null when it is refused, missing or too slow.
export const readPlace = () =>
	new Promise((resolve) => {
		if (!navigator.geolocation) return resolve(null);
		navigator.geolocation.getCurrentPosition(
			({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }),
			() => resolve(null),
			{ enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
		);
	});

// One check-in try: "scan" (open the camera), "ask" (an admin decides), "wrong_code" or "done".
// The place is read only when the server asks for it.
export const runCheckIn = async ({ kind, code, call, place = readPlace }) => {
	const first = await call({ kind, code });
	if (first !== "locate") return first;
	const spot = await place();
	const second = await call({ kind, code, ...(spot ?? { noLocation: true }) });
	return second === "locate" ? "ask" : second;
};

export const timeOf = (at) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

// Everyone's place on the Check-ins tab. Today also lists what is still open from earlier days.
export const groupDay = ({ date, today, employees, rows, off, waiting, missing }) => {
	const people = Object.fromEntries(employees.map((e) => [e.id, e]));
	const ok = (kind) => Object.fromEntries(rows.filter((r) => r.kind === kind && r.status === "ok").map((r) => [r.employee_id, r]));
	const ins = ok("in");
	const outs = ok("out");
	const isToday = date === today;
	const here = Object.values(ins)
		.map((r) => ({ person: people[r.employee_id], in: r, out: outs[r.employee_id] ?? null }))
		.filter((p) => p.person)
		.sort((a, b) => a.in.at.localeCompare(b.in.at));
	const away = Object.fromEntries(off.map((r) => [r.employee_id, r]));
	const rest = employees.filter((e) => e.is_active && !ins[e.id]);
	return {
		waiting: [
			...waiting.filter((r) => isToday || r.work_date === date).map((row) => ({ type: "ask", row, person: people[row.employee_id] })),
			...(isToday ? missing : []).map((row) => ({ type: "missing", row, person: people[row.employee_id] })),
		].filter((w) => w.person),
		in: here.filter((p) => !p.out),
		out: here.filter((p) => p.out),
		notIn: rest.filter((e) => !away[e.id]).map((person) => ({ person })),
		off: rest.filter((e) => away[e.id]).map((person) => ({ person, row: away[person.id] })),
	};
};

const away = (m) => (m < 1000 ? `About ${m} m away` : `About ${Math.round(m / 1000)} km away`);

// Why a request needs an admin, as [label, value] rows. people: { id: employee }.
export const factsOf = (row, people) => [
	["Asked", timeOf(row.at)],
	["Shop Wi-Fi", row.wifi_ok ? "Connected" : "Not connected"],
	...(!row.wifi_ok && !row.other_phone ? [["Location", row.distance_m == null ? "Not shared" : away(row.distance_m)]] : []),
	["Phone", !row.other_phone ? "Their own" : people[row.phone_owner] ? `${people[row.phone_owner].name}’s` : "Another phone"],
];

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const reported = (seenAt, now = new Date()) => {
	if (!seenAt) return "The laptop hasn’t reported yet";
	const min = Math.floor((now - new Date(seenAt)) / 60_000);
	if (min < 1) return "Laptop reported just now";
	if (min <= 10) return `Laptop reported ${count(min, "minute")} ago`;
	return `No report for ${min < 60 ? count(min, "minute") : min < 1440 ? count(Math.floor(min / 60), "hour") : count(Math.floor(min / 1440), "day")}`;
};
