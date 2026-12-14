const box = "flex items-center w-full rounded-field border bg-base-100 transition-shadow";
const SIZE = { md: "h-[46px] px-3 text-[15px]", sm: "h-9 px-2.5 text-sm" };

// The one input box look, shared by Field and DatePicker's field variant. sm: the compact size.
export const fieldBox = (error, size = "md") =>
	`${box} ${SIZE[size]} ${
		error
			? "border-error focus-within:ring-3 focus-within:ring-error/15"
			: "border-base-300 focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/25"
	}`;
