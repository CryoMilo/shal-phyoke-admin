import { forwardRef, useId } from "react";
import { fieldBox } from "./fieldStyles";


// Label, control, hint and error. With no children it renders an input and takes react-hook-form's register().
// size "sm": a shorter box with less space under it; the label stays the same.
export const Field = forwardRef(function Field({ label, hint, error, id, prefix, size = "md", className = "", children, ...inputProps }, ref) {
	const autoId = useId();
	const inputId = id ?? autoId;
	const msgId = `${inputId}-msg`;
	const msg = error || hint;
	return (
		<div className={`${size === "sm" ? "mb-2" : "mb-3"} ${className}`}>
			{label && (
				<label htmlFor={inputId} className="block text-[13px] font-medium mb-1.5">
					{label}
				</label>
			)}
			{children ?? (
				<div className={fieldBox(error, size)}>
					{prefix && <span className="text-muted mr-1.5" aria-hidden>{prefix}</span>}
					<input
						ref={ref}
						id={inputId}
						aria-invalid={error ? true : undefined}
						aria-describedby={msg ? msgId : undefined}
						className="flex-1 min-w-0 bg-transparent outline-none"
						{...inputProps}
					/>
				</div>
			)}
			{msg && (
				<p id={msgId} className={`text-xs mt-1 ${error ? "text-secondary font-medium" : "text-muted"}`}>
					{msg}
				</p>
			)}
		</div>
	);
});

export const MoneyInput = forwardRef(function MoneyInput(props, ref) {
	return <Field ref={ref} prefix="฿" inputMode="decimal" type="text" autoComplete="off" {...props} />;
});
