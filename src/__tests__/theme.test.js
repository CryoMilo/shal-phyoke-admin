import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../index.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

describe("theme", () => {
	it("ships only the shal theme, as the default", () => {
		expect(css).toMatch(/@plugin "daisyui\/theme"\s*{[^}]*name:\s*"shal"[^}]*default:\s*true/s);
		expect(css).not.toMatch(/\bdim\b/);
		expect(css).toContain("--color-primary: #f5c518");
		expect(html).toContain('data-theme="shal"');
	});

	it("defines the three shadows and the press feedback", () => {
		for (const v of ["--shadow-card", "--shadow-raised", "--shadow-overlay"]) expect(css).toContain(v);
		expect(css).toMatch(/prefers-reduced-motion/);
	});

	it("secondary and accent stay readable on white (old screens use text-secondary and text-accent)", () => {
		expect(css).toContain("--color-secondary: #1d1d1f");
		expect(css).toContain("--color-secondary-content: #ffffff");
		expect(css).toContain("--color-accent: #1d1d1f");
		expect(css).toContain("--color-accent-content: #ffffff");
	});
});
