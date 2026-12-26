// What a set can sell (Damian, 2026-12-27), for the POS and the Order App. Every part must be filled: a fixed dish that is
// out ends the set, a choice that is out does not while enough others are left.
// steps: [{ min, options: [{ off, left, cook_until, out }] }]; left null: not counted, or cooking.
// Gives what a dish has: left (null: no limit), cook_until, and out "soon" (cooked again) or "today".
// shortcut: two parts using one shared item are each checked alone; the server adds them up at Continue.
export function setStock(steps) {
	let left = Infinity;
	let out = null;
	let cook = "";
	for (const { min, options } of steps) {
		if (!min) continue;
		const ok = options.filter((o) => !o.off && o.left !== 0);
		if (ok.length < min) {
			const back = options.filter((o) => !o.off && o.left === 0 && o.out === "soon").length;
			if (out !== "today") out = ok.length + back >= min ? "soon" : "today";
			continue;
		}
		left = Math.min(left, Math.floor(ok.reduce((n, o) => n + (o.left ?? Infinity), 0) / min));
		// The part is ready when its quickest choices are, the set when its slowest part is.
		const wait = ok.map((o) => o.cook_until ?? "").sort()[min - 1];
		if (wait > cook) cook = wait;
	}
	if (out) return { left: 0, cook_until: null, out };
	return { left: left === Infinity ? null : left, cook_until: cook || null, out: null };
}
