import { Segmented } from "./Segmented";

// Labelled segmented rows for a filter panel: groups are { key, label, options, wrap? }.
export const FilterGroups = ({ groups, values, onChange }) =>
	groups.map((g) => (
		<div key={g.key} className="mb-3">
			<div className="mb-1.5 text-[13px] font-medium">{g.label}</div>
			<Segmented options={g.options} wrap={g.wrap} value={values[g.key]} onChange={(v) => onChange({ [g.key]: v })} />
		</div>
	));
