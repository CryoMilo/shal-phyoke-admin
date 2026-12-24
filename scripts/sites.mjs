// Two sites build from this repo: the admin panel, and the customers' Order App (SITE_NAME is set by Netlify).
// vite.config.js builds only that site's pages; this writes its addresses and security headers.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import process from "node:process";

const CUSTOMER_SITE = "https://shal-phyoke-customer-portal.netlify.app";
const order = process.env.SITE_NAME === "shal-phyoke-customer-portal";
const supabase = process.env.VITE_SUPABASE_URL || "https://wazdjgkqktpujssfnsht.supabase.co";

const redirects = order
	? ["/privacy /privacy.html 200", "/track/* /track.html 200", "/* /order.html 200"]
	: // Links sent before the split still open, on the customers' own site.
		["/privacy /privacy.html 200", `/track/* ${CUSTOMER_SITE}/track/:splat 301!`, `/o/* ${CUSTOMER_SITE}/o/:splat 301!`, "/* /index.html 200"];

const csp = [
	"default-src 'self'",
	"script-src 'self'",
	"style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", // React sets style attributes
	"font-src 'self' data: https://fonts.gstatic.com",
	`img-src 'self' data: blob: ${supabase} https://i.pinimg.com`, // one dish photo lives on Pinterest
	`connect-src 'self' ${supabase} ${supabase.replace(/^http/, "ws")}`,
	"worker-src 'self' blob:", // the PDF viewer
	"object-src 'none'",
	"base-uri 'none'",
	"form-action 'self'",
	// Messenger on a computer may show the Order App inside its own page; nobody may frame the admin panel.
	`frame-ancestors ${order ? "https://www.messenger.com https://www.facebook.com" : "'none'"}`,
].join("; ");

const headers = [
	"/*",
	`  Content-Security-Policy: ${csp}`,
	"  X-Content-Type-Options: nosniff",
	"  Referrer-Policy: no-referrer",
	"  X-Robots-Tag: noindex, nofollow",
	`  Permissions-Policy: ${order ? "camera=(), geolocation=()" : "camera=(self), geolocation=(self)"}, microphone=(), payment=(), usb=()`,
	...(order ? [] : ["  X-Frame-Options: DENY", "  Cross-Origin-Opener-Policy: same-origin"]),
	"/version.json",
	"  Cache-Control: no-cache",
];

writeFileSync("dist/_redirects", redirects.join("\n") + "\n");
writeFileSync("dist/_headers", headers.join("\n") + "\n");

if (order) {
	for (const f of ["manifest.json", "sw.js", "payment.jpg"]) rmSync(`dist/${f}`, { force: true }); // the admin app's own files
	// The admin panel must never ship here: fail the build, not the shop.
	const leaked = readdirSync("dist/assets").filter((f) => f.endsWith(".js") && /staff-accounts|staff-login|pin\.shalphyoke/.test(readFileSync(`dist/assets/${f}`, "utf8")));
	if (existsSync("dist/index.html") || leaked.length) throw new Error(`admin code in the Order App build: ${leaked.join(", ") || "index.html"}`);
}
console.log(`${order ? "Order App" : "admin"} site: addresses and security headers written`);
