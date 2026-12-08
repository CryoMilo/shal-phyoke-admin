import { DatePicker } from "../../ui/DatePicker";
import { Segmented } from "../../ui/Segmented";
import { FILTER_GROUPS } from "./filters";

// The filter controls, shared by the phone sheet and the desktop pop-over. Every change applies at once.
export const HistoryFilters = ({ filters, onChange }) => (
	<div>
		{/* The field variant opens its calendar inline: never a sheet on top of a sheet. */}
		<DatePicker variant="field" label="Date" maxDate={new Date()} value={filters.date} onChange={(date) => onChange({ date })} />
		{FILTER_GROUPS.map((g) => (
			<div key={g.key} className="mb-3">
				<div className="mb-1.5 text-[13px] font-medium">{g.label}</div>
				<Segmented options={g.options} value={filters[g.key]} onChange={(v) => onChange({ [g.key]: v })} />
			</div>
		))}
	</div>
);
