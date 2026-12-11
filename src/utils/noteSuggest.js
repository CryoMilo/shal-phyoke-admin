// The note suggestion bar (phase4-customers-notes-design.md): notes are comma-separated pieces;
// the bar offers past notes for the piece being typed.

const SEP = ", ";
const pieces = (value) => (value || "").split(",").map((p) => p.trim()).filter(Boolean);

export const typedPiece = (value) => (value || "").split(",").pop().trim();

// Swap the piece being typed for the picked note, ready for the next one.
export const replacePiece = (value, text) => {
	const done = (value || "").split(",").slice(0, -1).map((p) => p.trim()).filter(Boolean);
	return [...done, text].join(SEP) + SEP;
};

// customer: a linked customer's notes, shop: the shop's top notes ([{ text }], best first).
// exclude: quick-note options already offered as chips. Returns up to `limit` texts.
export const pickSuggestions = ({ customer = [], shop = [], value = "", exclude = [], limit = 3 }) => {
	const typed = typedPiece(value).toLowerCase();
	const inField = new Set(pieces(value).map((p) => p.toLowerCase()));
	const skip = new Set(["takeaway", ...exclude.map((e) => e.toLowerCase())]);
	const out = [];
	for (const { text } of [...customer, ...shop]) {
		const key = text.toLowerCase();
		if (out.some((t) => t.toLowerCase() === key) || skip.has(key)) continue;
		if (inField.has(key) && key !== typed) continue;
		if (typed && (!key.includes(typed) || key === typed)) continue;
		out.push(text);
		if (out.length === limit) break;
	}
	return out;
};
