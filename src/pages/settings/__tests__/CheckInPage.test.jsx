// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const q = vi.hoisted(() => ({ setup: {}, spot: vi.fn(() => Promise.resolve()), code: vi.fn(() => Promise.resolve()), remove: vi.fn(() => Promise.resolve()) }));
vi.mock("../../../queries/checkIns", () => ({
	useCheckInSetup: () => ({ data: q.setup, refetch: () => {} }),
	useStaffPhones: () => ({ data: [{ employee_id: "a", since: "2026-12-21T03:00:00Z" }], refetch: () => {} }),
	useSetShopSpot: () => ({ mutateAsync: q.spot, isPending: false }),
	useNewCheckInCode: () => ({ mutateAsync: q.code, isPending: false }),
	useRemoveStaffPhone: () => ({ mutateAsync: q.remove, isPending: false }),
}));
const l = vi.hoisted(() => ({ from: null, go: vi.fn(), set: vi.fn(() => Promise.resolve()) }));
vi.mock("../../../queries/penalties", () => ({
	useLateness: () => ({ data: { from: l.from, people: [] }, refetch: () => {} }),
	useSetLateness: () => ({ mutateAsync: l.set, isPending: false }),
}));
vi.mock("../../../queries/employees", () => ({
	useEmployees: () => ({
		data: [
			{ id: "a", name: "Aung Ko", position: "Kitchen", is_active: true, shift_start: "09:00:00", shift_end: "18:00:00" },
			{ id: "s", name: "Su Su", is_active: true },
			{ id: "x", name: "Left", is_active: false },
		],
	}),
	usePhotoUrls: () => ({}),
}));
vi.mock("../../../components/shell/useShellHeader", () => ({ useShellHeader: () => {} }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a>, useNavigate: () => l.go }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("../../../utils/toastUtils", () => ({ showToast: toast }));
import CheckInPage from "../CheckInPage";
import CheckInPrint from "../../CheckInPrint";

const at = (min) => new Date(Date.now() - min * 60_000).toISOString();
const place = (accuracy) =>
	Object.defineProperty(navigator, "geolocation", {
		configurable: true,
		value: { getCurrentPosition: (ok, no) => (accuracy ? ok({ coords: { latitude: 13.7, longitude: 100.5, accuracy } }) : no({ code: 1 })) },
	});
beforeEach(() => {
	q.setup = { seen_at: at(1.2), working: true, spot_set: true, radius_m: 150, code: "abc123", here_ok: true };
	window.print = vi.fn();
	window.open = vi.fn();
});
afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

describe("Settings › Staff check-in", () => {
	it("shows the laptop, the spot and whether this phone is at the shop", () => {
		render(<CheckInPage />);
		expect(screen.getByText("Laptop reported 1 minute ago")).toBeTruthy();
		expect(screen.getByText("Working")).toBeTruthy();
		expect(screen.getByText("This phone is on the shop’s internet.")).toBeTruthy();
		expect(screen.getByText("Backup check, within 150 m")).toBeTruthy();
	});
	it("shows a quiet laptop and an unset spot", () => {
		q.setup = { ...q.setup, seen_at: at(25), working: false, spot_set: false, here_ok: false };
		render(<CheckInPage />);
		expect(screen.getByText("No report for 25 minutes")).toBeTruthy();
		expect(screen.getAllByText("Off")).toHaveLength(2); // the laptop, and lateness
		expect(screen.getByText("This phone isn’t on the shop’s internet.")).toBeTruthy();
		expect(screen.getByText("Not set yet")).toBeTruthy();
	});
	it("saves the spot, but not from a phone that can't place itself", async () => {
		place(20);
		render(<CheckInPage />);
		fireEvent.click(screen.getByRole("button", { name: "Set here" }));
		await waitFor(() => expect(q.spot).toHaveBeenCalledWith({ lat: 13.7, lng: 100.5 }));
		place(300);
		fireEvent.click(await screen.findByRole("button", { name: "Set here" }));
		await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Your phone can’t place itself well enough. Step near the door and try again."));
		await waitFor(() => expect(screen.getByRole("button", { name: "Set here" }).disabled).toBe(false));
		place(null);
		fireEvent.click(screen.getByRole("button", { name: "Set here" }));
		await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("Allow location for this site, then try again."));
		expect(q.spot).toHaveBeenCalledTimes(1);
	});
	it("asks before making a new QR", async () => {
		render(<CheckInPage />);
		fireEvent.click(screen.getByRole("button", { name: /Make a new QR/ }));
		expect(await screen.findByText("Make a new QR?")).toBeTruthy();
		expect(q.code).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Make new QR" }));
		await waitFor(() => expect(q.code).toHaveBeenCalled());
	});
	it("lists phones for people who still work here, and asks before removing one", async () => {
		render(<CheckInPage />);
		expect(screen.getByText("Since 21 Dec")).toBeTruthy();
		expect(screen.getByText("No phone yet")).toBeTruthy();
		expect(screen.queryByText("Left")).toBeNull();
		expect(screen.getAllByRole("button", { name: /^Remove/ })).toHaveLength(1);
		fireEvent.click(screen.getByRole("button", { name: "Remove Aung Ko’s phone" }));
		expect(await screen.findByText("Remove Aung Ko’s phone?")).toBeTruthy();
		expect(q.remove).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Remove" }));
		await waitFor(() => expect(q.remove).toHaveBeenCalledWith("a"));
	});
});

describe("Settings › Staff check-in, lateness", () => {
	const toggle = () => screen.getByRole("switch", { name: "Count lateness" });
	it("switches on straight away", async () => {
		l.from = null;
		render(<CheckInPage />);
		expect(toggle().getAttribute("aria-checked")).toBe("false");
		fireEvent.click(toggle());
		await waitFor(() => expect(l.set).toHaveBeenCalledWith(true));
	});
	it("says since when, and asks before switching off", async () => {
		l.from = "2026-06-01";
		render(<CheckInPage />);
		expect(screen.getByText("On since Mon 1 Jun 2026")).toBeTruthy();
		fireEvent.click(toggle());
		expect(await screen.findByText("Stop counting lateness?")).toBeTruthy();
		expect(l.set).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Switch off" }));
		await waitFor(() => expect(l.set).toHaveBeenCalledWith(false));
	});
	it("lists shifts, and opens someone without one", () => {
		render(<CheckInPage />);
		expect(screen.getByText("09:00–18:00")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /No shift times, never counted late/ }));
		expect(l.go).toHaveBeenCalledWith({ to: "/employees/$employeeId", params: { employeeId: "s" } });
	});
});

describe("the printed QR", () => {
	it("draws the shop's code", () => {
		const { container } = render(<CheckInPrint />);
		expect(container.querySelector("svg")).toBeTruthy();
		expect(screen.getByText("Staff check-in")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Print / Save as PDF" }));
		expect(window.print).toHaveBeenCalled();
	});
});
