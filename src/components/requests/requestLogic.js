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

// The counts app orders wait for, one per item: an answer counts for every order that needs it.
// safe: dishes at their safe number (Safe to sell first); one an app order also asks about is that order's card.
export const asksByItem = (drafts, safe = []) => {
	const by = new Map();
	for (const d of drafts)
		for (const a of d.asks) {
			const key = `${a.kind}:${a.source_id}`;
			const row = by.get(key) ?? { key, name: a.name, draft: d.id, index: a.index, since: d.count_at, needs: [], used: [] };
			row.needs.push(a.need);
			row.used.push(...(a.used ?? []));
			by.set(key, row);
		}
	for (const s of safe) {
		const key = `${s.kind}:${s.source_id}`;
		by.set(key, { ...(by.get(key) ?? { key, name: s.name, since: s.since, needs: [], used: [] }), safe: s });
	}
	return [...by.values()];
};

// The time is up and nobody has counted the new batch yet.
export const isReady = (item, now) => item.state === "cooking" && Date.parse(item.until) <= now;

const clockOf = (ms) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
const SLIP = { promptpay: "PromptPay", truemoney: "TrueMoney" };

// One card on the Order requests page (approved mockup B1, 2026-12-23): its section, stage, check chips and buttons.
export function cardOf(r, now = new Date()) {
	const t = tileOf(r, now);
	const at = now.getTime();
	const section = r.status === "approval_wait" || r.status === "slip_wait" ? "move" : r.status === "pay_wait" ? "customer" : "ended";
	const when = `${t.minutes}m ago${t.reminded ? " · reminded" : ""}`;
	const stage = r.status === "pay_wait" ? `Paying · ${Math.max(0, 30 - t.minutes)}m left` : t.badge;
	const chips = [];
	let primary = null;
	let secondary = "Open";
	if (r.status === "approval_wait") {
		const pending = stockPending(r);
		chips.push(
			pending
				? { icon: "count", text: `Counting${r.count_at ? ` ${clockOf(at - Date.parse(r.count_at))}` : ""}`, tone: "" }
				: { icon: "count", text: "Stock", tone: "ok" }
		);
		const feeMissing = r.fulfilment === "delivery" && r.fee_done !== true;
		if (r.fulfilment === "delivery") chips.push(feeMissing ? { icon: "bike", text: "Fee needed", tone: "need" } : { icon: "bike", text: `Fee ฿${Number(r.fee ?? 0)}`, tone: "ok" });
		primary = feeMissing ? { label: "Set fee", open: true } : { label: "Approve", route: "approve", off: pending };
	} else if (r.status === "slip_wait") {
		chips.push({ icon: "slip", text: `${SLIP[r.pay] ?? "Payment"} slip in`, tone: "ok" });
		secondary = "View slip";
		primary = { label: "Paid", route: "paid" };
	} else if (r.status === "pay_wait") {
		primary = r.nudged_at ? { label: "Reminded", route: "remind", off: true } : { label: "Remind", route: "remind", off: false };
	}
	return { section, tone: t.tone, when, stage, chips, primary, secondary };
}
