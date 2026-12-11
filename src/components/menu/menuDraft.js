// The dish page's draft: stored row → form values → what Save writes.

const EMPTY = {
	name_burmese: "",
	name_english: "",
	name_thai: "",
	price: 0,
	category: "Rice",
	description: "",
	image_url: "",
	aliases: "",
	tags: [],
	quick_note_ids: [],
	is_active: true,
	is_vegan: false,
	requires_addon: false,
};

export const toFormValues = (item) => {
	if (!item) return { ...EMPTY };
	const v = { ...EMPTY };
	for (const k of Object.keys(EMPTY)) if (item[k] != null) v[k] = item[k];
	v.price = Number(item.price) || 0;
	v.aliases = Array.isArray(item.aliases) ? item.aliases.join(", ") : (item.aliases ?? "");
	return v;
};

// Only the form's own fields go out: taste profile, sensitive ingredients and stock check keep their stored values.
export const toPayload = (values) => {
	const out = {};
	for (const k of Object.keys(EMPTY)) out[k] = values[k];
	out.aliases = String(values.aliases ?? "")
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
	out.tags = values.tags ?? [];
	out.quick_note_ids = values.quick_note_ids ?? [];
	out.is_regular = true;
	out.is_combo = false;
	return out;
};

// Unsaved edits only matter when leaving the dish, not when opening its quick notes, extras or details.
export const shouldBlock = ({ dirty, to, itemId }) => {
	if (!dirty) return false;
	const base = `/regular-menu/${itemId}`;
	return !(to === base || to.startsWith(`${base}/`));
};
