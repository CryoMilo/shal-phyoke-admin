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

// Copy text that is still on its way (from the server). Safari forgets the tap once we await, so the
// clipboard gets a pending item right away; elsewhere wait for the text and copy it.
export const copyTextFrom = async (textPromise) => {
	if (typeof ClipboardItem !== "undefined" && navigator?.clipboard?.write) {
		const blob = textPromise.then((text) => new Blob([text], { type: "text/plain" }));
		try {
			return await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
		} catch {
			// A browser that refuses a pending item: fall through to the plain copy.
		}
	}
	return copyText(await textPromise);
};
