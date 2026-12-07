import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../index.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

describe("theme", () => {
	it("ships only the shal theme, as the default", () => {
		expect(css).toMatch(/@plugin "daisyui\/theme"\s*{[^}]*name:\s*"shal"[^}]*default:\s*true/s);
		expect(css).not.toMatch(/\bdim\b/);
		expect(css).toContain("--color-primary: #f2c12e");
		expect(html).toContain('data-theme="shal"');
	});

	it("defines the three shadows and the press feedback", () => {
		for (const v of ["--shadow-card", "--shadow-raised", "--shadow-overlay"]) expect(css).toContain(v);
		expect(css).toMatch(/prefers-reduced-motion/);
	});

	it("uses the warm reference palette: cream page, brown and teal accents", () => {
		expect(css).toContain("--color-base-100: #fffdf9");
		expect(css).toContain("--color-base-200: #f3eee6");
		expect(css).toContain("--color-secondary: #a4521c");
		expect(css).toContain("--color-accent: #2c8073");
	});

	it("keeps buttons and fields gently rounded, cards a little more", () => {
		expect(css).toContain("--radius-selector: 6px");
		expect(css).toContain("--radius-field: 8px");
		expect(css).toContain("--radius-box: 12px");
	});

	it("no longer loads the Myanmar Moe font", () => {
		expect(css).not.toMatch(/Myanmar Moe|u_moe/);
	});
});
