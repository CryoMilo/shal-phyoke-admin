export const TYPE_NAMES = { radio: "One choice", multiple: "Several" };

export const NOTE_GROUPS = [
	{
		key: "type",
		label: "Type",
		options: [
			{ value: "all", label: "All" },
			{ value: "radio", label: "One choice" },
			{ value: "multiple", label: "Several" },
		],
	},
	{
		key: "status",
		label: "Status",
		options: [
			{ value: "all", label: "All" },
			{ value: "active", label: "Active" },
			{ value: "inactive", label: "Inactive" },
		],
	},
];

export const DEFAULT_NOTE_FILTERS = { type: "all", status: "all" };

// Search matches the label and every option.
export const filterNotes = (notes, { search = "", type = "all", status = "all" }) => {
	const q = search.trim().toLowerCase();
	return notes.filter(
		(n) =>
			(type === "all" || n.type === type) &&
			(status === "all" || (status === "active") === !!n.is_active) &&
			(!q || n.label.toLowerCase().includes(q) || (n.options ?? []).some((o) => String(o).toLowerCase().includes(q)))
	);
};
