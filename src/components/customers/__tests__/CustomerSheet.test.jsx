// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import CustomerSheet from "../CustomerSheet";

const { update, link, auth, give, coupons } = vi.hoisted(() => ({
	update: vi.fn(() => Promise.resolve({})), link: vi.fn(() => Promise.resolve()), auth: { isAdmin: true }, give: vi.fn(() => Promise.resolve("g9")),
	coupons: { given: [{ id: "g1", amount: 100, note: "Thank you for 1 year", expires_on: "2027-01-31", given_by: "damian" }], stamp: { coupons: 1, value: 69 } },
}));
vi.mock("../../../contexts/AuthContext", () => ({ useAuth: () => auth }));
const CHATS = [
	{ psid: "PSID-NEW", messenger_name: "Ko Ko", last_at: "2026-12-20T05:00:00Z", customer_id: null, customer_name: null },
	{ psid: "PSID-AYE", messenger_name: "Aye Aye", last_at: "2026-12-19T05:00:00Z", customer_id: "c9", customer_name: "Aye Aye" },
];
vi.mock("../../../queries/customers", () => ({
	useUpdateCustomer: () => ({ mutateAsync: update, isPending: false }),
	useCustomerOrders: () => ({ data: [], isPending: false }),
	useMessengerChats: () => ({ data: CHATS, isPending: false }),
	useLinkMessenger: () => ({ mutateAsync: link, isPending: false }),
	useCustomerCoupons: (id, enabled) => ({ data: enabled ? coupons : undefined, isPending: false }),
	useGiveCoupon: () => ({ mutateAsync: give, isPending: false }),
}));
vi.mock("../../../utils/toastUtils", () => ({ showToast: { success: vi.fn() } }));

const HLA = { id: "c1", name: "Ma Hla", phone: "0811", building_info: "Rich Park B", delivery_address: "Soi 5", default_notes: "", total_orders: 4, last_delivery_fee: 40 };

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
});
afterEach(cleanup);

describe("CustomerSheet", () => {
	it("saves the edited details, never the last fee", async () => {
		const onClose = vi.fn();
		render(<CustomerSheet customer={HLA} onClose={onClose} onNewDelivery={vi.fn()} />);
		expect(screen.getByText("฿40")).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Building"), { target: { value: "Rich Park C" } });
		await act(() => fireEvent.click(screen.getByRole("button", { name: "Save" })));
		expect(update).toHaveBeenCalledWith({
			id: "c1",
			data: { name: "Ma Hla", phone: "0811", building_info: "Rich Park C", delivery_address: "Soi 5", default_notes: "" },
		});
		expect(onClose).toHaveBeenCalled();
	});

	it("an empty name can't be saved", () => {
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} onNewDelivery={vi.fn()} />);
		fireEvent.change(screen.getByLabelText("Name (required)"), { target: { value: " " } });
		expect(screen.getByRole("button", { name: "Save" }).disabled).toBe(true);
	});

	it("New delivery hands over the customer as edited; staff don't get it", () => {
		const onNewDelivery = vi.fn();
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} onNewDelivery={onNewDelivery} />);
		fireEvent.click(screen.getByRole("button", { name: "New delivery" }));
		expect(onNewDelivery).toHaveBeenCalledWith(expect.objectContaining({ id: "c1", last_delivery_fee: 40, building_info: "Rich Park B" }));
		cleanup();
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} onNewDelivery={null} />);
		expect(screen.queryByRole("button", { name: "New delivery" })).toBeNull();
	});

	it("links a Messenger chat that has no customer yet", async () => {
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} />);
		fireEvent.click(screen.getByRole("button", { name: "Link a Messenger chat" }));
		await act(() => fireEvent.click(screen.getByRole("button", { name: /Ko Ko/ })));
		expect(link).toHaveBeenCalledWith({ customerId: "c1", psid: "PSID-NEW" });
		expect(screen.getByText("Ko Ko")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Unlink" })).toBeTruthy();
	});

	it("a chat Pillow already made a customer for asks before merging", async () => {
		link.mockClear();
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} />);
		fireEvent.click(screen.getByRole("button", { name: "Link a Messenger chat" }));
		fireEvent.click(screen.getByRole("button", { name: /Aye Aye/ }));
		expect(link).not.toHaveBeenCalled();
		expect(screen.getByText(/Merge Aye Aye into Ma Hla/)).toBeTruthy();
		await act(() => fireEvent.click(screen.getByRole("button", { name: "Merge" })));
		expect(link).toHaveBeenCalledWith({ customerId: "c1", psid: "PSID-AYE" });
	});

	it("searches the chats by Messenger or customer name", () => {
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} />);
		fireEvent.click(screen.getByRole("button", { name: "Link a Messenger chat" }));
		fireEvent.change(screen.getByPlaceholderText("Search chats"), { target: { value: "ko" } });
		expect(screen.getByRole("button", { name: /Ko Ko/ })).toBeTruthy();
		expect(screen.queryByRole("button", { name: /Aye Aye/ })).toBeNull();
		fireEvent.change(screen.getByPlaceholderText("Search chats"), { target: { value: "zzz" } });
		expect(screen.getByText("No chat matches")).toBeTruthy();
	});

	it("staff can't merge: that chat waits for an admin", () => {
		auth.isAdmin = false;
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} />);
		fireEvent.click(screen.getByRole("button", { name: "Link a Messenger chat" }));
		expect(screen.getByRole("button", { name: /Aye Aye/ }).disabled).toBe(true);
		expect(screen.getByText(/an admin can merge/)).toBeTruthy();
		auth.isAdmin = true;
	});

	it("a linked customer shows the chat and can unlink it", async () => {
		link.mockClear();
		render(<CustomerSheet customer={{ ...HLA, messenger_psid: "PSID-H", messenger_name: "Hla Hla" }} onClose={vi.fn()} />);
		expect(screen.getByText("Hla Hla")).toBeTruthy();
		await act(() => fireEvent.click(screen.getByRole("button", { name: "Unlink" })));
		expect(link).toHaveBeenCalledWith({ customerId: "c1", psid: null });
		expect(screen.getByRole("button", { name: "Link a Messenger chat" })).toBeTruthy();
	});
});

describe("CustomerSheet: coupons (mockup G1–G2, 2026-12-24)", () => {
	it("staff see no Coupons box", () => {
		auth.isAdmin = false;
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} />);
		expect(screen.queryByText("Coupons")).toBeNull();
		expect(screen.queryByRole("button", { name: "Give coupon" })).toBeNull();
		auth.isAdmin = true;
	});
	it("admins see waiting coupons and Give coupon", () => {
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} />);
		expect(screen.getByText("฿100 · Thank you for 1 year")).toBeTruthy();
		expect(screen.getByText("฿69 · stamp card")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Give coupon" })).toBeTruthy();
	});
	it("gives a picked amount with a note", async () => {
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} />);
		fireEvent.click(screen.getByRole("button", { name: "Give coupon" }));
		fireEvent.click(screen.getByRole("radio", { name: "฿100" }));
		fireEvent.change(screen.getByLabelText("Note (optional, the customer sees it)"), { target: { value: "Thank you for 1 year" } });
		await act(() => fireEvent.click(screen.getByRole("button", { name: "Give ฿100 coupon" })));
		expect(give).toHaveBeenCalledWith({ customerId: "c1", amount: 100, note: "Thank you for 1 year", expires: null });
	});
	it("Other with 12.5 keeps Give disabled", () => {
		render(<CustomerSheet customer={HLA} onClose={vi.fn()} />);
		fireEvent.click(screen.getByRole("button", { name: "Give coupon" }));
		fireEvent.click(screen.getByRole("radio", { name: "Other" }));
		fireEvent.change(screen.getByLabelText("Amount off"), { target: { value: "12.5" } });
		expect(screen.getByRole("button", { name: /^Give ฿/ }).disabled).toBe(true);
	});
});
