// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { h, write } = vi.hoisted(() => {
	const h = { mine: null, em: null, params: {}, go: null, saveCount: null, saveArrival: null, take: null, back: null, add: null, pass: null, qty: null, enabled: null, role: "staff", path: "/orders" };
	return { h, write: (key) => () => ({ isPending: false, mutate: (v, o) => h[key](v).then(() => o?.onSuccess?.(), () => {}) }) };
});
vi.mock("../../queries/buying", () => ({
	useMine: ({ enabled = true } = {}) => { h.enabled = enabled; return { data: enabled ? h.mine : undefined, refetch: vi.fn() }; },
	useEmergency: () => ({ data: h.em, refetch: vi.fn() }),
	useSaveCount: write("saveCount"), useSaveArrival: write("saveArrival"), useVolunteer: write("take"), useGiveBack: write("back"),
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
import { VolunteerPage } from "../../components/buying/VolunteerPage";
import { TaskCards } from "../../components/buying/TaskCards";

const line = (x) => ({ item: x.my, en: x.my, unit: "kg", kind: "num", target: 10, parts: null, place: "Fridge", left_parts: null, counted: false, buy: false, helping: false, person: "p1", from_name: "Su Su", ...x });
const person = (x) => ({ items: 2, open: 2, free: 2, done: false, off: false, gone: false, helpers: [], mine: false, ...x });
const button = (name) => screen.getByRole("button", { name });
const row = (name) => within(screen.getByRole("group", { name }));

beforeEach(() => {
	localStorage.clear();
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} });
	Element.prototype.scrollIntoView = vi.fn();
	const ok = () => vi.fn(async () => {});
	Object.assign(h, { params: { roundId: "r1" }, go: vi.fn(), role: "staff", path: "/orders", saveCount: ok(), saveArrival: ok(), take: ok(), back: ok(), add: ok(), pass: ok(), qty: ok() });
	h.mine = {
		me: "p1",
		rounds: [{ id: "r1", vendor: "Makro", count_by: null, lines: [line({ my: "Leg", parts: ["raw", "done"] }), line({ my: "Oil", kind: "steps", target: 2, unit: "box" }), line({ my: "Herb", kind: "words", helping: true, person: "p2", from_name: "Nilar" })] }],
		arrivals: [{ round: "r1", vendor: "Veg", arrives_at: new Date().toISOString(), lines: [{ item: "a", my: "Potato", unit: "kg", ordered: 16 }, { item: "b", my: "Cabbage", unit: "piece", ordered: 8 }] }],
		emergency: null, coming: [{ vendor: "Packaging", count_on: "2031-01-04", count_by: "22:00" }], items: [
			{ item: "leg", my: "Leg", unit: "kg", kind: "num", parts: ["raw", "done"], emergency: false, vendor: "Makro", left_parts: ["5", "7"] },
			{ item: "oil", my: "Oil", unit: "box", kind: "steps", parts: null, emergency: true, vendor: "Makro", left_parts: null },
			{ item: "cup", my: "Cup", unit: "pack", kind: "steps", parts: null, emergency: false, vendor: "Packaging", left_parts: ["1"] },
		],
		help: [
			{ round: "r1", state: "counting", vendor: "Makro", arrives_at: null, people: [person({ id: "p2", name: "Nilar", off: true, helpers: ["Su Su"], mine: true, free: 0 }), person({ id: "p3", name: "Ko Min", off: true }), person({ id: "p4", name: "Aye", open: 0, free: 0 }), person({ id: "p5", name: "Hla", free: 0, helpers: ["Aye"] })] },
			{ round: "r2", state: "ordered", vendor: "Veg", arrives_at: new Date().toISOString(), people: [person({ id: null, name: "Nobody", gone: true, open: 1, free: 1 })] },
		],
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
		expect(screen.getByText("For Nilar, you volunteered")).toBeTruthy();
		fill();
		fireEvent.click(button("Buy Oil for sure"));
		expect(button("Buy Oil for sure").getAttribute("aria-pressed")).toBe("true");
		expect(screen.getByText("3 of 3")).toBeTruthy();
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/" }));
		expect(h.saveCount).toHaveBeenCalledWith({ round: "r1", counts: [{ item: "Leg", parts: ["5", "0"], buy: false }, { item: "Oil", parts: ["2+"], buy: true }, { item: "Herb", parts: ["low"], buy: false }] });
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
	it("gives back what I volunteered for, until it is counted", () => {
		render(<CountPage />);
		fireEvent.click(button("Give back"));
		expect(h.back).toHaveBeenCalledWith({ round: "r1", person: "p2" });
		cleanup();
		h.mine.rounds[0].lines[2].counted = true;
		render(<CountPage />);
		expect(screen.queryByRole("button", { name: "Give back" })).toBeNull();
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
	it("someone else's items are apart, and can be given back", () => {
		Object.assign(h.mine.arrivals[0].lines[1], { helping: true, person: "p2", from_name: "Nilar" });
		render(<StaffArrivalPage />);
		expect(screen.getByText("For Nilar, you volunteered")).toBeTruthy();
		fireEvent.click(button("Give back"));
		expect(h.back).toHaveBeenCalledWith({ round: "r1", person: "p2" });
		fireEvent.click(button("Volunteer for others"));
		expect(h.go).toHaveBeenCalledWith({ to: "/stock/volunteer" });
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

describe("Volunteering", () => {
	it("says who has what, and takes over the rest", async () => {
		render(<VolunteerPage />);
		expect(screen.getByText("You are counting these")).toBeTruthy();
		expect(screen.getByText("Aye is counting these")).toBeTruthy();
		expect(screen.getByText("Counted")).toBeTruthy();
		expect(screen.getAllByRole("button")).toHaveLength(2);
		fireEvent.click(button("Volunteer for Ko Min, Makro"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/stock/count/$roundId", params: { roundId: "r1" } }));
		expect(h.take).toHaveBeenCalledWith({ round: "r1", person: "p3" });
	});
	it("arrivals too, also items nobody has", async () => {
		render(<VolunteerPage />);
		fireEvent.click(button("Volunteer for Nobody, Veg"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/stock/arrival/$roundId", params: { roundId: "r2" } }));
		expect(h.take).toHaveBeenCalledWith({ round: "r2", person: null });
	});
	it("nothing open says so", () => {
		h.mine.help = [];
		render(<VolunteerPage />);
		expect(screen.getByText("Nobody needs help now")).toBeTruthy();
	});
});

describe("My items and cards", () => {
	it("my own items by vendor, with the last count", () => {
		render(<Stock />);
		expect(screen.getByText("3 items")).toBeTruthy();
		expect(screen.getByText("12 kg at the last count")).toBeTruthy();
		expect(screen.getByText("Not counted yet")).toBeTruthy();
		expect(screen.getByText("Count now")).toBeTruthy();
		expect(screen.getByText("Count Sat 4 Jan, before 22:00")).toBeTruthy();
	});
	it("a saved count can still be opened and changed", () => {
		h.mine.rounds[0].lines.forEach((l) => (l.counted = true));
		render(<Stock />);
		expect(screen.getByRole("link", { name: "Counted, change it" }).getAttribute("href")).toBe("/stock/count/r1");
	});
	it("Ran out starts the emergency order, only for items that can be bought that way", async () => {
		render(<Stock />);
		expect(screen.queryByRole("button", { name: "Leg ran out" })).toBeNull();
		fireEvent.click(button("Oil ran out"));
		expect(h.add).not.toHaveBeenCalled();
		fireEvent.click(button("Start order"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/stock/emergency" }));
		expect(h.add).toHaveBeenCalledWith(["oil"]);
	});
	it("with one open already, it goes into that one", () => {
		h.mine.emergency = { id: "e1", names: ["Salt"], open: false };
		render(<Stock />);
		expect(button("Open emergency order")).toBeTruthy();
		fireEvent.click(button("Oil ran out"));
		expect(button("Add to order")).toBeTruthy();
	});
	it("something else is picked from everyone's list", async () => {
		render(<Stock />);
		fireEvent.click(button("Something else ran out"));
		fireEvent.click(screen.getByRole("checkbox", { name: /ကြက်ဥ/ }));
		fireEvent.click(button("Add 1 item"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/stock/emergency" }));
	});
	it("cards show on any page for staff, and nobody else asks for them", () => {
		render(<TaskCards />);
		expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/stock/count/r1", "/stock/volunteer", "/stock/arrival/r1"]);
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
