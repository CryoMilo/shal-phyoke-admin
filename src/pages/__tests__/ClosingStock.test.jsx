// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";

const h = vi.hoisted(() => ({ admin: false, sheet: null, save: null, saveItems: null, refetch: null, items: [], error: null }));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ isAdmin: h.admin }) }));
vi.mock("../../queries/closing", () => ({
	useClosingSheet: () => ({ data: h.sheet, error: h.error, refetch: h.refetch }),
	useSaveClosing: () => ({ mutateAsync: h.save, isPending: false }),
	useClosingItems: () => ({ data: h.items, refetch: vi.fn() }),
	useClosingReports: () => ({ data: [], refetch: vi.fn() }),
	useSaveClosingItems: () => ({ mutateAsync: h.saveItems, mutate: h.saveItems, isPending: false }),
}));
vi.mock("../../queries/settings", () => ({ useStaffAccess: () => ({ data: { openingDays: [0, 1, 2, 3, 4, 5, 6] } }) }));
vi.mock("../../queries/menu", () => ({ useMenu: () => ({ data: { shared: [{ id: "s1", name_burmese: "Drum", counted: true }], active: [] } }) }));
vi.mock("@tanstack/react-router", () => ({ useBlocker: () => {} }));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("../../utils/toastUtils", () => ({ showToast: toast }));
import ClosingStock from "../ClosingStock";
import { shopDay } from "../../components/closing/closingLogic";
vi.mock("../../utils/askFirst", () => ({ askFirst: async () => true }));

const items = [{ id: "a", name: "Drum", unit: "", app: 3 }, { id: "b", name: "Onion", unit: "kg", app: null }];
const lines = [{ id: "a", state: "left", amount: "11", unit: "", app: 3 }, { id: "b", state: "out", amount: null, unit: "kg", app: null }];
const report = { lines, saved_name: "Su Su", saved_at: "2026-12-28T14:42:00Z" };
const pick = (item, name) => fireEvent.click(within(screen.getByRole("group", { name: item })).getByRole("radio", { name }));
const button = (name) => screen.getByRole("button", { name });

beforeEach(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
	Object.assign(h, { admin: false, error: null, sheet: { day: "2026-12-28", items, report: null }, items: [], refetch: vi.fn(async () => ({ data: h.sheet })) });
	h.save = vi.fn(async () => ({ ...h.sheet, report }));
	h.saveItems = vi.fn(async () => {});
	toast.error.mockClear();
});
afterEach(cleanup);

describe("Closing stock: items counted in pots", () => {
	const row = () => within(screen.getByRole("group", { name: "Soup" }));
	const slider = () => screen.getByRole("slider");
	const key = (k, times = 1) => { for (let i = 0; i < times; i++) fireEvent.keyDown(slider(), { key: k }); };
	const chosen = () => row().getAllByRole("radio").find((r) => r.getAttribute("aria-checked") === "true")?.textContent;
	beforeEach(() => {
		window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} });
		Element.prototype.setPointerCapture = vi.fn();
		h.sheet = { day: "2026-12-28", report: null, items: [{ id: "p", name: "Soup", unit: "Pot", app: null }] };
	});

	it("ကျန် opens the pot, full; sliding down sets the amount and Done puts it in the list", async () => {
		render(<ClosingStock />);
		pick("Soup", "ကျန်");
		expect(slider().getAttribute("aria-valuetext")).toBe("1 pot");
		expect(chosen()).toBeUndefined();
		key("ArrowDown", 3);
		expect(slider().getAttribute("aria-valuetext")).toBe("1/2 pot");
		fireEvent.click(button("Done"));
		expect(screen.queryByRole("slider")).toBeNull();
		expect(chosen()).toBe("ကျန်");
		expect(button(/^Amount of Soup/).textContent).toBe("1/2pot");
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.save.mock.calls[0][0].lines).toEqual([{ id: "p", state: "left", amount: "1/2" }]));
	});

	it("dragging the pot settles on the nearest amount, and the box opens it again where it was", () => {
		render(<ClosingStock />);
		fireEvent.click(button(/^Amount of Soup/));
		const area = slider().parentElement;
		fireEvent.pointerDown(area, { clientY: 62, pointerId: 1 });
		fireEvent.pointerMove(area, { clientY: 205, pointerId: 1 });
		fireEvent.pointerUp(area, { pointerId: 1 });
		expect(slider().getAttribute("aria-valuetext")).toBe("1/3 pot");
		fireEvent.pointerMove(area, { clientY: 62, pointerId: 1 });
		expect(slider().getAttribute("aria-valuetext")).toBe("1/3 pot");
		fireEvent.click(button("Done"));
		fireEvent.click(button(/^Amount of Soup/));
		expect(slider().getAttribute("aria-valuetext")).toBe("1/3 pot");
	});

	it("an empty pot is ကုန်, Cancel changes nothing, and ကုန် needs no pot", () => {
		render(<ClosingStock />);
		pick("Soup", "ကျန်");
		key("Home");
		fireEvent.click(button("Cancel"));
		expect(chosen()).toBeUndefined();
		pick("Soup", "ကျန်");
		key("Home");
		expect(slider().getAttribute("aria-valuetext")).toBe("Empty");
		fireEvent.click(button("Done"));
		expect(chosen()).toBe("ကုန်");
		pick("Soup", "ကျန်");
		key("End");
		fireEvent.click(button("Done"));
		expect(button(/^Amount of Soup/).textContent).toBe("1pot");
		pick("Soup", "ကုန်");
		expect(screen.queryByRole("slider")).toBeNull();
		expect(button(/^Amount of Soup/).textContent).toBe("Amountpot");
	});
});

describe("Closing stock for staff", () => {
	it("tapping an amount box offers fractions for that item only, and they stay until another box", async () => {
		render(<ClosingStock />);
		const row = (name) => screen.queryByRole("group", { name: `Fraction of ${name}` });
		expect(row("Drum")).toBeNull();
		expect(screen.getByLabelText("Amount of Drum").getAttribute("inputmode")).toBe("decimal");
		fireEvent.focus(screen.getByLabelText("Amount of Drum"));
		fireEvent.click(within(row("Drum")).getByRole("button", { name: "1/3" }));
		expect(screen.getByLabelText("Amount of Drum").value).toBe("1/3");
		expect(within(row("Drum")).getByRole("button", { name: "1/3" }).getAttribute("aria-pressed")).toBe("true");
		fireEvent.blur(screen.getByLabelText("Amount of Drum"));
		pick("Drum", "ကျန်");
		expect(row("Drum")).toBeTruthy();
		fireEvent.focus(screen.getByLabelText("Amount of Onion"));
		expect(row("Drum")).toBeNull();
		fireEvent.change(screen.getByLabelText("Amount of Onion"), { target: { value: "2" } });
		fireEvent.click(within(row("Onion")).getByRole("button", { name: "1/2" }));
		pick("Onion", "ကျန်");
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.save.mock.calls[0][0].lines).toEqual([{ id: "a", state: "left", amount: "1/3" }, { id: "b", state: "left", amount: "2 1/2" }]));
	});

	it("offers only ကုန် and ကျန်; an old report's – is kept until someone changes it", async () => {
		h.sheet = { ...h.sheet, report: { ...report, lines: [{ ...lines[0], state: "none", amount: null }, lines[1]] } };
		render(<ClosingStock />);
		expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["ကုန်", "ကျန်", "ကုန်", "ကျန်"]);
		pick("Onion", "ကျန်");
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.save.mock.calls[0][0].lines).toMatchObject([{ id: "a", state: "none", amount: null }, { id: "b", state: "left" }]));
	});

	it("nothing is filled in for them, and the app's number shows only where there is one", () => {
		render(<ClosingStock />);
		expect(screen.getByText("Mon 28 Dec")).toBeTruthy();
		expect(screen.getByText("0 of 2 filled in")).toBeTruthy();
		expect(screen.getAllByRole("radio").every((r) => r.getAttribute("aria-checked") === "false")).toBe(true);
		expect(screen.getAllByText(/^App:/)).toHaveLength(1);
		expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
	});

	it("won't save until every item is answered, then sends the answers and shows who saved", async () => {
		render(<ClosingStock />);
		pick("Drum", "ကျန်");
		fireEvent.change(screen.getByLabelText("Amount of Drum"), { target: { value: "၁၁" } });
		fireEvent.click(button("Save"));
		expect(toast.error).toHaveBeenCalledWith("Onion is not filled in yet");
		expect(h.save).not.toHaveBeenCalled();
		pick("Onion", "ကုန်");
		fireEvent.click(button("Save"));
		expect(h.save).toHaveBeenCalledWith({ day: "2026-12-28", lines: [{ id: "a", state: "left", amount: "11" }, { id: "b", state: "out", amount: null }], seen: undefined });
		await waitFor(() => expect(screen.getByText("Saved by Su Su, 21:42")).toBeTruthy());
		expect(button("Saved").disabled).toBe(true);
	});

	it("a saved report can be corrected", () => {
		h.sheet = { ...h.sheet, report };
		render(<ClosingStock />);
		expect(button("Saved").disabled).toBe(true);
		pick("Drum", "ကုန်");
		fireEvent.click(button("Save"));
		expect(h.save.mock.calls[0][0]).toMatchObject({ seen: report.saved_at, lines: [{ id: "a", state: "out" }, { id: "b" }] });
	});

	it("words are not an amount", () => {
		h.sheet = { ...h.sheet, report };
		render(<ClosingStock />);
		fireEvent.change(screen.getByLabelText("Amount of Drum"), { target: { value: "lots" } });
		fireEvent.click(button("Save"));
		expect(toast.error).toHaveBeenCalledWith("Drum: use a number like 3, 1.5 or 1/3");
	});

	it("when someone saved first, their report comes up; a lost connection keeps what was typed", async () => {
		h.save = vi.fn(async () => Promise.reject(new Error("no")));
		render(<ClosingStock />);
		pick("Drum", "ကုန်");
		pick("Onion", "ကုန်");
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.refetch).toHaveBeenCalled());
		expect(screen.getByText("2 of 2 filled in")).toBeTruthy();
		h.sheet = { ...h.sheet, report };
		fireEvent.click(button("Save"));
		await waitFor(() => expect(screen.getByText("Saved by Su Su, 21:42")).toBeTruthy());
		expect(screen.getByLabelText("Amount of Drum").value).toBe("11");
	});
});

describe("Closing stock for admins", () => {
	beforeEach(() => {
		h.admin = true;
		h.sheet = { day: shopDay(), items, report };
		h.items = [{ id: "a", name: "Drum", unit: "", position: 1, stock_kind: "shared", stock_id: "s1", removed_at: null }, { id: "b", name: "Onion", unit: "kg", position: 2, stock_kind: null, stock_id: null, removed_at: null }];
	});

	it("phones show a day as rows, not a table, and Edit opens it", () => {
		render(<ClosingStock />);
		expect(screen.queryByRole("table")).toBeNull();
		expect(screen.getByText("App 3")).toBeTruthy();
		expect(button("Next day").disabled).toBe(true);
		fireEvent.click(button("Edit"));
		expect(screen.getByLabelText("Amount of Drum").value).toBe("11");
		fireEvent.click(button("Cancel"));
		expect(button("Edit")).toBeTruthy();
	});

	it("a missed day can be filled in", () => {
		h.sheet = { ...h.sheet, report: null };
		render(<ClosingStock />);
		expect(screen.getByText("Not filled in")).toBeTruthy();
		fireEvent.click(button("Fill it in"));
		expect(screen.getByText("0 of 2 filled in")).toBeTruthy();
	});

	it("computers show the week as a table", () => {
		window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} });
		render(<ClosingStock />);
		expect(screen.getByRole("table")).toBeTruthy();
		expect(screen.getAllByRole("button", { name: /^Fill in/ })).toHaveLength(7);
	});

	it("items: move, edit, add and remove", async () => {
		render(<ClosingStock />);
		fireEvent.click(screen.getByRole("radio", { name: "Items" }));
		fireEvent.keyDown(button("Move Drum"), { key: "ArrowDown" });
		expect(h.saveItems.mock.calls[0][0].map((i) => [i.id, i.position])).toEqual([["b", 1], ["a", 2]]);

		fireEvent.click(screen.getByText("App number from Drum"));
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Drumstick " } });
		fireEvent.click(button("Save"));
		expect(h.saveItems.mock.calls[1][0]).toEqual([{ ...h.items[0], name: "Drumstick" }]);
		await waitFor(() => expect(screen.queryByText("Edit item")).toBeNull());

		fireEvent.click(button("Add item"));
		expect(button("Save").disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Rice" } });
		fireEvent.click(button("Save"));
		expect(h.saveItems.mock.calls[2][0]).toEqual([{ name: "Rice", unit: "", stock_kind: null, stock_id: null, position: 3 }]);
		await waitFor(() => expect(screen.queryByText("Add item")).toBeNull());

		fireEvent.click(screen.getByText("Onion"));
		fireEvent.click(button("Remove"));
		await waitFor(() => expect(h.saveItems).toHaveBeenCalledTimes(4));
		expect(h.saveItems.mock.calls[3][0][0]).toMatchObject({ id: "b", removed_at: expect.any(String) });
	});
});
