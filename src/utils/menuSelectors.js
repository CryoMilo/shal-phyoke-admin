// Pure views over the menu list (useMenu().data.active).
export const regularItemsByCategory = (items, category) =>
	items.filter((item) => item.is_regular && item.category === category);

export const regularCategories = (items) =>
	[...new Set(items.filter((item) => item.is_regular).map((item) => item.category))].sort();

export const activeFixedCombos = (items) => items.filter((item) => item.is_combo === true);
