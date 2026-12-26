// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, within, waitFor } from "@testing-library/react";

const save = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const saveWay = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const toggleWay = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const day = vi.hoisted(() => ({ current: null }));
const BASE = { enabled: true, menuLinks: { day: "https://canva.com/day", night: "" } };
const pillow = vi.hoisted(() => ({ current: null }));
const saveOrderPage = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const ORDER_PAGE = vi.hoisted(() => ({ places: [{ place: "Rich Park", fee: 20 }, { place: "Rye A", fee: 10 }], coupon_value: 69 }));
const WAYS = vi.hoisted(() => [
	{
		id: "w1",
		method: "promptpay",
		kind: "qr",
		bank: null,
		name: null,
		number: null,
		image_path: "qr/p.jpg",
		is_default: true,
		enabled: true,
		updated_at: "2026-12-20T07:00:00Z",
	},
	{
		id: "w2",
		method: "promptpay",
		kind: "account",
		bank: "KBank",
		name: "Shal Phyoke",
		number: "123-4-56789-0",
		image_path: null,
		is_default: false,
		enabled: true,
		updated_at: "2026-12-20T07:00:00Z",
	},
]);
const mut = (fn) => ({ mutateAsync: fn, mutate: fn, isPending: false, reset: () => {} });
vi.mock("../../../queries/pillow", () => ({
	usePillow: () => ({ data: pillow.current ?? { enabled: true, menuLinks: { day: "https://canva.com/day", night: "" } }, isPending: false }),
	useSavePillow: () => mut(save),
	usePillowDay: () => ({ data: day.current }),
	useWays: () => ({ data: WAYS }),
	useSaveWay: () => mut(saveWay),
	useToggleWay: () => mut(toggleWay),
	useRemoveWay: () => mut(vi.fn()),
	useQrUrl: () => ({ data: null }),
	useOrderPage: () => ({ data: ORDER_PAGE }),
	useSaveOrderPage: () => mut(saveOrderPage),
}));
vi.mock("../../../contexts/AuthContext", () => ({ useAuth: () => ({ user: { full_name: "Damian", email: "x@example.test" } }) }));
vi.mock("../../../components/shell/useShellHeader", () => ({ useShellHeader: () => {} }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));
import PillowPage from "../PillowPage";

const DAY = {
	chats: 18,
	replies: 61,
	placed: 4,
	hands_free: 3,
	handovers: { unclear: 2, thai: 1 },
	feedback_up: 4,
	feedback_down: 1,
	tokens_in: 48210,
	tokens_out: 7940,
};

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
});
afterEach(() => {
	cleanup();
	for (const f of [save, saveWay, toggleWay]) f.mockClear();
});

const row = (name) => screen.getByText(name).closest("div.flex");

describe("PillowPage", () => {
	it("turning the switch off saves enabled false, keeping the menu links", () => {
		day.current = DAY;
		render(<PillowPage />);
		fireEvent.click(screen.getByRole("switch", { name: "Pillow answers Messenger" }));
		expect(save).toHaveBeenCalledWith({ enabled: false, menuLinks: { day: "https://canva.com/day", night: "" } });
	});

	it("has no hand-over switch: staff and admins both get stock checks (2026-12-25)", () => {
		day.current = DAY;
		render(<PillowPage />);
		expect(screen.queryByText("Stock checks")).toBeNull();
	});

	it("shows the day's numbers, hands-free out of placed", () => {
		day.current = DAY;
		render(<PillowPage />);
		expect(within(row("Orders placed")).getByText("4")).toBeTruthy();
		expect(within(row("Hands-free")).getByText("3 of 4")).toBeTruthy();
		expect(within(row("Smooth")).getByText("4")).toBeTruthy();
		expect(within(row("Not smooth")).getByText("1")).toBeTruthy();
	});

	it("has no AI-era settings (Damian, 2026-12-24)", () => {
		day.current = DAY;
		render(<PillowPage />);
		for (const t of ["Gemini key", "Personality", "Shop notes", "Menu links", "Gemini use", "Chats answered", "Replies sent", "Handed to you", "Orders by", "Tokens in"]) expect(screen.queryByText(t)).toBeNull();
	});

});

describe("PillowPage payment methods", () => {
	it("switches a way off from the method sheet", () => {
		day.current = DAY;
		render(<PillowPage />);
		fireEvent.click(screen.getByText("PromptPay"));
		fireEvent.click(screen.getByRole("switch", { name: "Bank account on" }));
		expect(toggleWay).toHaveBeenCalledWith(expect.objectContaining({ id: "w2", enabled: false }));
	});

	it("edits the bank account and shows exactly what the customer gets", () => {
		day.current = DAY;
		render(<PillowPage />);
		fireEvent.click(screen.getByText("PromptPay"));
		fireEvent.click(screen.getByText("Bank account"));
		fireEvent.change(screen.getByLabelText("Account number"), { target: { value: "999-9-99999-9" } });
		expect(screen.getByText("KBank 999-9-99999-9 (Shal Phyoke) ကို လွှဲပေးပါရှင့်")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(saveWay).toHaveBeenCalledWith(expect.objectContaining({ id: "w2", method: "promptpay", kind: "account", number: "999-9-99999-9" }));
	});

	it("offers to add a way that isn't set up", () => {
		day.current = DAY;
		render(<PillowPage />);
		fireEvent.click(screen.getByText("PromptPay"));
		expect(screen.getByRole("button", { name: /Add phone number/ })).toBeTruthy();
	});
});

describe("PillowPage hours", () => {
	afterEach(() => vi.useRealTimers());

	it("lists a row per day as the shop's hours, Sunday quiet", () => {
		render(<PillowPage />);
		expect(screen.getByRole("button", { name: "Monday · from: 09:30" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Monday · until: 21:30" })).toBeTruthy();
		expect(screen.getByRole("switch", { name: "Pillow on Sunday" }).getAttribute("aria-checked")).toBe("false");
		expect(screen.getByText("Quiet all day")).toBeTruthy();
		expect(screen.queryByRole("button", { name: /Sunday · from/ })).toBeNull();
	});

	it("turning a day on saves that day, keeping the rest of the settings", () => {
		render(<PillowPage />);
		fireEvent.click(screen.getByRole("switch", { name: "Pillow on Sunday" }));
		expect(save).toHaveBeenCalledWith(
			expect.objectContaining({
				enabled: true,
				menuLinks: { day: "https://canva.com/day", night: "" },
				hours: expect.objectContaining({ 0: { on: true, from: "09:30", to: "21:30" } }),
			}),
		);
	});

	it("the line under the switch says until when, or when Pillow is back", () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date("2026-12-21T12:00:00+07:00")); // Monday noon
		render(<PillowPage />);
		expect(screen.getByText("On · answering now, until 21:30")).toBeTruthy();
		cleanup();
		vi.setSystemTime(new Date("2026-12-20T19:00:00+07:00")); // Sunday evening
		render(<PillowPage />);
		expect(screen.getByText("On · quiet now, back Mon 9:30")).toBeTruthy();
	});

	it("Delivery places: edit a fee and add a place, keeping the rest of the order page settings", async () => {
		render(<PillowPage />);
		fireEvent.click(screen.getByRole("button", { name: /Delivery places/ }));
		fireEvent.change(screen.getByLabelText("Fee: Rye A"), { target: { value: "15" } });
		fireEvent.click(screen.getByRole("button", { name: "Add a place" }));
		fireEvent.change(screen.getByLabelText("Place 3"), { target: { value: "Blitz D" } });
		fireEvent.change(screen.getByLabelText("Fee: Blitz D"), { target: { value: "20" } });
		fireEvent.click(screen.getByRole("button", { name: "Save places" }));
		await waitFor(() =>
			expect(saveOrderPage).toHaveBeenCalledWith({
				places: [{ place: "Rich Park", fee: 20, buildings: [] }, { place: "Rye A", fee: 15, buildings: [] }, { place: "Blitz D", fee: 20, buildings: [] }],
				coupon_value: 69,
			})
		);
	});

	it("Delivery places: buildings are typed with commas and saved as a list (Damian, 2026-12-22)", async () => {
		render(<PillowPage />);
		fireEvent.click(screen.getByRole("button", { name: /Delivery places/ }));
		fireEvent.change(screen.getByLabelText("Buildings: Rich Park"), { target: { value: "A, B , ,Huamak" } });
		fireEvent.click(screen.getByRole("button", { name: "Save places" }));
		await waitFor(() =>
			expect(saveOrderPage).toHaveBeenCalledWith({
				places: [{ place: "Rich Park", fee: 20, buildings: ["A", "B", "Huamak"] }, { place: "Rye A", fee: 10, buildings: [] }],
				coupon_value: 69,
			})
		);
	});
});

describe("Greeting picture", () => {
	afterEach(() => (pillow.current = null));
	it("the row says None yet until a picture is set, then Sending or Off", () => {
		render(<PillowPage />);
		expect(screen.getByRole("button", { name: /Greeting picture.*None yet/ })).toBeTruthy();
		cleanup();
		pillow.current = { ...BASE, greeting: { path: "greeting/a.jpg", on: true, at: "2026-12-23T10:00:00Z" } };
		render(<PillowPage />);
		expect(screen.getByRole("button", { name: /Greeting picture.*Sending/ })).toBeTruthy();
		cleanup();
		pillow.current = { ...BASE, greeting: { path: "greeting/a.jpg", on: false, at: "2026-12-23T10:00:00Z" } };
		render(<PillowPage />);
		expect(screen.getByRole("button", { name: /Greeting picture.*Off/ })).toBeTruthy();
	});
	it("switching it off and saving keeps the picture and stamps the change", async () => {
		pillow.current = { ...BASE, greeting: { path: "greeting/a.jpg", on: true, at: "2026-12-23T10:00:00Z" } };
		render(<PillowPage />);
		fireEvent.click(screen.getByRole("button", { name: /Greeting picture/ }));
		fireEvent.click(await screen.findByRole("switch", { name: "Send with the greeting" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(save).toHaveBeenCalled());
		const g = save.mock.calls[0][0].greeting;
		expect(g).toMatchObject({ path: "greeting/a.jpg", on: false });
		expect(g.at).not.toBe("2026-12-23T10:00:00Z");
		expect(save.mock.calls[0][0].menuLinks).toEqual(BASE.menuLinks);
	});
	it("Remove picture clears it", async () => {
		pillow.current = { ...BASE, greeting: { path: "greeting/a.jpg", on: true, at: "2026-12-23T10:00:00Z" } };
		render(<PillowPage />);
		fireEvent.click(screen.getByRole("button", { name: /Greeting picture/ }));
		fireEvent.click(await screen.findByRole("button", { name: "Remove picture" }));
		await waitFor(() => expect(save).toHaveBeenCalled());
		expect(save.mock.calls[0][0].greeting).toMatchObject({ path: null, on: false });
	});
});

describe("Stamps & coupon: ฿ or %", () => {
	afterEach(cleanup);
	it("switching to % asks for a new value and saves the type", async () => {
		render(<PillowPage />);
		fireEvent.click(screen.getByRole("button", { name: /Stamps & coupon/ }));
		const sheet = within(await screen.findByRole("dialog"));
		fireEvent.click(sheet.getByRole("radio", { name: "% off" }));
		expect(sheet.getByLabelText("Coupon value").value).toBe("");
		fireEvent.change(sheet.getByLabelText("Coupon value"), { target: { value: "101" } });
		expect(sheet.getByRole("button", { name: "Save" }).disabled).toBe(true);
		fireEvent.change(sheet.getByLabelText("Coupon value"), { target: { value: "10" } });
		fireEvent.click(sheet.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(saveOrderPage).toHaveBeenLastCalledWith(expect.objectContaining({ coupon_value: 10, coupon_percent: true })));
	});
});
