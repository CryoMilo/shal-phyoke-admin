// The stock count bar's figures. A shared item (curry pot) feeds dishes that each use some of it.
export const dishFigure = (shared, dishes) => Math.min(...dishes.map((d) => Math.floor(shared / d.uses)));
export const sharedFigure = (dish, uses) => dish * uses;

// One row per unanswered ask, in the order Pillow asked them.
export const countRows = (check) =>
	check.asks.map((a) => ({ index: a.index, name: a.name, need: a.need, shared: a.kind === "shared", dishes: a.dishes ?? [] }));
