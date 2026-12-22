// The stock count bar's figures. A shared item (curry pot) feeds dishes that each use some of it.
export const dishFigure = (shared, dishes) => Math.min(...dishes.map((d) => Math.floor(shared / d.uses)));
export const sharedFigure = (dish, uses) => dish * uses;

// One row per unanswered ask, in the order Pillow asked them.
export const countRows = (check) =>
	check.asks.map((a) => ({ index: a.index, name: a.name, need: a.need, shared: a.kind === "shared", dishes: a.dishes ?? [], used: a.used ?? [] }));

// The slider and the box both stop at 20 (Damian, 2026-12-23).
export const COUNT_MAX = 20;
// A typed or slid number picks the answer: 0 is None left, anything else Fewer.
export const pickFor = (n) => (n === 0 ? "none" : "fewer");
export const clampCount = (raw) => {
	const digits = String(raw).replace(/\D/g, "");
	return digits === "" ? null : Math.min(Number(digits), COUNT_MAX);
};
