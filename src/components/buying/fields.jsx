// Form rows shared by the item and vendor sheets: the label on the left, the control on the right.
const rowBox = "flex min-h-14 items-center justify-between gap-3 border-b border-base-200 last:border-0";
const control = "h-11 rounded-field bg-base-200 px-3 text-base font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary";

export const Line = ({ label, sub, children }) => (
	<label className={rowBox}>
		<span className="min-w-0 text-[15px]">
			{label}
			{sub && <span className="block text-[13px] text-muted">{sub}</span>}
		</span>
		{children}
	</label>
);

export const Select = ({ label, value, onChange, options, strong }) => (
	<Line label={strong ? <b className="text-base font-semibold leading-[1.7]">{label}</b> : label}>
		<select aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={`${control} max-w-[60%]`}>
			{!value && <option value="">Choose</option>}
			{options.map(([k, t]) => (
				<option key={k} value={k}>
					{t}
				</option>
			))}
		</select>
	</Line>
);

export const TextLine = ({ label, sub, value, onChange, ...rest }) => (
	<Line label={label} sub={sub}>
		<input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" className={`${control} w-[60%] min-w-0 flex-none`} {...rest} />
	</Line>
);

export const NumberLine = ({ label, value, onChange, unit }) => (
	<Line label={label}>
		<span className="flex items-center gap-2 text-[15px] text-muted">
			<input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" autoComplete="off" className={`${control} w-20 text-right tabular-nums text-base-content`} />
			{unit}
		</span>
	</Line>
);
