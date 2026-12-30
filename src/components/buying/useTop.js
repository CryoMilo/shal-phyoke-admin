import { useEffect } from "react";

// Another order or vendor starts at its top.
export const useTop = (id) => {
	useEffect(() => {
		if (window.scrollY > 0) window.scrollTo(0, 0);
	}, [id]);
};
