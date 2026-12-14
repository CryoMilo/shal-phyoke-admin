// Staff paste the whole Bolt / Grab share message; keep only its link.
export const extractLink = (text) => {
	const found = text.match(/https:\/\/[^\s<>"]+/);
	return found ? found[0].replace(/[.,)\]]+$/, "") : text;
};
