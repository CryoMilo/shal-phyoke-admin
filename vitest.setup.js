const storage = {};

const localStorageMock = {
	getItem: (key) => storage[key] ?? null,
	setItem: (key, value) => {
		storage[key] = String(value);
	},
	removeItem: (key) => {
		delete storage[key];
	},
	clear: () => {
		Object.keys(storage).forEach((key) => delete storage[key]);
	},
	length: 0,
	key: (index) => Object.keys(storage)[index] || null,
};

// jsdom tests (// @vitest-environment jsdom) bring a real localStorage; node tests get the mock.
if (typeof globalThis.localStorage === "undefined") {
	globalThis.localStorage = localStorageMock;
}
