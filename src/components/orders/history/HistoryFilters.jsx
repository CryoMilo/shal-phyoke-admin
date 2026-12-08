import { DatePicker } from "../../ui/DatePicker";
import { FilterGroups } from "../../ui/FilterGroups";
import { FILTER_GROUPS } from "./filters";

// History's filter controls. The date's calendar opens inline: never a sheet on top of a sheet.
export const HistoryFilters = ({ filters, onChange }) => (
	<div>
		<DatePicker variant="field" label="Date" maxDate={new Date()} value={filters.date} onChange={(date) => onChange({ date })} />
		<FilterGroups groups={FILTER_GROUPS} values={filters} onChange={onChange} />
	</div>
);
