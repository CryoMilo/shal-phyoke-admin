import { categories, tagOf } from "../../order/logic";

// The App home card list (mockup H1): every category with dishes, in the saved order, then any new one in the app's order.
export const cardRows = (cats, saved = []) => {
	const ordered = categories(cats.map((c) => ({ category: c, is_combo: c === "Combos" })));
	const kept = saved.filter((c) => ordered.includes(c.cat));
	return [...kept, ...ordered.filter((c) => !kept.some((k) => k.cat === c)).map((cat) => ({ cat, on: !tagOf(cat) }))]; // tag cards start off
};

// Pictures in the bucket's home/ folder that no banner or card uses any more: replaced, deleted, or picked and never saved.
export const unusedPictures = (names, home) => {
	const used = new Set([...(home?.banners ?? []), ...(home?.cards ?? [])].map((x) => x.path).filter(Boolean));
	return names.map((n) => `home/${n}`).filter((p) => !used.has(p));
};

export const moveItem = (list, from, to) => {
	const next = [...list];
	const [x] = next.splice(from, 1);
	next.splice(Math.max(0, Math.min(to, next.length)), 0, x);
	return next;
};

export const TEXT_SWATCHES = ["#1c1a17", "#ffffff"];
export const SWATCHES = ["#ffc21a", "#f39c12", "#9cc46b", "#e8a77a", "#e0584a", "#6bb7c4"];
