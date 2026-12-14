import { useEffect, useState } from "react";

// The value, once it has stopped changing for `ms`.
export const useDebouncedValue = (value, ms = 300) => {
	const [debounced, setDebounced] = useState(value);
	useEffect(() => {
		const t = setTimeout(() => setDebounced(value), ms);
		return () => clearTimeout(t);
	}, [value, ms]);
	return debounced;
};
