import { defineConfig } from "vitest/config";

export default defineConfig({
	// Same JSX transform as the app (React 19 automatic runtime), for component tests.
	esbuild: { jsx: "automatic" },
	test: {
		globals: true,
		environment: "node",
		setupFiles: ["./vitest.setup.js"],
	},
});
