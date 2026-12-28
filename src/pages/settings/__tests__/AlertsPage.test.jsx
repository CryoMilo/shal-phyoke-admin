// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

const save = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const settings = vi.hoisted(() => ({ current: {} }));
vi.mock("../../../queries/settings", () => ({
	useTelegramSettings: () => ({ data: settings.current, isPending: false }),
	useSaveTelegramSettings: () => ({ mutateAsync: save, isPending: false }),
	useSendTelegramTest: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("../../../components/shell/useShellHeader", () => ({ useShellHeader: () => {} }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));
import AlertsPage from "../AlertsPage";

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
});
afterEach(() => {
	cleanup();
	save.mockClear();
});

describe("AlertsPage", () => {
	it("the change-bag warning starts off; the rest are on", () => {
		settings.current = {};
		render(<AlertsPage />);
		expect(screen.getByRole("switch", { name: "Change bag running low alerts" }).getAttribute("aria-checked")).toBe("false");
		expect(screen.getByRole("switch", { name: "Printer down · back alerts" }).getAttribute("aria-checked")).toBe("true");
	});

	it("the preview shows bold lines as Telegram does, without the stars", () => {
		settings.current = {};
		render(<AlertsPage />);
		fireEvent.click(screen.getByText("Cash count gap"));
		expect(screen.getByText("💵 အံဆွဲ · -฿120").tagName).toBe("B");
	});

	it("the closing stock report goes to Staff", () => {
		settings.current = {};
		render(<AlertsPage />);
		fireEvent.click(screen.getByText("Closing stock report"));
		expect(screen.getByText("Wobble · staff")).toBeTruthy();
		expect(screen.getByText("ကျန် · 2 ခု").tagName).toBe("B");
	});

	it("a switch saves the alert as off, keeping the other settings", () => {
		settings.current = { lateMinutes: 45, texts: { late: "x {customer}" } };
		render(<AlertsPage />);
		fireEvent.click(screen.getByRole("switch", { name: "Ride booked alerts" }));
		expect(save).toHaveBeenCalledWith({ lateMinutes: 45, texts: { late: "x {customer}" }, off: ["bag_low", "ride"] });
	});

	it("the second nudge can't be set at or before the first alert", () => {
		settings.current = { lateMinutes: 55, nudgeMinutes: 60 };
		render(<AlertsPage />);
		expect(screen.getByRole("button", { name: "Less nudge time" }).disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "More late time" }));
		expect(save).not.toHaveBeenCalled();
	});
});
