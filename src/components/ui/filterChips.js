// The filter groups whose value isn't "all", as removable chips ({ key, label }).
export const groupChips = (groups, values) =>
	groups
		.filter((g) => values[g.key] !== "all")
		.map((g) => ({ key: g.key, label: g.options.find((o) => o.value === values[g.key])?.label ?? values[g.key] }));
