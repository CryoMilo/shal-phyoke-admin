import { categories } from "../../order/logic";

// The App home card list (mockup H1): every category with dishes, in the saved order, then any new one in the app's order.
export const cardRows = (cats, saved = []) => {
	const ordered = categories(cats.map((c) => ({ category: c, is_combo: c === "Combos" })));
	const kept = saved.filter((c) => ordered.includes(c.cat));
	return [...kept, ...ordered.filter((c) => !kept.some((k) => k.cat === c)).map((cat) => ({ cat, on: true }))];
};

export const moveItem = (list, from, to) => {
	const next = [...list];
	const [x] = next.splice(from, 1);
	next.splice(Math.max(0, Math.min(to, next.length)), 0, x);
	return next;
};

export const SWATCHES = ["#ffc21a", "#f39c12", "#9cc46b", "#e8a77a", "#e0584a", "#6bb7c4"];
