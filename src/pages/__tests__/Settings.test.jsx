// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const q = vi.hoisted(() => ({ access: null, save: vi.fn(() => Promise.resolve()) }));
vi.mock("../../queries/settings", () => ({
	useClosedDays: () => ({ data: [] }),
	useStaffAccess: () => ({ data: q.access, isPending: !q.access }),
	useSaveStaffAccess: () => ({ mutateAsync: q.save, isPending: false }),
	useTelegramSettings: () => ({ data: {} }),
	useScheduled: () => ({ data: [] }),
}));
vi.mock("../../queries/shopDevice", () => ({ useShopDevice: () => ({}) }));
vi.mock("../../queries/accounts", () => ({ useAccounts: () => ({ data: [] }) }));
vi.mock("../../queries/pillow", () => ({ usePillow: () => ({}), useSavePillow: () => ({}) }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => () => {} }));
import Settings from "../Settings";

const access = { permissions: { admin: [], staff: [] }, openingDays: [1, 2], autoPrintKitchenTicket: true };
const printSwitch = () => screen.getByRole("switch", { name: "Auto print kitchen tickets" });

describe("Settings › Shop", () => {
	afterEach(() => {
		cleanup();
		q.save.mockClear();
	});

	it("shows the kitchen ticket switch and saves only that", () => {
		q.access = access;
		render(<Settings />);
		expect(printSwitch().getAttribute("aria-checked")).toBe("true");
		fireEvent.click(printSwitch());
		expect(q.save).toHaveBeenCalledWith({ autoPrintKitchenTicket: false });
	});

	it("saves only the opening days on a day tap", () => {
		q.access = access;
		render(<Settings />);
		fireEvent.click(screen.getByRole("button", { name: "Wednesday" }));
		expect(q.save).toHaveBeenCalledWith({ openingDays: [1, 2, 3] });
	});

	it("can't be tapped while the saved value is unknown (settings kept from an older version)", () => {
		q.access = { permissions: access.permissions, openingDays: [1] };
		render(<Settings />);
		expect(printSwitch().disabled).toBe(true);
	});
});
