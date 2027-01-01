// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { h, write } = vi.hoisted(() => {
	const h = { params: {}, path: "/buying", go: null, board: null, items: [], vendors: [], copy: null };
	return { h, write: (key) => () => ({ isPending: false, mutate: (v, o) => h[key](v).then((r) => o?.onSuccess?.(r), () => {}) }) };
});
vi.mock("../../queries/buying", () => ({
	useBoard: () => ({ data: h.board, refetch: vi.fn() }), useBuyItems: () => ({ data: h.items, refetch: vi.fn() }), useBuyVendors: () => ({ data: h.vendors, refetch: vi.fn() }),
	useEmergency: () => ({ data: { id: null, choices: [{ item: "egg", my: "egg", en: "egg", th: "egg", who: "Su Su" }] } }), useAddEmergency: write("ask"), usePassEmergency: write("x"), useEmergencyQty: write("x"), useMine: () => ({}), useGiveBack: write("x"), useSaveCount: write("count"),
	useStartCount: write("start"), useOrderRound: write("order"), useCloseRound: write("close"), useCancelCount: write("close"), usePayRound: write("pay"), useSaveArrival: write("arrive"),
	useSaveItem: write("saveItem"), useSavePrice: write("savePrice"), useSaveVendor: write("saveVendor"), useDeleteVendor: write("deleteVendor"), useAssignItems: write("assign"), useIsHere: write("here"), useSetCheckers: write("checkers"),
}));
vi.mock("../../queries/employees", () => ({ usePhotoUrls: () => ({ "su.jpg": "https://x/su.jpg" }), useStaffDirectory: () => ({ data: [{ id: "p1", name: "Su Su", is_active: true, photo_path: "su.jpg" }, { id: "p2", name: "Ko Min", is_active: true }, { id: "p3", name: "Gone", is_active: false }] }) }));
vi.mock("../../services/soundAlertService", () => ({ triggerSoundAlert: (...a) => h.play(...a) }));
vi.mock("../../utils/askFirst", () => ({ askFirst: (q) => h.sure(q) }));
vi.mock("../../utils/clipboard", () => ({ copyText: (t) => h.copy(t) }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ to, params, children, ...p }) => <a href={to.replace("$id", params?.id)} {...p}>{children}</a>, useNavigate: () => h.go, useParams: () => h.params, useLocation: () => ({ pathname: h.path }), Outlet: () => <h.Page /> }));
import { setUnits } from "../../components/buying/units";
import { SOME_UNITS } from "../../components/buying/__tests__/someUnits";
import Buying, { BuyingAssign, BuyingItems, BuyingOrders, BuyingVendors } from "../Buying";

setUnits(SOME_UNITS);
// Opens an address, like the router: the tabs over their page.
const open = (path) => {
	const [, , a, b] = path.split("/");
	h.path = path;
	h.params = a === "vendors" ? { vendorId: b } : a && !["items", "assign"].includes(a) ? { id: a } : {};
	h.Page = { items: BuyingItems, assign: BuyingAssign, vendors: BuyingVendors }[a] ?? BuyingOrders;
	return render(<Buying />);
};
const PHONE = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
const button = (name) => screen.getByRole("button", { name });
const line = (x) => ({ item: x.en, my: x.en, th: `th-${x.en}`, unit: "kg", buy_unit: "kg", kind: "num", parts: null, left_parts: ["1"], need: 2, order_qty: 0, bought: null, came_qty: null, added_name: null, missed: false, target: 3, place: "Fridge", person: "p1", counted: true, buy_name: null, low: true, ...x });
const round = (x) => ({ id: "r1", vendor_id: "v1", vendor: "Makro", emergency: false, by_message: false, lang: "th", intro: "Hello", category: "Makro", state: "ready", order_on: "2027-01-06", order_at: "09:00", arrives_at: null, arrived_at: null, missing: 0, people: [], lines: [line({ en: "Oil" }), line({ en: "Salt", missed: true }), line({ en: "Rice", need: 0, low: false })], ...x });
const who = (x) => ({ items: 1, open: x.done ? 0 : 1, free: x.done ? 0 : 1, done: false, off: false, gone: false, helpers: [], ...x });
const show = (r) => { h.board = { ...h.board, next_checker: "Ko Min", vendors: [{ id: "v1", name: "Makro", next_order: "2027-01-06", order_at: "09:00" }], rounds: r ? [r] : [] }; return open(`/buying/${r?.id ?? "v1"}`); };
const panel = () => within(screen.getByRole("complementary", { name: "What to do now" }));
const list = () => within(screen.getByRole("navigation", { name: "Orders" }));
const item = (x) => ({ name_my: x.id, name_en: x.id, name_th: x.id, vendor_id: "v1", employee_id: "p1", place: "Fridge", unit: "kg", buy_unit: null, pack_size: 1, kind: "num", target: 5, usual_qty: 1, parts: null, emergency: false, position: 1, ...x });
const vendor = (x) => ({ id: "v1", name: "Makro", days: [3, 6], order_at: "09:00:00", count_by: "22:00:00", days_before: 1, by_message: false, lang: "my", intro: "", sound: "any_delivery", emergency: false, position: 1, ...x });

beforeEach(() => {
	localStorage.clear();
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} });
	h.sure = vi.fn(async () => true);
	for (const k of ["x", "ask", "start", "count", "order", "close", "pay", "arrive", "saveItem", "savePrice", "saveVendor", "deleteVendor", "assign", "copy", "checkers", "here"]) h[k] = vi.fn(async () => {});
	h.go = vi.fn();
	h.play = vi.fn(async () => ({ success: true }));
	h.items = [item({ id: "egg" }), item({ id: "milk", employee_id: "p2" }), item({ id: "herb", vendor_id: null })];
	h.vendors = [vendor({}), vendor({ id: "v2", name: "Veg", by_message: true, days: [], position: 2 }), vendor({ id: "ve", name: "Emergency", emergency: true, position: 9 })];
	h.board = { vendors: [], rounds: [], checkers: [], low: [], counts: {} };
});
afterEach(cleanup);

// The router changes the address a moment before it takes the old page away.
it.each(["/buying", "/buying/items", "/buying/assign", "/buying/vendors"])("leaving %s for another page doesn't crash", (path) => {
	const { rerender } = open(path);
	h.path = "/closing-stock";
	expect(() => rerender(<Buying />)).not.toThrow();
});

describe("The list", () => {
	it("what needs an admin first, then staff, then what is next", () => {
		h.board = {
			vendors: [{ id: "v1", name: "Makro", next_order: null }, { id: "v2", name: "Veg", next_order: null }, { id: "v3", name: "Packaging", next_order: "2031-01-06", order_at: "10:00" }],
			rounds: [round({ state: "counting", people: [who({ id: "p1", name: "Su Su", done: true }), who({ id: "p2", name: "Ko Min" })] }), round({ id: "r2", vendor_id: "v2", vendor: "Veg", state: "arrived", arrived_at: new Date().toISOString(), missing: 1 })],
		};
		open("/buying");
		expect(list().getAllByRole("heading").map((x) => x.textContent)).toEqual(["Needs you", "Waiting for staff", "Next time"]);
		expect(list().getByText("1 of 2 staff counted")).toBeTruthy();
		expect(list().getByText(/^Arrived \d\d:\d\d, 1 item missing$/)).toBeTruthy();
		expect(list().getByText("Next order Mon 6 Jan 10:00")).toBeTruthy();
		expect(list().getAllByText("Makro")).toHaveLength(1);
		expect(screen.getByRole("heading", { level: 2, name: "Veg" })).toBeTruthy(); // a computer opens the first one beside it
		fireEvent.click(list().getByRole("button", { name: /^Makro/ }));
		expect(h.go).toHaveBeenCalledWith({ to: "/buying/$id", params: { id: "r1" } });
	});
	it("an order on the way, late, and being checked", () => {
		const on = (x) => round({ state: "ordered", here_at: null, checker: null, arrives_at: "2099-01-07T03:00:00Z", ...x });
		h.board = { vendors: [], rounds: [on({}), on({ id: "r2", vendor: "Veg", arrives_at: "2026-01-05T07:00:00Z" }), on({ id: "r3", vendor: "Packaging", here_at: new Date().toISOString(), checker: "Ko Min" }), on({ id: "r4", vendor: "Noodles", here_at: new Date().toISOString() })] };
		window.matchMedia = PHONE;
		open("/buying");
		expect(list().getAllByRole("listitem").map((x) => x.querySelector("b").textContent)).toEqual(["Veg", "Noodles", "Packaging", "Makro", "Emergency"]);
		expect(screen.getByText(/^Arrives Wed 7 Jan 10:00$/)).toBeTruthy();
		expect(screen.getByText(/^Due .*14:00, not here yet$/)).toBeTruthy();
		expect(screen.getAllByText("It's here")).toHaveLength(1);
		expect(screen.getByText("Ko Min is checking it")).toBeTruthy();
		expect(screen.getByText("Nobody. Check it yourself")).toBeTruthy();
	});
	it("says why a vendor's count can't start", () => {
		h.board.vendors = [{ id: "v1", name: "Makro", next_order: null }];
		h.items = [item({ id: "egg", employee_id: null }), item({ id: "milk", employee_id: "p3" }), item({ id: "oil" })];
		open("/buying");
		expect(list().getByText("2 items need someone to count them")).toBeTruthy();
		expect(panel().getByText(/Counting can't open by itself/)).toBeTruthy();
	});
	it("emergency: opens with what ran out", async () => {
		h.items = [item({ id: "egg", emergency: true })];
		open("/buying/ve");
		fireEvent.click(button("Ask staff now"));
		fireEvent.click(screen.getByRole("checkbox", { name: /egg/ }));
		fireEvent.click(within(screen.getByRole("dialog")).getAllByRole("button").at(-1));
		await waitFor(() => expect(h.ask).toHaveBeenCalledWith(["egg"]));
	});
});

describe("Paying", () => {
	const paying = () => round({ state: "arrived", vendor: "Veg", category: "Vegetables", arrived_at: new Date().toISOString() });
	const pay = () => {
		show(paying());
		fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "1234.50" } });
	};
	it("paid goes to Overheads under the vendor's category", async () => {
		pay();
		expect(screen.getByText("Goes to Overheads, Groceries, Vegetables.")).toBeTruthy();
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.pay).toHaveBeenCalledWith({ round: "r1", amount: 1234.5, how: "paid", due: undefined }));
	});
	it("pay later needs a due date", () => {
		pay();
		fireEvent.click(screen.getByRole("radio", { name: "Pay later" }));
		expect(button("Save").disabled).toBe(true);
	});
	it("from the drawer adds nothing and needs no amount", async () => {
		pay();
		fireEvent.click(screen.getByRole("radio", { name: "From drawer" }));
		fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "" } });
		expect(screen.getByText("Already in Daily expenses, so it isn't added to Overheads.")).toBeTruthy();
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.pay).toHaveBeenCalledWith({ round: "r1", amount: null, how: "drawer", due: undefined }));
	});
	const bill = () => {
		const came = (en, came_qty, price, x) => line({ en, order_qty: 3, came_qty, price, buy_unit: "tray", ...x });
		show({ ...paying(), lines: [came("Egg", 3, "120.00"), came("Oil", 2, "45.50"), came("Herb", 1, null), came("Rice", 0, "500.00")] });
	};
	const typeIn = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
	const says = () => screen.getByRole("status").textContent;
	it("the bill against the saved prices, and correcting one closes the gap", async () => {
		bill();
		expect(panel().getByText("฿451")).toBeTruthy(); // 3 × 120 + 2 × 45.50; what never came costs nothing
		expect(screen.queryByLabelText("Price of Rice")).toBeNull();
		expect(says()).toBe("Type what you paidIt is compared with the prices you saved.");
		typeIn("Amount", "541");
		expect(says()).toBe("฿90 leftFor 1 item without a price.");
		typeIn("Price of Herb", "60");
		expect(says()).toBe("฿30 moreLook on the bill for the price that changed.");
		typeIn("Price of Egg", "130");
		expect(screen.getByText("3 trays, was ฿120")).toBeTruthy();
		expect(says()).toBe("It matches2 new prices will be saved.");
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.pay).toHaveBeenCalledWith({ round: "r1", amount: 541, how: "paid", due: undefined, prices: { Egg: "130", Herb: "60" } }));
	});
	it("a gap never stops the payment, and typing survives a reload", async () => {
		bill();
		typeIn("Amount", "400");
		typeIn("Price of Egg", "125");
		cleanup();
		bill();
		expect(screen.getByLabelText("Price of Egg").value).toBe("125");
		expect(says()).toMatch(/^฿66 less/);
		expect(button("Save").disabled).toBe(false);
	});
	it("once paid, its vendor stays open; an old address says it is finished", () => {
		const { rerender } = show(paying());
		h.board = { ...h.board, rounds: [] };
		rerender(<Buying key="x" />);
		expect(screen.getByText("This order is finished")).toBeTruthy();
		cleanup();
		const again = show(paying());
		h.board = { ...h.board, rounds: [] };
		again.rerender(<Buying />);
		expect(button("Start count now")).toBeTruthy();
	});
	it("on a phone it is all on the page, with Save and the gap in reach", () => {
		window.matchMedia = PHONE;
		show(paying());
		expect(screen.queryByRole("navigation", { name: "Orders" })).toBeNull();
		typeIn("Amount", "50");
		expect(screen.getAllByText("฿50 more")).toHaveLength(2);
		expect(button("Save").disabled).toBe(false);
	});
});

describe("One vendor", () => {
	it("no order until everyone counted; an admin can count for someone", async () => {
		show(round({
			state: "counting",
			people: [who({ id: "p1", name: "Su Su", off: true }), who({ id: "p2", name: "Ko Min", done: true }), who({ id: "p3", name: "Nilar", off: true, free: 0, helpers: ["Ko Min"] })],
			lines: [line({ en: "Oil", counted: false, left_parts: null, low: false }), line({ en: "Salt", person: "p2" })],
		}));
		expect(screen.getByText("1 of 3 counted")).toBeTruthy();
		expect(screen.queryByRole("button", { name: /Ordered|I sent it/ })).toBeNull();
		expect(screen.getByText("Off today, 1 item left to count")).toBeTruthy();
		expect(screen.getByText("Off today, Ko Min volunteered")).toBeTruthy();
		expect(panel().getByText("1 kg left, keep 3")).toBeTruthy();
		fireEvent.click(button("Count Su Su's items"));
		fireEvent.change(screen.getByLabelText("Oil left"), { target: { value: "2" } });
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.count).toHaveBeenCalledWith({ round: "r1", counts: [{ item: "Oil", parts: ["2"], buy: false }] }));
	});
	it("what staff say to buy comes before what is low", () => {
		show(round({ lines: [line({ en: "Oil" }), line({ en: "Tissue", low: false, buy_name: "Aye", left_parts: ["2+"] }), line({ en: "Egg", buy_name: "Su Su" })] }));
		expect(screen.getAllByRole("heading", { level: 3 }).map((x) => x.textContent)).toEqual(["Staff say buy", "Low, below what you keep"]);
		expect(screen.getByText("Aye says buy")).toBeTruthy();
		expect(screen.getByText("2+ kg left, keep 3")).toBeTruthy();
		expect(screen.getByText("Su Su says buy")).toBeTruthy();
	});
	it("tick list: missed first, unticked are kept for next time", async () => {
		show(round());
		expect(screen.getByText("Missed on the last trip")).toBeTruthy();
		expect(screen.queryByText("Rice")).toBeNull();
		expect(button("Ordered").disabled).toBe(true);
		fireEvent.click(screen.getByRole("checkbox", { name: "Bought Oil" }));
		expect(screen.getByText("1 of 2 bought")).toBeTruthy();
		fireEvent.click(button("More Oil"));
		fireEvent.click(screen.getByRole("radio", { name: "Today" }));
		fireEvent.click(button("Ordered, keep 1 for next time"));
		await waitFor(() => expect(h.order).toHaveBeenCalled());
		const sent = h.order.mock.calls[0][0];
		expect(sent.lines).toEqual([{ item: "Oil", qty: 3, bought: true }, { item: "Salt", qty: 2, bought: false }]);
		expect(sent.arrives).toMatch(/T10:00:00\+07:00$/);
	});
	it("adds up what the order should cost, and says what has no price", () => {
		show(round({ lines: [line({ en: "Oil", need: 2, price: "45.50" }), line({ en: "Salt", need: 1, price: null })] }));
		expect(screen.getByText("฿45.50 for 1 kg")).toBeTruthy();
		expect(screen.getByText("No price yet")).toBeTruthy();
		expect(panel().getByText("฿91")).toBeTruthy();
		expect(panel().getByText("From the last prices you saved. 1 item without a price is not in it.")).toBeTruthy();
		fireEvent.click(button("More Oil"));
		expect(panel().getByText("฿136.50")).toBeTruthy();
	});
	it("message: preset text and Thai names, copied; changed after that, copy it again", async () => {
		show(round({ by_message: true }));
		fireEvent.click(button("Copy message"));
		expect(h.copy).toHaveBeenCalledWith("Hello\n\nth-Oil - 2 กก.\nth-Salt - 2 กก.");
		expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
		fireEvent.click(button("More Oil"));
		expect(button("Copy message")).toBeTruthy();
		fireEvent.click(button("I sent it"));
		await waitFor(() => expect(h.order.mock.calls[0][0].lines).toEqual([{ item: "Oil", qty: 3, bought: true }, { item: "Salt", qty: 2, bought: true }]));
	});
	it("a copy that fails says so", async () => {
		h.copy = vi.fn(async () => { throw new Error("no"); });
		show(round({ by_message: true }));
		fireEvent.click(button("Copy message"));
		expect(await screen.findByText("Couldn't copy. Hold the text to copy it")).toBeTruthy();
	});
	it("on a phone the message opens from the button, and closing the count asks first", async () => {
		window.matchMedia = PHONE;
		h.sure = vi.fn(async () => false);
		show(round({ by_message: true }));
		fireEvent.click(button("See message"));
		fireEvent.click(button("Close without ordering"));
		expect(h.sure).toHaveBeenCalledWith({ title: "Close Makro without ordering?", message: "The counts are not used.", action: "Close order" });
		await Promise.resolve();
		expect(h.close).not.toHaveBeenCalled();
	});
	it("a count that is still open can be cancelled, after asking", async () => {
		h.sure = vi.fn(async () => false);
		show(round({ state: "counting", people: [who({ id: "p2", name: "Ko Min" })] }));
		fireEvent.click(button("Cancel this count"));
		expect(h.sure).toHaveBeenCalledWith({ title: "Stop the Makro count?", message: "It leaves the staff's lists, and what they counted is not used.", action: "Stop count" });
		await Promise.resolve();
		expect(h.close).not.toHaveBeenCalled();
		h.sure = vi.fn(async () => true);
		fireEvent.click(button("Cancel this count"));
		await waitFor(() => expect(h.close).toHaveBeenCalledWith("r1"));
	});
	it("nothing to buy can be closed", () => {
		show(round({ lines: [line({ en: "Rice", need: 0 })] }));
		fireEvent.click(button("Close"));
		expect(h.close).toHaveBeenCalledWith("r1");
	});
	const ordered = (x) => round({ state: "ordered", vendor: "Veg", sound: "veg", here_at: null, arrives_at: new Date().toISOString(), people: null, lines: [line({ en: "Oil", order_qty: 2, from_name: "Su Su" })], ...x });
	it("on the way: only an admin's It's here starts the check and the sound", async () => {
		show(ordered());
		expect(screen.queryByRole("button", { name: "Check it yourself" })).toBeNull();
		expect(panel().getByText("Ko Min will be asked to check it, and the shop speaker plays the Veg sound.")).toBeTruthy();
		expect(h.here).not.toHaveBeenCalled();
		fireEvent.click(panel().getByRole("button", { name: "It's here" }));
		await waitFor(() => expect(h.here).toHaveBeenCalledWith("r1"));
	});
	it("nobody to check it: It's here says so", () => {
		show(ordered());
		cleanup();
		h.board.next_checker = null;
		open("/buying/r1");
		expect(screen.getByText(/Nobody can check it now, so check it yourself/)).toBeTruthy();
	});
	it("here: who checks it, the sound again, and the admin can do it instead", async () => {
		show(ordered({ here_at: new Date().toISOString(), checker: "Ko Min" }));
		expect(panel().getByText(/^Here since \d\d:\d\d$/)).toBeTruthy();
		expect(panel().getByText("Ko Min is checking it")).toBeTruthy();
		fireEvent.click(button("Play again"));
		await waitFor(() => expect(h.play).toHaveBeenCalledWith("veg", "Veg"));
		cleanup();
		show(ordered({ here_at: new Date().toISOString(), checker: null }));
		expect(panel().getByText("Nobody can check it now")).toBeTruthy();
		fireEvent.click(button("Check it yourself"));
		expect(screen.getByRole("heading", { name: "Su Su" })).toBeTruthy();
		fireEvent.click(screen.getByRole("checkbox", { name: "Came: Oil" }));
		fireEvent.click(button("Save"));
		expect(h.arrive).toHaveBeenCalledWith({ round: "r1", lines: [{ item: "Oil", came: 2 }] });
	});
	it("none open: its items, and Start count now", async () => {
		show(null);
		expect(screen.getByText("Ko Min")).toBeTruthy();
		fireEvent.click(button("Start count now"));
		await waitFor(() => expect(h.start).toHaveBeenCalledWith("v1"));
	});
});

const tab = (name) => open(`/buying/${name.toLowerCase()}`);
const rows = () => [...screen.getByRole("list", { name: "Items" }).querySelectorAll("b")].map((x) => x.textContent);
const edit = (name) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name}`) }));
describe("Items", () => {
	it("the tabs change the address", () => {
		tab("Items");
		fireEvent.click(screen.getByRole("radio", { name: "Vendors" }));
		expect(h.go).toHaveBeenCalledWith({ to: "/buying/vendors" });
	});
	it("the last count, and the ones that are low, that nobody counts, or by name", () => {
		h.items[2].employee_id = "p3"; // no longer here
		h.board.low = [{ item: "milk", left_parts: ["2"] }];
		h.board.counts = { milk: ["2"], egg: ["7"] };
		tab("Items");
		expect(rows()).toEqual(["egg", "milk", "herb"]);
		expect(screen.getByText("7 kg")).toBeTruthy();
		expect(screen.getByText("Not counted")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /^Low/ }));
		expect(rows()).toEqual(["milk"]);
		fireEvent.click(screen.getByRole("button", { name: /^Nobody counts/ }));
		expect(rows()).toEqual(["herb"]);
		fireEvent.click(screen.getByRole("button", { name: /^All/ }));
		fireEvent.change(screen.getByLabelText("Find an item"), { target: { value: "EG" } });
		expect(rows()).toEqual(["egg"]);
		fireEvent.change(screen.getByLabelText("Find an item"), { target: { value: "zzz" } });
		expect(screen.getByText("No item has this name")).toBeTruthy();
	});
	it("a new item needs three names, a unit and a person", async () => {
		tab("Items");
		fireEvent.click(button("Add item"));
		const type = (l, v) => fireEvent.change(screen.getByLabelText(l), { target: { value: v } });
		type("Burmese", "က"); type("English", "A"); type("Vendor", "v1"); type("Counted by", "p2");
		expect(button("Save").disabled).toBe(true);
		type("Thai", "ก");
		expect(button("Save").disabled).toBe(false);
		type("Unit", "bottle");
		type("How it's counted", "num");
		type("Always keep", "12");
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.saveItem).toHaveBeenCalled());
		expect(h.saveItem.mock.calls[0][0]).toMatchObject({ name_my: "က", name_en: "A", name_th: "ก", unit: "bottle", buy_unit: null, pack_size: 1, kind: "num", target: 12, vendor_id: "v1", employee_id: "p2" });
	});
	it("prices: typed one after another, each saves by itself", async () => {
		h.items = [item({ id: "egg", price: 120, buy_unit: "tray" }), item({ id: "milk" }), item({ id: "herb" })];
		const { rerender } = tab("Items");
		expect(screen.getAllByText("฿120 / tray").length).toBeGreaterThan(0);
		fireEvent.click(screen.getByRole("button", { name: /^No price/ }));
		expect(rows()).toEqual(["milk", "herb"]);
		const box = screen.getByLabelText("Price of milk");
		act(() => box.focus());
		fireEvent.change(box, { target: { value: "35.5" } });
		fireEvent.keyDown(box, { key: "Enter" });
		expect(document.activeElement).toBe(screen.getByLabelText("Price of herb"));
		await waitFor(() => expect(h.savePrice).toHaveBeenCalledWith({ id: "milk", price: 35.5 }));
		h.items = h.items.map((i) => (i.id === "milk" ? { ...i, price: 35.5 } : i));
		rerender(<Buying />);
		expect(rows()).toEqual(["milk", "herb"]); // stays in place while you type the rest
		expect(screen.getByLabelText("Saved")).toBeTruthy();
		act(() => screen.getByLabelText("Price of herb").blur());
		expect(h.savePrice).toHaveBeenCalledTimes(1); // an empty box saves nothing
	});
	it("an item's price is for one of what is bought, so a new unit empties it", async () => {
		h.items = [item({ id: "egg", price: 120 })];
		tab("Items");
		edit("egg");
		expect(screen.getByText("Price for 1 kg")).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Bought by"), { target: { value: "tray" } });
		fireEvent.change(screen.getByLabelText(/in 1 tray$/), { target: { value: "30" } });
		expect(screen.getByLabelText("Price").value).toBe("");
		fireEvent.change(screen.getByLabelText("Price"), { target: { value: "0" } });
		expect(button("Save").disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Price"), { target: { value: "110" } });
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.saveItem.mock.calls[0][0]).toMatchObject({ id: "egg", buy_unit: "tray", price: 110 }));
	});
	it("the unit of an item can be changed, and bought in another one", async () => {
		tab("Items");
		edit("egg");
		expect(screen.getByLabelText("Unit").value).toBe("kg");
		fireEvent.change(screen.getByLabelText("Unit"), { target: { value: "piece" } });
		fireEvent.change(screen.getByLabelText("Bought by"), { target: { value: "tray" } });
		expect(button("Save").disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Pieces in 1 tray"), { target: { value: "30" } });
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.saveItem.mock.calls[0][0]).toMatchObject({ id: "egg", unit: "piece", buy_unit: "tray", pack_size: 30 }));
	});
	it("back to the same unit, and a word count bought in another one, can both be saved", async () => {
		tab("Items");
		edit("egg");
		const buy = (v) => fireEvent.change(screen.getByLabelText("Bought by"), { target: { value: v } });
		buy("tray");
		buy("same");
		expect(button("Save").disabled).toBe(false);
		buy("tray");
		fireEvent.change(screen.getByLabelText("How it's counted"), { target: { value: "words" } });
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.saveItem.mock.calls[0][0]).toMatchObject({ buy_unit: "tray", pack_size: 1, kind: "words" }));
	});
	it("removing asks first and keeps the old orders", async () => {
		tab("Items");
		edit("egg");
		fireEvent.click(button("Delete"));
		expect(h.sure).toHaveBeenCalled();
		await waitFor(() => expect(h.saveItem).toHaveBeenCalled());
		expect(h.saveItem.mock.calls[0][0]).toMatchObject({ id: "egg", removed_at: expect.any(String) });
	});
});

describe("Vendors", () => {
	it("items without a vendor: a red notice where each gets one", () => {
		tab("Vendors");
		fireEvent.click(screen.getByRole("button", { name: /1 item without a vendor/ }));
		fireEvent.change(screen.getByLabelText("herb"), { target: { value: "v2" } });
		expect(h.saveItem).toHaveBeenCalledWith({ id: "herb", vendor_id: "v2" });
	});
	it("the text before the list is only for vendors you message", () => {
		tab("Vendors");
		expect(screen.queryByLabelText("Text before the list")).toBeNull();
		fireEvent.click(screen.getByRole("radio", { name: "Send a message" }));
		fireEvent.change(screen.getByLabelText("Text before the list"), { target: { value: "Hi" } });
		fireEvent.click(button("Mon"));
		fireEvent.click(button("Save"));
		expect(h.saveVendor.mock.calls[0][0]).toMatchObject({ id: "v1", by_message: true, intro: "Hi", days: [1, 3, 6] });
		expect(screen.getByText("Hi", { exact: false, selector: "pre" }).textContent).toBe("Hi\n\negg - 5 ကီလို\nmilk - 5 ကီလို");
	});
	it("says in words when staff finish and when you order", () => {
		tab("Vendors");
		const text = () => screen.getByText(/Staff finish counting|No order day yet/).textContent;
		expect(text()).toBe("Staff finish counting Tue and Fri 22:00, you order Wed and Sat 09:00.");
		fireEvent.click(button("Mon"));
		expect(text()).toBe("Staff finish counting Sun, Tue and Fri 22:00, you order Mon, Wed and Sat 09:00.");
		for (const d of ["Mon", "Wed", "Sat"]) fireEvent.click(button(d));
		expect(text()).toMatch(/^No order day yet/);
	});
	it("a new vendor needs a name", async () => {
		tab("Vendors");
		fireEvent.click(button("Add vendor"));
		expect(h.go).toHaveBeenCalledWith({ to: "/buying/vendors/$vendorId", params: { vendorId: "new" } });
		cleanup();
		open("/buying/vendors/new");
		expect(button("Save").disabled).toBe(true);
		expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
		fireEvent.change(screen.getByLabelText("Vendor name"), { target: { value: " Ice " } });
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.go).toHaveBeenLastCalledWith({ to: "/buying/vendors" }));
		expect(h.saveVendor.mock.calls[0][0]).toMatchObject({ name: "Ice", position: 3 });
	});
	it("each vendor has its sound, which can be tried on the shop speaker", async () => {
		open("/buying/vendors/v2");
		fireEvent.change(screen.getByLabelText("Sound when it's here"), { target: { value: "veg" } });
		h.play = vi.fn(async () => ({ success: false }));
		fireEvent.click(button("Play in shop"));
		await waitFor(() => expect(h.play).toHaveBeenCalledWith("veg", "Veg"));
		fireEvent.click(button("Save"));
		expect(h.saveVendor.mock.calls[0][0]).toMatchObject({ id: "v2", sound: "veg" });
	});
	it("deleting asks first; Emergency can't be opened", async () => {
		tab("Vendors");
		expect(screen.queryByRole("button", { name: /^Emergency/ })).toBeNull();
		cleanup();
		open("/buying/vendors/v2");
		h.sure = vi.fn(async () => false);
		fireEvent.click(button("Delete"));
		await Promise.resolve();
		expect(h.deleteVendor).not.toHaveBeenCalled();
		h.sure = vi.fn(async () => true);
		fireEvent.click(button("Delete"));
		await waitFor(() => expect(h.deleteVendor).toHaveBeenCalledWith("v2"));
	});
	it("who checks arrivals: whose turn is next, and choosing them", () => {
		tab("Vendors");
		expect(screen.getByText("Nobody yet, so you check them yourself.")).toBeTruthy();
		cleanup();
		h.board.checkers = [{ id: "p2", name: "Ko Min" }];
		tab("Vendors");
		expect(screen.getByText("Next").parentElement.textContent).toBe("Ko MinNext");
		fireEvent.click(button("Change"));
		expect(screen.queryByRole("checkbox", { name: "Gone" })).toBeNull();
		const sheet = within(screen.getByRole("dialog"));
		fireEvent.click(sheet.getByRole("checkbox", { name: "Su Su" }));
		fireEvent.click(sheet.getByRole("button", { name: "Save" }));
		expect(h.checkers).toHaveBeenCalledWith(["p2", "p1"]);
	});
});

describe("Assign", () => {
	const box = (id) => document.querySelector(`[data-drop=${id}]`);
	const names = (id) => [...box(id).querySelectorAll("li button")].map((b) => b.textContent);
	const tap = (name) => {
		fireEvent.pointerDown(button(name), { button: 0 });
		fireEvent(window, new Event("pointerup"));
		fireEvent.click(button(name));
	};
	const drop = (name, target) => {
		document.elementsFromPoint = () => [target && box(target)].filter(Boolean);
		const at = (type, x) => fireEvent(window, Object.assign(new Event(type), { clientX: x, clientY: 200 }));
		fireEvent.pointerDown(button(name), { button: 0 });
		at("pointermove", 100);
		at("pointerup", 100);
	};
	it("each person's items sit in their box with their photo; the rest are with nobody", () => {
		h.items.push(item({ id: "old", employee_id: "p3" }), item({ id: "new", employee_id: null, vendor_id: "v2" }));
		h.items[2].employee_id = null;
		tab("Assign");
		expect(names("p1")).toEqual(["egg"]);
		expect(names("p2")).toEqual(["milk"]);
		expect(names("nobody")).toEqual(["old", "new", "herb"]); // by vendor; someone who left counts nothing
		expect(within(box("nobody")).getByText("No vendor")).toBeTruthy();
		expect(box("p1").querySelector("img").src).toBe("https://x/su.jpg");
		expect(box("p2").textContent).toContain("KM");
	});
	it("an item is dragged to another person, and out to nobody", () => {
		tab("Assign");
		drop("egg", "p2");
		expect(h.assign).toHaveBeenLastCalledWith({ egg: "p2" });
		drop("milk", "nobody");
		expect(h.assign).toHaveBeenLastCalledWith({ milk: null });
	});
	it("dropped on its own box, or beside every box, nothing is saved", () => {
		tab("Assign");
		drop("egg", "p1");
		drop("egg", null);
		expect(h.assign).not.toHaveBeenCalled();
	});
	it("dragging a chosen item moves all chosen; another one moves alone", () => {
		tab("Assign");
		tap("egg");
		tap("herb");
		drop("milk", "p1");
		expect(h.assign).toHaveBeenLastCalledWith({ milk: "p1" });
		tap("egg");
		tap("herb");
		drop("egg", "p2");
		expect(h.assign).toHaveBeenLastCalledWith({ egg: "p2", herb: "p2" });
	});
	it("without dragging: choose, then Move here", () => {
		tab("Assign");
		expect(screen.queryByRole("button", { name: "Move here" })).toBeNull();
		tap("egg");
		expect(within(box("p1")).queryByRole("button", { name: "Move here" })).toBeNull();
		fireEvent.click(within(box("nobody")).getByRole("button", { name: "Move here" }));
		expect(h.assign).toHaveBeenCalledWith({ egg: null });
	});
	it("one vendor at a time; an item it hides never moves", () => {
		tab("Assign");
		tap("herb");
		tap("egg");
		fireEvent.change(screen.getByLabelText("Vendor"), { target: { value: "v1" } });
		expect(names("p1")).toEqual(["egg"]);
		expect(box("p1").textContent).toContain("1 of 2");
		fireEvent.click(within(box("p2")).getByRole("button", { name: "Move here" }));
		expect(h.assign).toHaveBeenCalledWith({ egg: "p2" });
	});
	it("on a phone: open a person, choose, then choose who gets it", () => {
		window.matchMedia = PHONE;
		tab("Assign");
		expect(screen.queryByRole("button", { name: "egg" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /^Su Su/ }));
		tap("egg");
		fireEvent.click(button("Move 1 item"));
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /Ko Min/ }));
		expect(h.assign).toHaveBeenCalledWith({ egg: "p2" });
	});
	it("share evenly asks who counts, and Cancel changes nothing", () => {
		tab("Assign");
		fireEvent.click(button("Share evenly"));
		const sheet = within(screen.getByRole("dialog"));
		expect(sheet.queryByText("Gone")).toBeNull();
		fireEvent.click(sheet.getByRole("button", { name: "Cancel" }));
		expect(h.assign).not.toHaveBeenCalled();
		fireEvent.click(button("Share evenly"));
		fireEvent.click(button("Share 3 items"));
		expect(Object.keys(h.assign.mock.calls[0][0])).toHaveLength(3);
	});
});
