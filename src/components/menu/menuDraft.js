// A dish's or combo's draft: stored row → form values → what Save writes. A combo's steps ride in the
// draft too (values.steps) and are saved separately (api/menu saveComboSteps); so is Left today (values.left).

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
	requires_stock_check: false,
	safe_count: "",
	is_combo: false,
	suggest_id: null,
	group_name: "",
};

const copySteps = (steps = []) => steps.map((s) => ({ ...s, options: (s.options || []).map((o) => ({ ...o })) }));

export const toFormValues = (item, { combo = false } = {}) => {
	const isCombo = Boolean(item?.is_combo || combo);
	if (!item) return isCombo ? { ...EMPTY, left: "", is_combo: true, steps: [] } : { ...EMPTY, left: "" };
	const v = { ...EMPTY };
	for (const k of Object.keys(EMPTY)) if (item[k] != null) v[k] = item[k];
	v.price = Number(item.price) || 0;
	v.safe_count = String(v.safe_count);
	v.left = item.left == null ? "" : String(item.left);
	v.aliases = Array.isArray(item.aliases) ? item.aliases.join(", ") : (item.aliases ?? "");
	if (isCombo) {
		v.is_combo = true;
		v.steps = copySteps(item.combo_steps);
	}
	return v;
};

// Only the form's own fields go out: taste profile and sensitive ingredients keep their stored values.
export const toPayload = (values) => {
	const out = {};
	for (const k of Object.keys(EMPTY)) out[k] = values[k];
	out.aliases = String(values.aliases ?? "")
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
	out.tags = values.tags ?? [];
	out.quick_note_ids = values.quick_note_ids ?? [];
	out.safe_count = Number(values.safe_count) || null;
	out.is_regular = true;
	out.is_combo = Boolean(values.is_combo);
	out.suggest_id = values.suggest_id || null;
	// One name shown as typed in both apps; empty means no group.
	out.group_name = String(values.group_name ?? "").trim() || null;
	return out;
};

// Unsaved edits only matter when leaving the dish, not when opening its quick notes, extras or details.
export const shouldBlock = ({ dirty, to, itemId }) => {
	if (!dirty) return false;
	const base = `/regular-menu/${itemId}`;
	return !(to === base || to.startsWith(`${base}/`));
};
