import { categories, placePicks, tagOf } from "../../order/logic";

// The App home card list (mockup H1): every category with dishes, in the saved order, then any new one in the app's order.
export const cardRows = (cats, saved = []) => {
	const ordered = categories(cats.map((c) => ({ category: c, is_combo: c === "Combos" })));
	const kept = saved.filter((c) => ordered.includes(c.cat));
	const fresh = ordered.filter((c) => !kept.some((k) => k.cat === c)).map((cat) => ({ cat, on: !tagOf(cat) })); // tag cards start off
	return placePicks([...kept, ...fresh], saved);
};

// Pictures in the bucket's home/ folder that no banner or card uses any more: replaced, deleted, or picked and never saved.
// Anything under a day old stays: it may sit in a sheet someone has open.
export const unusedPictures = (files, home, now = Date.now()) => {
	const used = new Set([...(home?.banners ?? []), ...(home?.cards ?? [])].map((x) => x.path).filter(Boolean));
	return files
		.filter((f) => now - Date.parse(f.created_at) > 86_400_000)
		.map((f) => `home/${f.name}`)
		.filter((p) => !used.has(p));
};

export const moveItem = (list, from, to) => {
	const next = [...list];
	const [x] = next.splice(from, 1);
	next.splice(Math.max(0, Math.min(to, next.length)), 0, x);
	return next;
};

export const TEXT_SWATCHES = ["#1c1a17", "#ffffff"];
export const SWATCHES = ["#ffc21a", "#f39c12", "#9cc46b", "#e8a77a", "#e0584a", "#6bb7c4"];
