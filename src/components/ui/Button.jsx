import { forwardRef } from "react";

const VARIANTS = {
	primary: "btn-primary",
	secondary: "bg-base-200 border-0 text-base-content hover:bg-base-300",
	danger: "bg-[#fff0ef] border-0 text-[#c4291c] hover:bg-[#ffe3e1]",
	outline: "btn-outline border-base-300 text-base-content hover:bg-base-200 hover:border-base-300",
	ghost: "btn-ghost",
};
const SIZES = { md: "h-12 min-h-12 px-5 text-[15px]", sm: "h-9 min-h-9 px-3 text-[13px] rounded-[10px]" };

export const Button = forwardRef(function Button(
	{ variant = "primary", size = "md", loading = false, block = false, type = "button", disabled, className = "", children, ...rest },
	ref,
) {
	return (
		<button
			ref={ref}
			type={type}
			disabled={disabled || loading}
			aria-busy={loading || undefined}
			className={`btn shadow-none font-semibold press ${VARIANTS[variant]} ${SIZES[size]} ${block ? "w-full" : ""} ${className}`}
			{...rest}>
			{loading && <span className="loading loading-spinner loading-sm" />}
			{children}
		</button>
	);
});
