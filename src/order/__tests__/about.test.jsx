// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { STRINGS } from "../i18n";
import { screenFor } from "../logic";
import { PRIVACY } from "../privacy";
import { Home } from "../screens/Menu";
import { AboutPillow, Privacy } from "../screens/About";

const t = (k) => STRINGS.en[k] ?? k;
afterEach(cleanup);

describe("About Pillow and Privacy Policy (Damian, 2026-12-25)", () => {
	it("Home links to both", () => {
		const onAbout = vi.fn();
		const onPrivacy = vi.fn();
		render(<Home t={t} lang="en" items={[]} cats={[]} open onAbout={onAbout} onPrivacy={onPrivacy} />);
		fireEvent.click(screen.getByRole("button", { name: "About Pillow" }));
		fireEvent.click(screen.getByRole("button", { name: "Privacy Policy" }));
		expect(onAbout).toHaveBeenCalledOnce();
		expect(onPrivacy).toHaveBeenCalledOnce();
	});
	it("tells Pillow's story in Burmese, with the photo", () => {
		render(<AboutPillow t={t} />);
		expect(screen.getByAltText("Pillow").getAttribute("src")).toBe("/pillow-photo.webp");
		expect(screen.getByText(/^ညနေခင်းတစ်ခုမှာ/).closest('[lang="my"]')).toBeTruthy();
	});
	it("shows the policy in the page's language, both with the same parts", () => {
		render(<Privacy t={t} lang="en" />);
		expect(screen.getByRole("heading", { name: "Deleting your data" })).toBeTruthy();
		cleanup();
		render(<Privacy t={t} lang="my" />);
		expect(screen.getByRole("heading", { name: "ဖျက်ချင်ရင်" })).toBeTruthy();
		expect(PRIVACY.my.parts.map((p) => p.list?.length)).toEqual(PRIVACY.en.parts.map((p) => p.list?.length));
	});
	it("can be read while the shop checks an order", () => {
		const state = { draft: { source: "page", status: "approval_wait" } };
		for (const s of ["about", "privacy"]) expect(screenFor(state, { items: [] }, { browse: true, screen: s })).toBe(s);
	});
});
