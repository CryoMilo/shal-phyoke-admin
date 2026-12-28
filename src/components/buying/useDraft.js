import { useEffect, useState } from "react";

const read = (key) => {
	try {
		return JSON.parse(localStorage.getItem(key)) ?? {};
	} catch {
		return {};
	}
};
// What was typed or ticked so far, kept on this phone so a reload in the middle loses nothing.
export const useDraft = (key) => {
	const [draft, setDraft] = useState(() => read(key));
	useEffect(() => {
		try {
			if (Object.keys(draft).length) localStorage.setItem(key, JSON.stringify(draft));
			else localStorage.removeItem(key);
		} catch {
			// Storage is full or blocked: the page still works, a reload just starts again.
		}
	}, [key, draft]);
	const put = (id, x) => setDraft((d) => ({ ...d, [id]: Array.isArray(x) ? x : { ...d[id], ...x } }));
	const clear = () => {
		localStorage.removeItem(key);
		setDraft({});
	};
	return [draft, put, clear];
};
