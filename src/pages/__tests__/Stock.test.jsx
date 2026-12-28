// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { h, write } = vi.hoisted(() => {
	const h = { mine: null, em: null, params: {}, go: null, saveCount: null, saveArrival: null, send: null, add: null, pass: null, qty: null, enabled: null, role: "staff", path: "/orders" };
	return { h, write: (key) => () => ({ isPending: false, mutate: (v, o) => h[key](v).then(() => o?.onSuccess?.(), () => {}) }) };
});
vi.mock("../../queries/buying", () => ({
	useMine: ({ enabled = true } = {}) => { h.enabled = enabled; return { data: enabled ? h.mine : undefined, refetch: vi.fn() }; },
	useEmergency: () => ({ data: h.em, refetch: vi.fn() }),
	useSaveCount: write("saveCount"), useSaveArrival: write("saveArrival"), useSendArrival: write("send"),
	useAddEmergency: write("add"), usePassEmergency: write("pass"), useEmergencyQty: write("qty"),
}));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ role: h.role }) }));
vi.mock("@tanstack/react-router", () => ({
	Link: ({ to, params, children, ...p }) => <a href={Object.entries(params ?? {}).reduce((s, [k, v]) => s.replace(`$${k}`, v), to)} {...p}>{children}</a>,
	useNavigate: () => h.go, useParams: () => h.params, useLocation: () => ({ pathname: h.path }),
}));
import Stock from "../Stock";
import { CountPage } from "../../components/buying/CountPage";
import { StaffArrivalPage } from "../../components/buying/ArrivalPage";
import { StaffEmergencyPage } from "../../components/buying/EmergencyPage";
import { TaskCards } from "../../components/buying/TaskCards";

const line = (x) => ({ item: x.my, en: x.my, unit: "kg", kind: "num", target: 10, parts: null, place: "Fridge", left_parts: null, counted: false, from_name: null, from_reason: null, ...x });
const button = (name) => screen.getByRole("button", { name });
const row = (name) => within(screen.getByRole("group", { name }));

beforeEach(() => {
	localStorage.clear();
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} });
	Element.prototype.scrollIntoView = vi.fn();
	const ok = () => vi.fn(async () => {});
	Object.assign(h, { params: { roundId: "r1" }, go: vi.fn(), role: "staff", path: "/orders", saveCount: ok(), saveArrival: ok(), send: ok(), add: ok(), pass: ok(), qty: ok() });
	h.mine = {
		me: "p1",
		rounds: [{ id: "r1", vendor: "Makro", count_by: null, lines: [line({ my: "Leg", parts: ["raw", "done"] }), line({ my: "Oil", kind: "steps", target: 2, unit: "box" }), line({ my: "Herb", kind: "words", from_name: "Nilar", from_reason: "off" })] }],
		arrivals: [{ round: "r1", vendor: "Veg", arrives_at: new Date().toISOString(), lines: [{ item: "a", my: "Potato", unit: "kg", ordered: 16 }, { item: "b", my: "Cabbage", unit: "piece", ordered: 8 }] }],
		emergency: null, coming: [{ vendor: "Packaging", count_on: "2031-01-04", count_by: "22:00" }], people: [{ id: "p2", name: "Ko Min" }],
	};
	h.em = {
		id: "e1", state: "counting", me: "p1",
		items: [{ item: "o", my: "ဆီ", unit: "box", qty: 2, added_name: "Ko Min" }],
		people: [{ id: "p1", name: "Su Su", answer: null }, { id: "p2", name: "Ko Min", answer: "added", by_name: "Ko Min" }, { id: "p3", name: "Aye", answer: null }, { id: "p4", name: "Hla", answer: "passed", by_name: "Ko Min" }],
		choices: [{ item: "egg", my: "ကြက်ဥ", en: "Eggs", th: "ไข่ไก่", who: "Su Su" }, { item: "milk", my: "နို့", en: "Milk", th: "นม", who: "Aye" }],
	};
});
afterEach(cleanup);

describe("Counting", () => {
	const fill = () => {
		fireEvent.change(screen.getByLabelText("Leg raw left"), { target: { value: "5" } });
		fireEvent.click(row("Leg done").getByRole("button", { name: "ကုန်" }));
		fireEvent.click(row("Oil").getByRole("button", { name: "2+" }));
		fireEvent.click(row("Herb").getByRole("button", { name: "နည်း" }));
	};
	it("walks to the next open item, then saves everything", async () => {
		render(<CountPage />);
		fireEvent.click(button("Next: Leg"));
		expect(h.saveCount).not.toHaveBeenCalled();
		expect(screen.getByText("From Nilar, off today")).toBeTruthy();
		fill();
		expect(screen.getByText("3 of 3")).toBeTruthy();
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/" }));
		expect(h.saveCount).toHaveBeenCalledWith({ round: "r1", counts: [{ item: "Leg", parts: ["5", "0"] }, { item: "Oil", parts: ["2+"] }, { item: "Herb", parts: ["low"] }] });
		expect(localStorage.length).toBe(0);
	});
	it("keeps what was typed after a reload and after a failed save", async () => {
		h.saveCount = vi.fn(async () => { throw new Error("x"); });
		render(<CountPage />);
		fill();
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.saveCount).toHaveBeenCalled());
		cleanup();
		render(<CountPage />);
		expect(screen.getByLabelText("Leg raw left").value).toBe("5");
		expect(h.go).not.toHaveBeenCalled();
	});
	it("a round that is gone says so", () => {
		h.params = { roundId: "zz" };
		render(<CountPage />);
		expect(screen.getByText("Nothing to count here")).toBeTruthy();
	});
});

describe("Arrivals", () => {
	it("saves what came, and 0 for what didn't", async () => {
		render(<StaffArrivalPage />);
		fireEvent.click(screen.getByRole("checkbox", { name: "Came: Potato" }));
		fireEvent.click(button("Change amount of Potato"));
		fireEvent.click(button("Less"));
		fireEvent.click(button("Save, 1 didn't come"));
		await waitFor(() => expect(h.saveArrival).toHaveBeenCalledWith({ round: "r1", lines: [{ item: "a", came: 15 }, { item: "b", came: 0 }] }));
	});
	it("nothing came asks first", async () => {
		render(<StaffArrivalPage />);
		fireEvent.click(button("Nothing came"));
		expect(h.saveArrival).not.toHaveBeenCalled();
		fireEvent.click(button("Yes, nothing came"));
		await waitFor(() => expect(h.saveArrival.mock.calls[0][0].lines.map((l) => l.came)).toEqual([0, 0]));
	});
	it("sends my list to someone who is here", async () => {
		render(<StaffArrivalPage />);
		fireEvent.click(button("Send to someone"));
		fireEvent.click(button("Ko Min"));
		await waitFor(() => expect(h.send).toHaveBeenCalledWith({ round: "r1", to: "p2" }));
	});
});

describe("Emergency order", () => {
	it("shows who answered and passes for one or for all left", () => {
		render(<StaffEmergencyPage />);
		expect(screen.getByText("2 of 4")).toBeTruthy();
		expect(screen.getByText("Passed by Ko Min")).toBeTruthy();
		fireEvent.click(button("Pass for Aye"));
		expect(h.pass).toHaveBeenCalledWith(["p3"]);
		fireEvent.click(button("Pass for all 2 left"));
		expect(h.pass).toHaveBeenLastCalledWith(["p1", "p3"]);
	});
	it("adds an item found by its Thai name", () => {
		render(<StaffEmergencyPage />);
		fireEvent.click(button("Add item"));
		fireEvent.change(screen.getByLabelText("Search items"), { target: { value: "ไข่" } });
		expect(screen.queryByRole("checkbox", { name: /နို့/ })).toBeNull();
		fireEvent.click(screen.getByRole("checkbox", { name: /ကြက်ဥ/ }));
		fireEvent.click(button("Add 1 item"));
		expect(h.add).toHaveBeenCalledWith(["egg"]);
	});
	it("none open: a way back instead of an empty page", () => {
		h.em = { ...h.em, id: null, items: [], people: [] };
		render(<StaffEmergencyPage />);
		expect(screen.getByText("No emergency order is open")).toBeTruthy();
	});
});

describe("Stock page and cards", () => {
	it("lists what is coming and starts an emergency order", async () => {
		render(<Stock />);
		expect(screen.getByText("Count now")).toBeTruthy();
		expect(screen.getByText("Count Sat 4 Jan, before 22:00")).toBeTruthy();
		fireEvent.click(button("Something ran out"));
		fireEvent.click(screen.getByRole("checkbox", { name: /ကြက်ဥ/ }));
		fireEvent.click(button("Add 1 item"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/stock/emergency" }));
	});
	it("cards show on any page for staff, and nobody else asks for them", () => {
		render(<TaskCards />);
		expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/stock/count/r1", "/stock/count/r1", "/stock/arrival/r1"]);
		cleanup();
		for (const role of ["admin", "device"]) {
			h.role = role;
			render(<TaskCards />);
			expect(h.enabled).toBe(false);
			expect(screen.queryAllByRole("link")).toEqual([]);
			cleanup();
		}
	});
});
