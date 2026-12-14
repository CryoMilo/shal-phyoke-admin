import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// A page control that belongs in the phone top bar (beside ☰). AppShell renders the
// #topbar-actions slot only below 1024px; without it, the control stays in place (inline)
// or is left out.
export const TopBarAction = ({ inline = true, children }) => {
	const [slot, setSlot] = useState(() => document.getElementById("topbar-actions"));
	useEffect(() => setSlot(document.getElementById("topbar-actions")), []);
	if (slot) return createPortal(children, slot);
	return inline ? children : null;
};
