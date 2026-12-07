// The last PIN username on this phone, so the login can go straight to the keypad.
// Private mode can block storage; then the login simply doesn't remember.
const KEY = "shal:last-username";

export const getLastUsername = () => {
	try {
		return localStorage.getItem(KEY) ?? "";
	} catch {
		return "";
	}
};

export const rememberUsername = (name) => {
	try {
		localStorage.setItem(KEY, name);
	} catch {
		/* storage blocked */
	}
};

export const forgetUsername = () => {
	try {
		localStorage.removeItem(KEY);
	} catch {
		/* storage blocked */
	}
};
