// Order request tiles: the colour says whose move it is (approved mockup, 2026-12-22).
const TONE = { approval_wait: "act", slip_wait: "slip", pay_wait: "wait" };
const DONE = { customer: "Cancelled by customer", Pillow: "Cancelled: no answer in time" };

export const minutesIn = (r, now) => (r.stage_at ? Math.max(0, Math.floor((now - Date.parse(r.stage_at)) / 60_000)) : 0);

export function tileOf(r, now = new Date()) {
	const minutes = minutesIn(r, now);
	const tone = TONE[r.status] ?? "done";
	const badge =
		r.status === "approval_wait"
			? "To approve"
			: r.status === "slip_wait"
				? "Slip to check"
				: r.status === "pay_wait"
					? `Paying · ${Math.max(0, 30 - minutes)}m`
					: r.status === "expired"
						? "Expired"
						: (DONE[r.cancelled_by] ?? "Cancelled");
	const reminded = !!r.reminded_at && !!r.stage_at && Date.parse(r.reminded_at) > Date.parse(r.stage_at);
	return { tone, badge, minutes, reminded };
}

// The menu badge: requests waiting on an admin.
export const needsAdmin = (list) => list.filter((r) => r.status === "approval_wait" || r.status === "slip_wait").length;

export const initials = (name) =>
	(name ?? "?")
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((w) => w[0])
		.join("")
		.toUpperCase() || "?";
export const placeOf = (r) => (r.fulfilment === "pickup" ? "Pickup" : r.address || "Delivery");
export const stockPending = (r) => (r.asks ?? []).some((a) => a.answer === null);
