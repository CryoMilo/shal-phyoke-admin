// wrap: long option lists (e.g. 7 categories) flow onto more lines instead of squeezing.
export const Segmented = ({ options, value, onChange, wrap = false, className = "" }) => (
	<div role="radiogroup" className={`flex bg-base-200 rounded-field p-1 ${wrap ? "flex-wrap gap-1" : ""} ${className}`}>
		{options.map((o) => {
			const on = o.value === value;
			return (
				<button
					key={o.value}
					type="button"
					role="radio"
					aria-checked={on}
					onClick={() => onChange(o.value)}
					className={`${wrap ? "flex-none px-3" : "flex-1"} min-h-10 rounded-selector text-sm font-medium press transition-colors ${
						on ? "bg-primary text-primary-content font-semibold shadow-raised" : "text-base-content/80"
					}`}>
					{o.label}
				</button>
			);
		})}
	</div>
);
