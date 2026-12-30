// Roles come only from app_metadata (server-written). user_metadata is user-editable and never trusted.
export const MODULE_PATHS = {
	pos: ["/orders", "/count-cash"],
	menu: ["/regular-menu"],
};

export const roleOf = (user) => {
	const meta = user?.app_metadata ?? {};
	const role = ["admin", "staff", "device"].includes(meta.role) ? meta.role : null;
	const modules = role === "device" && Array.isArray(meta.allowed_modules) ? meta.allowed_modules : [];
	return { role, modules };
};

export const allowedPathsFor = (role, modules, permissions) => {
	if (role === "device") return modules.flatMap((m) => MODULE_PATHS[m] ?? []);
	// Whoever takes orders counts the cash: Count cash comes with the POS and can't be switched off.
	if (role === "admin" || role === "staff") {
		const paths = permissions?.[role] ?? [];
		return paths.includes("/orders") ? [...new Set([...paths, "/count-cash"])] : paths;
	}
	return [];
};

// A page is open when its path is allowed or nested under an allowed one (/regular-menu/abc/quick-notes).
export const canOpenPath = (allowedPaths, pathname) => allowedPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`));

export const homePathFor = (role, modules = []) => {
	if (role === "admin") return "/dashboard";
	if (role === "device") return allowedPathsFor(role, modules)[0] ?? "/login";
	return "/orders";
};

// PIN sign-in rules (the staff-accounts / staff-login functions enforce the same ones).
export const USERNAME_RE = /^[a-z0-9._-]{3,20}$/;
export const PIN_RE = /^\d{6}$/;
export const MODULE_LABELS = { pos: "POS (orders)", menu: "Menu management", print: "Shop laptop (tickets, sounds)" };
