// Copy text. navigator.clipboard exists only on secure pages (https, localhost); on plain http
// (a phone testing over the LAN) fall back to a hidden textarea and execCommand.
export const copyText = async (text) => {
	if (navigator?.clipboard?.writeText) return navigator.clipboard.writeText(text);
	const area = document.createElement("textarea");
	area.value = text;
	area.setAttribute("readonly", ""); // no keyboard on iOS
	area.style.position = "fixed";
	area.style.opacity = "0";
	document.body.appendChild(area);
	area.focus();
	area.setSelectionRange(0, text.length); // iOS ignores select()
	try {
		if (!document.execCommand("copy")) throw new Error("Copy failed");
	} finally {
		area.remove();
	}
};
