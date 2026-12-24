import process from "node:process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Each build gets an id; dist/version.json carries it so open pages can tell a deploy happened.
const BUILD_ID = process.env.COMMIT_REF || String(Date.now());
const versionFile = {
	name: "version-file",
	generateBundle() {
		this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version: BUILD_ID }) });
	},
};

// The customer's order page is its own small app: /track/<token> serves track.html (prod: scripts/sites.mjs).
const trackPage = {
	name: "track-page",
	configureServer(server) {
		server.middlewares.use((req, _res, next) => {
			if (req.url?.startsWith("/track/")) req.url = "/track.html";
			if (req.url?.startsWith("/o/")) req.url = "/order.html"; // the order page opened from Pillow
			next();
		});
	},
};

// Each site ships only its own pages: the Order App's site never holds the admin panel (SITE_NAME is set by Netlify).
const ADMIN = { main: "index.html" };
const CUSTOMER = { track: "track.html", order: "order.html" };
const pages = { "shal-phyoke-customer-portal": CUSTOMER, "shal-phyoke-admin": ADMIN }[process.env.SITE_NAME] ?? { ...ADMIN, ...CUSTOMER };

// https://vite.dev/config/
export default defineConfig({
	plugins: [react(), tailwindcss(), versionFile, trackPage],
	define: {
		"import.meta.env.VITE_BUILD_ID": JSON.stringify(BUILD_ID),
	},
	optimizeDeps: {
		include: ["react-is"], // Forces Vite to pre-bundle this
	},
	build: {
		rollupOptions: {
			input: pages,
		},
		commonjsOptions: {
			include: [/react-is/, /node_modules/], // Ensures CommonJS modules are converted
		},
	},
});
