const box = "flex items-center h-[46px] w-full rounded-field border bg-base-100 px-3 text-[15px] transition-shadow";

// The one input box look, shared by Field and DatePicker's field variant.
export const fieldBox = (error) =>
	`${box} ${
		error
			? "border-error focus-within:ring-3 focus-within:ring-error/15"
			: "border-base-300 focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/25"
	}`;
