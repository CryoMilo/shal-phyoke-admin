// The shop's suggested notes, one row per text: order notes as they are, dish notes summed over dishes.
export const suggestedRows = (data, nameOf) => {
	const rows = (data?.general ?? []).map((g) => ({ kind: "order_note", text: g.text, uses: g.uses, where: "Order notes" }));
	const items = new Map();
	for (const [id, list] of Object.entries(data?.items ?? {})) {
		for (const n of list) {
			const row = items.get(n.text) ?? { kind: "item_note", text: n.text, uses: 0, dishes: [] };
			row.uses += n.uses;
			row.dishes.push(nameOf(id));
			items.set(n.text, row);
		}
	}
	return [
		...rows,
		...[...items.values()].sort((a, b) => b.uses - a.uses).map(({ dishes, ...r }) => ({ ...r, where: dishes.join(", ") })),
	];
};
