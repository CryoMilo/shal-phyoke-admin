import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../index.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

describe("theme", () => {
	it("ships only the shal theme, as the default", () => {
		expect(css).toMatch(/@plugin "daisyui\/theme"\s*{[^}]*name:\s*"shal"[^}]*default:\s*true/s);
		expect(css).not.toMatch(/\bdim\b/);
		expect(css).toContain("--color-primary: oklch(85% 0.199 91.936)");
		expect(html).toContain('data-theme="shal"');
	});

	it("defines the three shadows and the press feedback", () => {
		for (const v of ["--shadow-card", "--shadow-raised", "--shadow-overlay"]) expect(css).toContain(v);
		expect(css).toMatch(/prefers-reduced-motion/);
	});

	// Damian (2026-12-11): daisyUI bumblebee colours, our own shapes.
	it("uses the bumblebee palette: white page, yellow actions, orange secondary", () => {
		expect(css).toContain("--color-base-100: oklch(100% 0 0)");
		expect(css).toContain("--color-base-200: oklch(97% 0 0)");
		expect(css).toContain("--color-secondary: oklch(75% 0.183 55.934)");
		expect(css).toContain("--color-error: oklch(70% 0.191 22.216)");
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
