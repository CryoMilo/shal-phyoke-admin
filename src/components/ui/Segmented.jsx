export const Segmented = ({ options, value, onChange, className = "" }) => (
	<div role="radiogroup" className={`flex bg-base-200 rounded-[11px] p-[3px] ${className}`}>
		{options.map((o) => {
			const on = o.value === value;
			return (
				<button
					key={o.value}
					type="button"
					role="radio"
					aria-checked={on}
					onClick={() => onChange(o.value)}
					className={`flex-1 min-h-10 rounded-[9px] text-[13px] font-medium press transition-colors ${
						on ? "bg-base-100 text-base-content shadow-raised" : "text-muted"
					}`}>
					{o.label}
				</button>
			);
		})}
	</div>
);
