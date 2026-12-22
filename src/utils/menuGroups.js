// Menu grouping (2026-12-23): items sharing a group name show as one entry, at the first one's place, "from" the lowest price.
// A group with one item left stays that plain item. The cart still gets the real item, picked in the sheet.
export const foldGroups = (list) => {
	const groups = new Map();
	for (const i of list) if (i.group_name) groups.set(i.group_name, [...(groups.get(i.group_name) ?? []), i]);
	const out = [];
	for (const i of list) {
		const members = i.group_name ? groups.get(i.group_name) : null;
		if (!members || members.length < 2) out.push(i);
		else if (members[0] === i)
			out.push({ id: `group:${i.group_name}`, isGroup: true, name_burmese: i.group_name, name_english: null, category: i.category, members, price: Math.min(...members.map((m) => Number(m.price))) });
	}
	return out;
};
