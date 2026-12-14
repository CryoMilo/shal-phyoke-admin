// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import SoundAlertsSheet from "../SoundAlertsSheet";

const trigger = vi.hoisted(() => vi.fn());
vi.mock("../../../services/soundAlertService", async (orig) => ({
	...(await orig()),
	triggerSoundAlert: trigger,
}));

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});
afterEach(cleanup);

describe("SoundAlertsSheet", () => {
	it("is a bottom sheet listing the sounds, without the Live Speaker tag", () => {
		render(<SoundAlertsSheet isOpen onClose={() => {}} />);
		expect(document.querySelector("[data-vaul-drawer]")).toBeTruthy();
		expect(screen.getByText("Bolt Arrived")).toBeTruthy();
		expect(screen.queryByText(/Live Speaker/)).toBeNull();
	});

	it("Play sends the sound and shows Played", async () => {
		trigger.mockResolvedValue({ success: true });
		render(<SoundAlertsSheet isOpen onClose={() => {}} />);
		fireEvent.click(screen.getByRole("button", { name: /Play Bolt Arrived/ }));
		expect(trigger).toHaveBeenCalledWith("bolt_arrived", "Bolt Arrived");
		await waitFor(() => expect(screen.getByRole("button", { name: /Played Bolt Arrived/ })).toBeTruthy());
	});
});
