// Wobble's check-in messages to Admins, in plain words (docs/overhaul/mockups/2026-12-25-help-check-in.html).
// Pure: no Deno or network, so vitest tests it.
type Named = { name: string } | null;
export type CheckIn = {
	id: string;
	kind: "in" | "out";
	at: string;
	status: "waiting" | "ok" | "declined";
	added: boolean;
	at_shop: boolean | null;
	distance_m: number | null;
	other_phone: boolean;
	photo_path: string | null;
	decided_name: string | null;
	decided_at: string | null;
	person: Named;
	helper: Named;
	owner: Named;
};

const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const time = (at: string) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

const place = (c: CheckIn) => {
	if (c.added || c.other_phone) return null; // never asked
	if (c.at_shop) return "At the shop";
	if (c.distance_m == null) return "Location not shared";
	return c.distance_m < 1000 ? `About ${c.distance_m} m away` : `About ${Math.round(c.distance_m / 1000)} km away`;
};
const phone = (c: CheckIn) => {
	if (c.photo_path || c.helper) return `Helped by ${c.helper?.name ?? "a coworker"}`;
	if (c.added) return null; // the reasons are gone
	if (!c.other_phone) return "On their own phone";
	return c.owner ? `On ${c.owner.name}’s phone` : "On another phone";
};
const decision = (c: CheckIn) => c.status !== "waiting" && `${c.status === "declined" ? "Declined" : c.added ? "Time added" : "Approved"} by ${c.decided_name ?? "an admin"}${c.decided_at ? `, ${time(c.decided_at)}` : ""}`;

// lost: the photo couldn't be read, so nobody should approve from here.
export const checkInText = (c: CheckIn, lost = false) => {
	const done = decision(c);
	return [
		`<b>${esc(c.person?.name)} · Check ${c.kind} · ${time(c.at)}</b>`,
		...[phone(c), place(c), lost && !done && "The photo didn’t load. See it in Employees › Check-ins"].filter(Boolean).map(esc),
		...(done ? [`<b>${esc(done)}</b>`] : []),
	].join("\n");
};

export const approveButton = (id: string) => ({ text: "Approve", callback_data: `checkin:${id}` });

// The request an Approve tap is for. Only taps from the Admins group count.
export const approvedId = (tap: { data?: string; message?: { chat?: { id?: number | string } } } | undefined, adminChat: string | undefined) => {
	if (!adminChat || String(tap?.message?.chat?.id) !== adminChat) return null;
	return /^checkin:([0-9a-f-]{36})$/.exec(tap?.data ?? "")?.[1] ?? null;
};
