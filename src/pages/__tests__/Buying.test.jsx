// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { h, write } = vi.hoisted(() => {
	const h = { id: null, go: null, board: null, items: [], vendors: [], copy: null };
	return { h, write: (key) => () => ({ isPending: false, mutate: (v, o) => h[key](v).then((r) => o?.onSuccess?.(r), () => {}) }) };
});
vi.mock("../../queries/buying", () => ({
	useBoard: () => ({ data: h.board, refetch: vi.fn() }), useBuyItems: () => ({ data: h.items, refetch: vi.fn() }), useBuyVendors: () => ({ data: h.vendors, refetch: vi.fn() }),
	useEmergency: () => ({ data: undefined }), useAddEmergency: write("x"), usePassEmergency: write("x"), useEmergencyQty: write("x"), useMine: () => ({}), useGiveBack: write("x"), useSaveCount: write("count"),
	useStartCount: write("start"), useOrderRound: write("order"), useCloseRound: write("close"), usePayRound: write("pay"), useSaveArrival: write("arrive"),
	useSaveItem: write("saveItem"), useSaveVendor: write("saveVendor"), useDeleteVendor: write("deleteVendor"), useAssignItems: write("assign"), useIsHere: write("here"), useSetCheckers: write("checkers"),
}));
vi.mock("../../queries/employees", () => ({ useStaffDirectory: () => ({ data: [{ id: "p1", name: "Su Su", is_active: true }, { id: "p2", name: "Ko Min", is_active: true }, { id: "p3", name: "Gone", is_active: false }] }) }));
vi.mock("../../services/soundAlertService", () => ({ triggerSoundAlert: (...a) => h.play(...a) }));
vi.mock("../../utils/clipboard", () => ({ copyText: (t) => h.copy(t) }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ to, params, children, ...p }) => <a href={to.replace("$id", params?.id)} {...p}>{children}</a>, useNavigate: () => h.go, useParams: () => ({ id: h.id }), useLocation: () => ({ state: h.state }) }));
import Buying from "../Buying";
import { VendorPage } from "../../components/buying/VendorPage";

const button = (name) => screen.getByRole("button", { name });
const line = (x) => ({ item: x.en, my: x.en, th: `th-${x.en}`, unit: "kg", buy_unit: "kg", kind: "num", parts: null, left_parts: ["1"], need: 2, order_qty: 0, bought: null, came_qty: null, added_name: null, missed: false, target: 3, place: "Fridge", person: "p1", counted: true, buy_name: null, low: true, ...x });
const round = (x) => ({ id: "r1", vendor_id: "v1", vendor: "Makro", emergency: false, by_message: false, lang: "th", intro: "Hello", category: "Makro", state: "ready", order_on: "2027-01-06", order_at: "09:00", arrives_at: null, arrived_at: null, missing: 0, people: [], lines: [line({ en: "Oil" }), line({ en: "Salt", missed: true }), line({ en: "Rice", need: 0, low: false })], ...x });
const who = (x) => ({ items: 1, open: x.done ? 0 : 1, free: x.done ? 0 : 1, done: false, off: false, gone: false, helpers: [], ...x });
const show = (r) => { h.board = { next_checker: "Ko Min", vendors: [{ id: "v1", name: "Makro", next_order: "2027-01-06", order_at: "09:00" }], rounds: r ? [r] : [] }; h.id = r?.id ?? "v1"; return render(<VendorPage />); };
const item = (x) => ({ name_my: x.id, name_en: x.id, name_th: x.id, vendor_id: "v1", employee_id: "p1", place: "Fridge", unit: "kg", buy_unit: null, pack_size: 1, kind: "num", target: 5, usual_qty: 1, parts: null, emergency: false, position: 1, ...x });
const vendor = (x) => ({ id: "v1", name: "Makro", days: [3, 6], order_at: "09:00:00", count_by: "22:00:00", days_before: 1, by_message: false, lang: "my", intro: "", sound: "any_delivery", emergency: false, position: 1, ...x });

beforeEach(() => {
	localStorage.clear();
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} });
	window.confirm = vi.fn(() => true);
	for (const k of ["x", "start", "count", "order", "close", "pay", "arrive", "saveItem", "saveVendor", "deleteVendor", "assign", "copy", "checkers", "here"]) h[k] = vi.fn(async () => {});
	h.go = vi.fn();
	h.play = vi.fn(async () => ({ success: true }));
	h.state = {};
	h.items = [item({ id: "egg" }), item({ id: "milk", employee_id: "p2" }), item({ id: "herb", vendor_id: null })];
	h.vendors = [vendor({}), vendor({ id: "v2", name: "Veg", by_message: true, days: [], position: 2 }), vendor({ id: "ve", name: "Emergency", emergency: true, position: 9 })];
	h.board = { vendors: [], rounds: [], checkers: [] };
});
afterEach(cleanup);

describe("Overview", () => {
	it("what needs doing first, then what is coming", () => {
		h.board = {
			vendors: [{ id: "v1", name: "Makro", next_order: null }, { id: "v2", name: "Veg", next_order: null }, { id: "v3", name: "Packaging", next_order: "2031-01-06", order_at: "10:00" }],
			rounds: [round({ state: "counting", people: [{ id: "p1", done: true }, { id: "p2", done: false }] }), round({ id: "r2", vendor_id: "v2", vendor: "Veg", state: "arrived", arrived_at: new Date().toISOString(), missing: 1 })],
		};
		render(<Buying />);
		expect(screen.getByText("Waiting for 1 of 2 staff")).toBeTruthy();
		expect(screen.getByText(/2 items so far/)).toBeTruthy();
		expect(screen.getByText(/^Arrived \d\d:\d\d, 1 item missing$/)).toBeTruthy();
		expect(screen.getByText("Order Mon 6 Jan 10:00")).toBeTruthy();
		expect(screen.getAllByText("Makro")).toHaveLength(1);
	});
	it("an order on the way, late, and being checked", () => {
		const on = (x) => round({ state: "ordered", here_at: null, checker: null, arrives_at: "2099-01-07T03:00:00Z", ...x });
		h.board = { vendors: [], checkers: [], rounds: [on({}), on({ id: "r2", vendor: "Veg", arrives_at: "2026-01-05T07:00:00Z" }), on({ id: "r3", vendor: "Packaging", arrives_at: "2026-01-05T07:00:00Z", here_at: new Date().toISOString(), checker: "Ko Min" })] };
		render(<Buying />);
		expect(screen.getByText(/^Arrives Wed 7 Jan 10:00$/)).toBeTruthy();
		expect(screen.getByText(/^Due .*14:00, not here yet$/)).toBeTruthy();
		expect(screen.getAllByText("It's here")).toHaveLength(1);
		expect(screen.getByText("Check: Ko Min")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /^Veg/ }));
		expect(h.go).toHaveBeenCalledWith({ to: "/buying/$id", params: { id: "r2" }, state: { here: true } });
	});
	it("says why a vendor's count can't start", () => {
		h.board = { vendors: [{ id: "v1", name: "Makro", next_order: null }], rounds: [] };
		h.items = [item({ id: "egg", employee_id: null }), item({ id: "milk", employee_id: "p3" }), item({ id: "oil" })];
		render(<Buying />);
		expect(screen.getByText("1 item needs someone to count it")).toBeTruthy();
	});
	const pay = () => {
		h.board = { vendors: [], rounds: [round({ state: "arrived", vendor: "Veg", category: "Vegetables", arrived_at: new Date().toISOString() })] };
		render(<Buying />);
		fireEvent.click(screen.getByRole("button", { name: /Veg/ }));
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
});

describe("One vendor", () => {
	it("no order until everyone counted; an admin can count for someone", async () => {
		show(round({
			state: "counting",
			people: [who({ id: "p1", name: "Su Su", off: true }), who({ id: "p2", name: "Ko Min", done: true }), who({ id: "p3", name: "Nilar", off: true, free: 0, helpers: ["Ko Min"] })],
			lines: [line({ en: "Oil", counted: false, left_parts: null, low: false }), line({ en: "Salt", person: "p2" })],
		}));
		expect(button("Waiting for 2 staff").disabled).toBe(true);
		expect(screen.getByText("Off today, 1 item left to count")).toBeTruthy();
		expect(screen.getByText("Off today, Ko Min volunteered")).toBeTruthy();
		expect(within(screen.getByText("Low so far").parentElement).getByText("1 left, keep 3 kg")).toBeTruthy();
		fireEvent.click(button("Count Su Su's items"));
		fireEvent.change(screen.getByLabelText("Oil left"), { target: { value: "2" } });
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.count).toHaveBeenCalledWith({ round: "r1", counts: [{ item: "Oil", parts: ["2"], buy: false }] }));
	});
	it("what staff say to buy comes before what is low", () => {
		show(round({ lines: [line({ en: "Oil" }), line({ en: "Tissue", low: false, buy_name: "Aye", left_parts: ["2+"] }), line({ en: "Egg", buy_name: "Su Su" })] }));
		expect(screen.getAllByRole("heading", { level: 3 }).map((x) => x.textContent)).toEqual(["Staff say buy", "Low, below what you keep"]);
		expect(screen.getByText("Aye says buy, 2+ left")).toBeTruthy();
		expect(screen.getByText("Su Su says buy")).toBeTruthy();
	});
	it("tick list: missed first, unticked are kept for next time", async () => {
		show(round());
		expect(screen.getByText("Missed on the last trip")).toBeTruthy();
		expect(screen.queryByText("Rice")).toBeNull();
		expect(button("Ordered").disabled).toBe(true);
		fireEvent.click(screen.getByRole("checkbox", { name: "Bought Oil" }));
		fireEvent.click(button("Ordered, keep 1 for next time"));
		fireEvent.click(screen.getByRole("radio", { name: "Today" }));
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.order).toHaveBeenCalled());
		const sent = h.order.mock.calls[0][0];
		expect(sent.lines).toEqual([{ item: "Oil", qty: 2, bought: true }, { item: "Salt", qty: 2, bought: false }]);
		expect(sent.arrives).toMatch(/T10:00:00\+07:00$/);
	});
	it("message: preset text and Thai names, copied", async () => {
		show(round({ by_message: true }));
		fireEvent.click(button("See message"));
		fireEvent.click(button("Copy"));
		expect(h.copy).toHaveBeenCalledWith("Hello\n\nth-Oil - 2 กก.\nth-Salt - 2 กก.");
		expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
	});
	it("a copy that fails says so", async () => {
		h.copy = vi.fn(async () => { throw new Error("no"); });
		show(round({ by_message: true }));
		fireEvent.click(button("See message"));
		fireEvent.click(button("Copy"));
		expect(await screen.findByText("Couldn't copy. Hold the text to copy it")).toBeTruthy();
	});
	it("nothing to buy can be closed", () => {
		show(round({ lines: [line({ en: "Rice", need: 0 })] }));
		fireEvent.click(button("Close"));
		expect(h.close).toHaveBeenCalledWith("r1");
	});
	const ordered = (x) => round({ state: "ordered", vendor: "Veg", sound: "veg", here_at: null, arrives_at: new Date().toISOString(), people: null, lines: [line({ en: "Oil", order_qty: 2, from_name: "Su Su" })], ...x });
	it("on the way: only an admin's It's here starts the check and the sound", async () => {
		show(ordered());
		expect(screen.queryByText("Checking now")).toBeNull();
		expect(screen.queryByRole("button", { name: "Check it yourself" })).toBeNull();
		fireEvent.click(button("It's here"));
		expect(h.here).not.toHaveBeenCalled();
		const sheet = within(screen.getByRole("dialog"));
		expect(sheet.getByText("Is Veg here?")).toBeTruthy();
		expect(sheet.getByText(/will be asked to check it, and the shop speaker plays the Veg sound/)).toBeTruthy();
		expect(sheet.getByText("Ko Min")).toBeTruthy();
		fireEvent.click(sheet.getByRole("button", { name: "It's here" }));
		await waitFor(() => expect(h.here).toHaveBeenCalledWith("r1"));
	});
	it("nobody to check it: It's here says so", () => {
		show(ordered());
		cleanup();
		h.board.next_checker = null;
		render(<VendorPage />);
		fireEvent.click(button("It's here"));
		expect(screen.getByText(/Nobody can check it now, so check it yourself/)).toBeTruthy();
	});
	it("Buying opens the question at once for a delivery that is due", () => {
		h.state = { here: true };
		show(ordered());
		expect(screen.getByText("Is Veg here?")).toBeTruthy();
	});
	it("here: who checks it, the sound again, and the admin can do it instead", async () => {
		show(ordered({ here_at: new Date().toISOString(), checker: "Ko Min" }));
		expect(screen.getByText(/^Here since \d\d:\d\d$/)).toBeTruthy();
		expect(screen.getByText("Ko Min")).toBeTruthy();
		fireEvent.click(button("Play again"));
		await waitFor(() => expect(h.play).toHaveBeenCalledWith("veg", "Veg"));
		cleanup();
		show(ordered({ here_at: new Date().toISOString(), checker: null }));
		expect(screen.getByText("Nobody. Check it yourself")).toBeTruthy();
		fireEvent.click(button("Check it yourself"));
		expect(screen.getByRole("heading", { name: "Su Su" })).toBeTruthy();
		fireEvent.click(screen.getByRole("checkbox", { name: "Came: Oil" }));
		fireEvent.click(button("Save"));
		expect(h.arrive).toHaveBeenCalledWith({ round: "r1", lines: [{ item: "Oil", came: 2 }] });
	});
	it("none open: its items, and Start count now", async () => {
		h.start = vi.fn(async () => "r9");
		show(null);
		expect(screen.getByText("Ko Min")).toBeTruthy();
		fireEvent.click(button("Start count now"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/buying/$id", params: { id: "r9" }, replace: true }));
	});
});

const tab = (name) => { render(<Buying />); fireEvent.click(screen.getByRole("radio", { name })); };
describe("Items", () => {
	it("low ones first, with their own filter", () => {
		h.board.low = [{ item: "milk", left_parts: ["2"] }];
		tab("Items");
		expect(screen.getAllByRole("listitem").map((x) => x.querySelector("b").textContent)).toEqual(["milk", "egg", "herb"]);
		expect(screen.getByText("2 left, keep 5 kg")).toBeTruthy();
		fireEvent.click(button("Low, 1"));
		expect(screen.getAllByRole("listitem")).toHaveLength(1);
	});
	it("a new item needs three names, a unit and a person", async () => {
		tab("Items");
		fireEvent.click(button("Add item"));
		const type = (l, v) => fireEvent.change(screen.getByLabelText(l), { target: { value: v } });
		type("Burmese name", "က"); type("English name", "A"); type("Vendor", "v1"); type("Counted by", "p2");
		expect(button("Save").disabled).toBe(true);
		type("Thai name", "ก");
		expect(button("Save").disabled).toBe(false);
		type("Unit", "other");
		expect(button("Save").disabled).toBe(true);
		type("Unit name", "ချောင်း");
		type("How it's counted", "num");
		type("Always keep", "12");
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.saveItem).toHaveBeenCalled());
		expect(h.saveItem.mock.calls[0][0]).toMatchObject({ name_my: "က", name_en: "A", name_th: "ก", unit: "ချောင်း", buy_unit: null, pack_size: 1, kind: "num", target: 12, vendor_id: "v1", employee_id: "p2" });
	});
	it("the unit of an item can be changed, and bought in another one", async () => {
		tab("Items");
		fireEvent.click(screen.getByRole("button", { name: /egg/ }));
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
		fireEvent.click(screen.getByRole("button", { name: /egg/ }));
		const buy = (v) => fireEvent.change(screen.getByLabelText("Bought by"), { target: { value: v } });
		buy("tray");
		buy("same");
		expect(button("Save").disabled).toBe(false);
		buy("tray");
		fireEvent.change(screen.getByLabelText("How it's counted"), { target: { value: "words" } });
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.saveItem.mock.calls[0][0]).toMatchObject({ buy_unit: "tray", pack_size: 1, kind: "words" }));
	});
	it("removing asks first and keeps the old orders", () => {
		tab("Items");
		fireEvent.click(screen.getByRole("button", { name: /egg/ }));
		fireEvent.click(button("Delete"));
		expect(window.confirm).toHaveBeenCalled();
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
		fireEvent.click(screen.getByRole("button", { name: /^Makro/ }));
		expect(screen.queryByLabelText("Text before the list")).toBeNull();
		fireEvent.change(screen.getByLabelText("How you order"), { target: { value: "msg" } });
		fireEvent.change(screen.getByLabelText("Text before the list"), { target: { value: "Hi" } });
		fireEvent.click(button("Mon"));
		fireEvent.click(button("Save"));
		expect(h.saveVendor.mock.calls[0][0]).toMatchObject({ id: "v1", by_message: true, intro: "Hi", days: [1, 3, 6] });
	});
	it("each vendor has its sound, which can be tried on the shop speaker", async () => {
		tab("Vendors");
		fireEvent.click(screen.getByRole("button", { name: /^Veg/ }));
		fireEvent.change(screen.getByLabelText("Sound when it's here"), { target: { value: "veg" } });
		h.play = vi.fn(async () => ({ success: false }));
		fireEvent.click(button("Play in shop"));
		await waitFor(() => expect(h.play).toHaveBeenCalledWith("veg", "Veg"));
		fireEvent.click(button("Save"));
		expect(h.saveVendor.mock.calls[0][0]).toMatchObject({ id: "v2", sound: "veg" });
	});
	it("deleting asks first; Emergency can't be opened", () => {
		tab("Vendors");
		expect(screen.queryByRole("button", { name: /^Emergency/ })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /^Veg/ }));
		window.confirm = vi.fn(() => false);
		fireEvent.click(button("Delete"));
		expect(h.deleteVendor).not.toHaveBeenCalled();
		window.confirm = vi.fn(() => true);
		fireEvent.click(button("Delete"));
		expect(h.deleteVendor).toHaveBeenCalledWith("v2");
	});
	it("who checks arrivals: whose turn is next, and choosing them", () => {
		const open = () => { render(<Buying />); fireEvent.click(screen.getByText("Vendors")); };
		open();
		expect(screen.getByText("Nobody yet, so you check them yourself")).toBeTruthy();
		cleanup();
		h.board.checkers = [{ id: "p2", name: "Ko Min" }];
		open();
		expect(screen.getByText("Next: Ko Min")).toBeTruthy();
		fireEvent.click(button(/Who checks arrivals/));
		expect(screen.queryByRole("checkbox", { name: "Gone" })).toBeNull();
		fireEvent.click(screen.getByRole("checkbox", { name: "Su Su" }));
		fireEvent.click(button("Save"));
		expect(h.checkers).toHaveBeenCalledWith(["p2", "p1"]);
	});
});

describe("Assign", () => {
	const drop = (dragged, person) => {
		const data = {};
		const dataTransfer = { setData: (k, v) => (data[k] = v), getData: (k) => data[k] };
		fireEvent.dragStart(screen.getByRole("checkbox", { name: new RegExp(dragged) }).closest("li"), { dataTransfer });
		fireEvent.drop(document.querySelector(`[data-person=${person}]`), { dataTransfer });
	};
	it("dragging a ticked item moves all ticked; an unticked one moves alone", () => {
		tab("Assign");
		fireEvent.click(screen.getByRole("checkbox", { name: /egg/ }));
		fireEvent.click(screen.getByRole("checkbox", { name: /herb/ }));
		drop("milk", "p1");
		expect(h.assign).toHaveBeenLastCalledWith({ milk: "p1" });
		fireEvent.click(screen.getByRole("checkbox", { name: /egg/ }));
		fireEvent.click(screen.getByRole("checkbox", { name: /herb/ }));
		drop("egg", "p2");
		expect(h.assign).toHaveBeenLastCalledWith({ egg: "p2", herb: "p2" });
	});
	it("on a phone: tick, then choose the person", () => {
		window.matchMedia = (q) => ({ matches: !q.includes("1024"), media: q, addEventListener() {}, removeEventListener() {} });
		tab("Assign");
		fireEvent.click(screen.getByRole("checkbox", { name: /egg/ }));
		fireEvent.click(button("Give 1 item to"));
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
