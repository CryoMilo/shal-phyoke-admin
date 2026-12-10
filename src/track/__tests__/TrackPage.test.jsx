// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, act, fireEvent } from "@testing-library/react";

const api = vi.hoisted(() => ({ fetchStatus: vi.fn(), listen: vi.fn(), onChange: null, stop: vi.fn() }));
vi.mock("../../api/track", () => ({
	fetchStatus: api.fetchStatus,
	listenForChanges: (token, cb) => {
		api.listen(token);
		api.onChange = cb;
		return api.stop;
	},
	proofUrl: (p) => `https://cdn.test/${p}`,
}));

import TrackPage from "../TrackPage";

const NOW = new Date("2026-12-08T05:30:00Z");
const order = (over = {}) => ({
	state: "open",
	order_number: "ORD-031",
	order_type: "delivery",
	status: "pending",
	payment_status: "unpaid",
	subtotal: 222,
	discount_amount: 0,
	delivery_fee: 40,
	total_amount: 262,
	customer_name: "Ko Aung",
	delivery_address: "Soi 24",
	building_info: "Tower B",
	provider: "in_house",
	ride_link: null,
	proof_path: null,
	rider: null,
	created_at: "2026-12-08T05:20:00Z",
	ready_at: null,
	out_for_delivery_at: null,
	closed_at: null,
	lines: [
		{ id: "a", parent_line_id: null, kind: "item", position: 1, quantity: 2, line_total: 100, name_burmese: "ရှမ်းခေါက်ဆွဲ", name_english: "Shan noodles", note: null },
		{ id: "b", parent_line_id: "a", kind: "extra", position: 2, quantity: 1, line_total: 18, name_burmese: "ကြက်ဥကြော်", name_english: "Fried egg", note: null },
	],
	kitchen: [],
	...over,
});

const show = async (data) => {
	api.fetchStatus.mockResolvedValue({ data, error: null });
	render(<TrackPage token="tok123" />);
	await act(async () => {});
};

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
	vi.setSystemTime(NOW);
	localStorage.clear();
	api.fetchStatus.mockReset();
	api.listen.mockReset();
	api.stop.mockReset();
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe("TrackPage", () => {
	it("opens in Burmese with the cooking hero, the pay step and the order", async () => {
		await show(order());
		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ဟင်းချက်နေပါပြီ");
		expect(screen.getByText("ရှမ်းခေါက်ဆွဲ")).toBeTruthy();
		expect(screen.getByText("+ ကြက်ဥကြော်")).toBeTruthy();
		expect(screen.getByText(/10–15/)).toBeTruthy();
		expect(screen.getAllByText("฿262").length).toBeGreaterThan(0);
		expect(api.listen).toHaveBeenCalledWith("tok123");
	});

	it("switches to English and remembers it", async () => {
		await show(order());
		fireEvent.click(screen.getByRole("button", { name: "EN" }));
		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your food is cooking");
		expect(screen.getByText("Shan noodles")).toBeTruthy();
		expect(localStorage.getItem("track-lang")).toBe("en");
	});

	it("shows the pay step with the amount once out for delivery and unpaid", async () => {
		localStorage.setItem("track-lang", "en");
		await show(order({ status: "out_for_delivery", out_for_delivery_at: "2026-12-08T05:25:00Z", rider: "Ko Min" }));
		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("On the way to you");
		expect(screen.getByText("Ko Min left the shop at 12:25")).toBeTruthy();
		expect(screen.getByText("Pay ฿262")).toBeTruthy();
	});

	it("has no pay step when paid", async () => {
		localStorage.setItem("track-lang", "en");
		await show(order({ status: "out_for_delivery", payment_status: "paid" }));
		expect(screen.queryByText(/^Pay /)).toBeNull();
	});

	it("shows the ride button and proof of pickup for a Grab ride", async () => {
		localStorage.setItem("track-lang", "en");
		await show(order({ status: "out_for_delivery", provider: "bolt", ride_link: "https://express.grab.com/t/1", proof_path: "o/p.jpg" }));
		expect(screen.getByRole("link", { name: /Track your Grab rider/ }).getAttribute("href")).toBe("https://express.grab.com/t/1");
		expect(screen.getByText("Proof of pickup")).toBeTruthy();
		expect(screen.getByRole("img", { name: "Proof of pickup" }).getAttribute("src")).toBe("https://cdn.test/o/p.jpg");
	});

	it("refetches once, a second after a burst of changes", async () => {
		await show(order());
		api.fetchStatus.mockClear();
		act(() => {
			api.onChange();
			api.onChange();
		});
		await act(async () => vi.advanceTimersByTime(1000));
		expect(api.fetchStatus).toHaveBeenCalledTimes(1);
	});

	it("shows the expired screen and stops listening", async () => {
		localStorage.setItem("track-lang", "en");
		await show({ state: "expired" });
		expect(screen.getByText("This link has expired")).toBeTruthy();
		expect(api.stop).toHaveBeenCalled();
	});

	it("rechecks when the link should expire", async () => {
		await show(order({ status: "completed", closed_at: "2026-12-08T05:29:00Z" }));
		api.fetchStatus.mockClear();
		api.fetchStatus.mockResolvedValue({ data: { state: "expired" }, error: null });
		await act(async () => vi.advanceTimersByTime(20 * 60 * 1000));
		expect(api.fetchStatus).toHaveBeenCalled();
		expect(api.stop).toHaveBeenCalled();
	});

	it("links to the shop's Messenger, and to its map for a takeaway", async () => {
		localStorage.setItem("track-lang", "en");
		await show(order({ order_type: "takeaway" }));
		expect(screen.getByRole("link", { name: /Message us on Messenger/ }).getAttribute("href")).toBe("https://m.me/351949314675741");
		expect(screen.getByRole("link", { name: "Open in Google Maps" }).getAttribute("href")).toBe("https://maps.app.goo.gl/9U58C7eLYQoP6RYi6");
	});

	it("still opens where the browser blocks storage (strict in-app browsers)", async () => {
		const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
			throw new Error("SecurityError");
		});
		const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new Error("SecurityError");
		});
		await show(order());
		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ဟင်းချက်နေပါပြီ");
		get.mockRestore();
		set.mockRestore();
	});

	it("shows the cancelled and not-found screens", async () => {
		localStorage.setItem("track-lang", "en");
		await show({ state: "cancelled", order_number: "ORD-031" });
		expect(screen.getByText("This order was cancelled")).toBeTruthy();
		cleanup();
		await show(null);
		expect(screen.getByText("We couldn't find this link")).toBeTruthy();
	});
});
