// The order site builds from this same repo, and Netlify only reads the root netlify.toml.
// On that site (SITE_NAME is set by Netlify), every address opens the order page instead of the admin app.
import { writeFileSync } from "node:fs";

if (process.env.SITE_NAME === "shal-phyoke-customer-portal") {
	writeFileSync("dist/_redirects", ["/ /order.html 200!", "/index.html /order.html 200!", "/* /order.html 200", ""].join("\n"));
	console.log("order site: dist/_redirects now opens the order page");
}
