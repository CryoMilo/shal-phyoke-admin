// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import CustomerSheet from "../CustomerSheet";

const { update, link, merge, auth, give, coupons, find } = vi.hoisted(() => ({
	update: vi.fn(() => Promise.resolve({})), link: vi.fn(() => Promise.resolve()), merge: vi.fn(), auth: { isAdmin: true }, give: vi.fn(() => Promise.resolve("g9")),
	coupons: { given: [{ id: "g1", amount: 100, note: "Thank you for 1 year", expires_on: "2027-01-31", given_by: "damian" }], stamp: { coupons: 1, value: 69 } },
	find: vi.fn(() => Promise.resolve([])),
}));
vi.mock("../../../contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../../../api/customers", () => ({ listCustomers: find }));
vi.mock("../../../queries/customers", () => ({
	useUpdateCustomer: () => ({ mutateAsync: update, isPending: false }),
	useCustomerOrders: () => ({ data: [], isPending: false }),
	useLinkMessenger: () => ({ mutateAsync: link, isPending: false }),
	useMergeCustomers: () => ({ mutateAsync: merge, isPending: false }),
	useCustomerCoupons: (id, enabled) => ({ data: enabled && id === "c1" ? coupons : undefined, isPending: false }),
	useGiveCoupon: () => ({ mutateAsync: give, isPending: false }),
}));
vi.mock("../../../utils/toastUtils", () => ({ showToast: { success: vi.fn() } }));

const HLA = { id: "c1", name: "Ma Hla", phone: "0811111111", building_info: "Rich Park B", delivery_address: "Soi 5", default_notes: "", total_orders: 4, total_spent: 400, last_delivery_fee: 40, last_order_at: "2026-12-19T05:00:00Z" };
const APP = { id: "c2", name: "Hla Hla", phone: "0811111111", delivery_address: "Soi 5, 2B", total_orders: 2, total_spent: 100, last_order_at: "2026-12-24T05:00:00Z", messenger_psid: "PSID-H", messenger_name: "Hla Hla" };
const show = (props) => {
	const on = { onClose: vi.fn(), onChange: vi.fn(), onNewDelivery: vi.fn() };
	render(<QueryClientProvider client={new QueryClient()}><CustomerSheet customer={HLA} {...on} {...props} /></QueryClientProvider>);
	return on;
};
const click = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
});
afterEach(() => {
	cleanup();
	auth.isAdmin = true;
	vi.clearAllMocks();
});

describe("CustomerSheet", () => {
	it("Edit saves the details, never the last fee, and hands back the customer", async () => {
		const { onChange } = show();
		expect(screen.getByText("฿40")).toBeTruthy();
		await click("Edit");
		fireEvent.change(screen.getByLabelText("Building"), { target: { value: "Rich Park C" } });
		await click("Save");
		expect(update).toHaveBeenCalledWith({
			id: "c1",
			data: { name: "Ma Hla", phone: "0811111111", building_info: "Rich Park C", delivery_address: "Soi 5", default_notes: "" },
		});
		expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: "c1", building_info: "Rich Park C" }));
	});
	it("an empty name can't be saved", async () => {
		show();
		await click("Edit");
		fireEvent.change(screen.getByLabelText("Name (required)"), { target: { value: " " } });
		expect(screen.getByRole("button", { name: "Save" }).disabled).toBe(true);
	});
	it("New delivery hands over the customer; staff get Edit alone", async () => {
		const { onNewDelivery } = show();
		await click("New delivery");
		expect(onNewDelivery).toHaveBeenCalledWith(HLA);
		cleanup();
		auth.isAdmin = false;
		show({ onNewDelivery: null });
		expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
		for (const name of [/New delivery/, /Merge/, /Give coupon/]) expect(screen.queryByRole("button", { name })).toBeNull();
		expect(screen.queryByText("coupons")).toBeNull();
	});
	it("Unlink is under Edit, for a wrong person", async () => {
		const { onChange } = show({ customer: APP });
		await click("Edit");
		await click("Unlink");
		expect(link).toHaveBeenCalledWith({ customerId: "c2", psid: null });
		expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ messenger_psid: null }));
	});
});

describe("CustomerSheet: merge (approved mockup, 2026-12-25)", () => {
	it("pick the other name, see the result, merge; the app name is picked first", async () => {
		find.mockImplementation(({ search }) => Promise.resolve(search === "0811111111" ? [HLA, APP] : []));
		merge.mockResolvedValue({ ...APP, total_orders: 6, other_names: "Ma Hla" });
		const { onChange } = show();
		await click(/Merge with another customer/);
		expect(screen.getByText("Who is Ma Hla?")).toBeTruthy();
		fireEvent.click(await screen.findByRole("button", { name: /Hla Hla/ }));
		expect(screen.queryByRole("button", { name: /Ma Hla/ })).toBeNull(); // not themself
		expect(screen.getByRole("radio", { name: /Hla Hla/ }).checked).toBe(true);
		expect(screen.getByText("2 + 4")).toBeTruthy();
		expect(screen.getByText("Searching Ma Hla still finds them.")).toBeTruthy();
		await click("Merge");
		expect(merge).toHaveBeenCalledWith({ a: "c1", b: "c2", nameFrom: "c2" });
		expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: "c2", total_orders: 6 }));
	});
	it("a merged customer shows the old name and has no Merge row", () => {
		show({ customer: { ...APP, other_names: "Ma Hla" } });
		expect(screen.getByText("Old name").nextSibling.textContent).toBe("Ma Hla");
		expect(screen.queryByRole("button", { name: /Merge/ })).toBeNull();
	});
	it("from the look-alikes it opens on the result, and Cancel closes it", async () => {
		const { onClose } = show({ customer: APP, mergeWith: HLA });
		expect(screen.getByText("Merge into one customer")).toBeTruthy();
		await click("Cancel");
		expect(onClose).toHaveBeenCalled();
		expect(merge).not.toHaveBeenCalled();
	});
	it("a failed merge stays on the result", async () => {
		merge.mockRejectedValue(new Error("no"));
		const { onChange } = show({ customer: APP, mergeWith: HLA });
		await click("Merge");
		expect(onChange).not.toHaveBeenCalled();
		expect(screen.getByText("Merge into one customer")).toBeTruthy();
	});
});

describe("CustomerSheet: coupons (mockup G1–G2, 2026-12-24)", () => {
	it("admins see the waiting coupons", () => {
		show();
		expect(screen.getByText("฿100 · Thank you for 1 year")).toBeTruthy();
		expect(screen.getByText("฿69 · stamp card")).toBeTruthy();
	});
	it("gives a picked amount with a note", async () => {
		show();
		await click("Give coupon");
		fireEvent.click(screen.getByRole("radio", { name: "฿100" }));
		fireEvent.change(screen.getByLabelText("Note (the coupon's headline)"), { target: { value: "Thank you for 1 year" } });
		await click("Give ฿100 coupon");
		expect(give).toHaveBeenCalledWith({ customerId: "c1", amount: 100, percent: false, note: "Thank you for 1 year", expires: null });
	});
	it("gives a percent coupon", async () => {
		show();
		await click("Give coupon");
		fireEvent.click(screen.getByRole("radio", { name: "% off" }));
		expect(screen.getByText("On ฿300 of food, that's ฿30 off")).toBeTruthy();
		fireEvent.click(screen.getByRole("radio", { name: "20%" }));
		await click("Give 20% coupon");
		expect(give).toHaveBeenCalledWith({ customerId: "c1", amount: 20, percent: true, note: "", expires: null });
	});
	it("the end date uses our own calendar, not the browser's", async () => {
		show();
		await click("Give coupon");
		expect(document.querySelector("input[type=date]")).toBeNull();
		await click("Ends (optional): No end date");
		expect(screen.getByRole("dialog", { name: "Ends (optional)" })).toBeTruthy();
	});
	it("no more than 100%", async () => {
		show();
		await click("Give coupon");
		fireEvent.click(screen.getByRole("radio", { name: "% off" }));
		fireEvent.click(screen.getByRole("radio", { name: "Other" }));
		fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "101" } });
		expect(screen.getByText("A whole number, 1 to 100")).toBeTruthy();
		expect(screen.getByRole("button", { name: /^Give …/ }).disabled).toBe(true);
	});
	it("Other with 12.5 keeps Give disabled", async () => {
		show();
		await click("Give coupon");
		fireEvent.click(screen.getByRole("radio", { name: "Other" }));
		fireEvent.change(screen.getByLabelText("Amount off"), { target: { value: "12.5" } });
		expect(screen.getByRole("button", { name: /^Give …/ }).disabled).toBe(true);
	});
});
