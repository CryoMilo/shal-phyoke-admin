import { formatBaht } from "../../utils/money";

export const Money = ({ value, className = "" }) => (
	<span className={`tabular-nums ${className}`}>{formatBaht(value)}</span>
);
