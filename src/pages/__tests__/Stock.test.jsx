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
import { setUnits } from "../../components/buying/units";
import { SOME_UNITS } from "../../components/buying/__tests__/someUnits";
import Stock from "../Stock";
import { CountPage } from "../../components/buying/CountPage";
import { ComingPage, StaffArrivalPage } from "../../components/buying/ArrivalPage";
import { StaffEmergencyPage } from "../../components/buying/EmergencyPage";
import { VolunteerPage } from "../../components/buying/VolunteerPage";
import { TaskCards } from "../../components/buying/TaskCards";
import { useLanguage } from "../../i18n/language";

setUnits(SOME_UNITS);
const line = (x) => ({ item: x.my, en: x.my, unit: "kg", kind: "num", target: 10, parts: null, place: "Fridge", left_parts: null, counted: false, buy: false, helping: false, person: "p1", from_name: "Su Su", ...x });
const person = (x) => ({ items: 2, open: 2, free: 2, done: false, off: false, gone: false, helpers: [], mine: false, ...x });
const button = (name) => screen.getByRole("button", { name });
const row = (name) => within(screen.getByRole("group", { name }));

beforeEach(() => {
	useLanguage.setState({ chosen: "en" });
	localStorage.clear();
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} });
	Element.prototype.scrollIntoView = vi.fn();
	const ok = () => vi.fn(async () => {});
	Object.assign(h, { params: { roundId: "r1" }, go: vi.fn(), role: "staff", path: "/orders", saveCount: ok(), saveArrival: ok(), take: ok(), back: ok(), add: ok(), pass: ok(), qty: ok() });
	h.mine = {
		me: "p1",
		rounds: [{ id: "r1", vendor: "Makro", count_by: null, lines: [line({ my: "Leg", parts: ["raw", "done"] }), line({ my: "Oil", kind: "steps", target: 2, unit: "box" }), line({ my: "Herb", kind: "words", helping: true, person: "p2", from_name: "Nilar" })] }],
		arrivals: [{ round: "r1", vendor: "Veg", arrives_at: new Date().toISOString(), lines: [{ item: "a", my: "Potato", unit: "kg", ordered: 16 }, { item: "b", my: "Cabbage", unit: "piece", ordered: 8 }] }],
		on_way: [{ round: "r9", vendor: "Rice noodles", arrives_at: "2099-01-07T03:00:00Z", lines: [{ item: "n", my: "Noodle", unit: "pack", ordered: 3 }] }],
		emergency: null, coming: [{ vendor: "Packaging", count_on: "2031-01-04", count_by: "22:00" }], items: [
			{ item: "leg", my: "Leg", unit: "kg", kind: "num", parts: ["raw", "done"], emergency: false, vendor: "Makro", left_parts: ["5", "7"] },
			{ item: "oil", my: "Oil", unit: "box", kind: "steps", parts: null, emergency: true, vendor: "Makro", left_parts: null },
			{ item: "cup", my: "Cup", unit: "pack", kind: "steps", parts: null, emergency: false, vendor: "Packaging", left_parts: ["1"] },
		],
		help: [
			{ round: "r1", vendor: "Makro", people: [person({ id: "p2", name: "Nilar", off: true, helpers: ["Su Su"], mine: true, free: 0 }), person({ id: "p3", name: "Ko Min", off: true }), person({ id: "p4", name: "Aye", open: 0, free: 0 }), person({ id: "p5", name: "Hla", free: 0, helpers: ["Aye"] })] },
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
		fireEvent.change(screen.getByLabelText("Leg raw left"), { target: { value: "12" } });
		fireEvent.click(row("Leg done").getByRole("button", { name: "Out" }));
		fireEvent.click(row("Oil").getByRole("button", { name: "2+" }));
		fireEvent.click(row("Herb").getByRole("button", { name: "Low" }));
	};
	it("walks to the next open item, then saves everything", async () => {
		render(<CountPage />);
		fireEvent.click(button("3 left to count"));
		expect(h.saveCount).not.toHaveBeenCalled();
		expect(screen.getByText("Nilar's items")).toBeTruthy();
		expect(screen.queryByRole("button", { name: /Buy anyway/ })).toBeNull();
		fill();
		expect(screen.getAllByText("Will be bought")).toHaveLength(1);
		expect(screen.queryByRole("button", { name: "Herb: Buy anyway" })).toBeNull();
		fireEvent.click(button("Oil: Buy anyway"));
		expect(button("Oil: Buy anyway").getAttribute("aria-pressed")).toBe("true");
		fireEvent.click(button("Save"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/" }));
		expect(h.saveCount).toHaveBeenCalledWith({ round: "r1", counts: [{ item: "Leg", parts: ["12", "0"], buy: false }, { item: "Oil", parts: ["2+"], buy: true }, { item: "Herb", parts: ["low"], buy: false }] });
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
		expect(screen.getByLabelText("Leg raw left").value).toBe("12");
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
		expect(button("Save").disabled).toBe(true);
		fireEvent.click(button("Nothing came"));
		expect(h.saveArrival).not.toHaveBeenCalled();
		fireEvent.click(button("Yes, nothing came"));
		await waitFor(() => expect(h.saveArrival.mock.calls[0][0].lines.map((l) => l.came)).toEqual([0, 0]));
	});
	it("one list, under whose items they are", () => {
		const [a, b] = h.mine.arrivals[0].lines;
		h.mine.arrivals[0].lines = [{ ...a, person: "p2", from_name: "Nilar" }, { ...b, person: "p1", from_name: "Su Su" }, { ...b, item: "c", my: "Rice", person: null, from_name: null }];
		render(<StaffArrivalPage />);
		expect(screen.getAllByRole("heading", { level: 3 }).map((x) => x.textContent)).toEqual(["Nilar", "Su Su", "Nobody"]);
		expect(screen.getAllByRole("checkbox")).toHaveLength(3);
		expect(screen.queryByRole("button", { name: "Give back" })).toBeNull();
	});
});

describe("On the way", () => {
	it("what was ordered, to read only", () => {
		h.params = { roundId: "r9" };
		render(<ComingPage />);
		expect(screen.getByText("Arrives Wed 7 Jan, 10:00")).toBeTruthy();
		expect(screen.getByText("Noodle")).toBeTruthy();
		expect(screen.getByText("3 bags")).toBeTruthy();
		expect(screen.queryAllByRole("button")).toHaveLength(0);
		expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
	});
	it("it is here meanwhile: a way back instead of an empty page", () => {
		h.params = { roundId: "zz" };
		render(<ComingPage />);
		expect(screen.getByText("Not on the way any more")).toBeTruthy();
	});
});

describe("Emergency order", () => {
	it("asks me first, and answers for the others only when asked to", () => {
		render(<StaffEmergencyPage />);
		expect(screen.getByText("Waiting for Aye")).toBeTruthy();
		expect(screen.queryByText("Hla")).toBeNull();
		fireEvent.click(button("Nothing for me"));
		expect(h.pass).toHaveBeenCalledWith(["p1"]);
		cleanup();
		Object.assign(h.em.people[0], { answer: "passed" });
		h.em.people.push({ id: "p5", name: "Zaw", answer: null });
		render(<StaffEmergencyPage />);
		expect(screen.queryByRole("button", { name: "Nothing for me" })).toBeNull();
		expect(button("Back")).toBeTruthy();
		fireEvent.click(button("Answer for them"));
		fireEvent.click(button("Nothing for Aye"));
		expect(h.pass).toHaveBeenLastCalledWith(["p3"]);
		fireEvent.click(button("Nothing for all of them"));
		expect(h.pass).toHaveBeenLastCalledWith(["p3", "p5"]);
	});
	it("everyone answered: Done", () => {
		h.em.people.forEach((p) => (p.answer = "passed"));
		render(<StaffEmergencyPage />);
		fireEvent.click(button("Done"));
		expect(h.go).toHaveBeenCalledWith({ to: "/stock" });
	});
	it("adds an item found by its Thai name", () => {
		render(<StaffEmergencyPage />);
		fireEvent.click(button("Add item"));
		fireEvent.change(screen.getByLabelText("Search"), { target: { value: "ไข่" } });
		expect(screen.queryByRole("checkbox", { name: /နို့/ })).toBeNull();
		fireEvent.click(screen.getByRole("checkbox", { name: /ကြက်ဥ/ }));
		fireEvent.click(button("Send 1 item"));
		expect(h.add).toHaveBeenCalledWith(["egg"]);
	});
	it("none open: a way back instead of an empty page", () => {
		h.em = { ...h.em, id: null, items: [], people: [] };
		render(<StaffEmergencyPage />);
		expect(screen.getByText("No emergency order is open")).toBeTruthy();
	});
});

describe("Volunteering", () => {
	it("only open work, people who are away first", async () => {
		h.mine.help[0].people.push(person({ id: "p6", name: "Zaw", free: 1 }), person({ id: null, name: "Nobody", gone: true, open: 1, free: 1 }));
		render(<VolunteerPage />);
		expect(screen.getAllByRole("heading", { level: 3 }).map((x) => x.textContent)).toEqual(["Off today", "Some items have nobody", "Working today"]);
		expect(screen.getAllByRole("button")).toHaveLength(3);
		for (const name of ["Nilar", "Aye", "Hla"]) expect(screen.queryByText(name)).toBeNull();
		fireEvent.click(button("Volunteer: Ko Min, Count 2 for Makro"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/stock/count/$roundId", params: { roundId: "r1" } }));
		expect(h.take).toHaveBeenCalledWith({ round: "r1", person: "p3" });
	});
	it("items nobody has", async () => {
		h.mine.help[0].people = [person({ id: null, name: "Nobody", gone: true, open: 1, free: 1 })];
		render(<VolunteerPage />);
		fireEvent.click(button("Volunteer: Nobody, Count 1 for Makro"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/stock/count/$roundId", params: { roundId: "r1" } }));
		expect(h.take).toHaveBeenCalledWith({ round: "r1", person: null });
	});
	it("nothing open says so", () => {
		h.mine.help = [];
		render(<VolunteerPage />);
		expect(screen.getByText("Nobody needs help now")).toBeTruthy();
	});
});

describe("My items and the line on every page", () => {
	const links = () => screen.queryAllByRole("link").map((a) => a.getAttribute("href"));
	it("what to do, then my items by vendor with the last count", () => {
		render(<Stock />);
		expect(links()).toEqual(["/stock/count/r1", "/stock/arrival/r1", "/stock/volunteer", "/stock/coming/r9"]);
		expect(screen.getByRole("heading", { name: "Coming deliveries" })).toBeTruthy();
		expect(screen.getByText("Arrives Wed 7 Jan, 10:00. 1 item")).toBeTruthy();
		for (const text of ["12 kg", "Not counted yet", "1 bag", "Packaging"]) expect(screen.getByText(text)).toBeTruthy();
		fireEvent.click(button("Volunteer for others"));
		expect(h.go).toHaveBeenCalledWith({ to: "/stock/volunteer" });
	});
	it("a saved count can still be opened and changed", () => {
		h.mine.rounds[0].lines.forEach((l) => (l.counted = true));
		render(<Stock />);
		expect(screen.getByRole("link", { name: "Counted, change it" }).getAttribute("href")).toBe("/stock/count/r1");
	});
	it("Something ran out: my own items first, everyone's one tap further", async () => {
		h.mine.items.push({ item: "egg", my: "ကြက်ဥ", unit: "piece", kind: "num", parts: null, emergency: true, vendor: "Makro", left_parts: ["5"] });
		render(<Stock />);
		fireEvent.click(button("Something ran out"));
		expect(screen.getAllByRole("checkbox")).toHaveLength(1);
		fireEvent.click(button("Show everyone's items"));
		expect(screen.getAllByRole("checkbox")).toHaveLength(2);
		fireEvent.click(screen.getByRole("checkbox", { name: /ကြက်ဥ/ }));
		expect(h.add).not.toHaveBeenCalled();
		fireEvent.click(button("Send 1 item"));
		await waitFor(() => expect(h.go).toHaveBeenCalledWith({ to: "/stock/emergency" }));
		expect(h.add).toHaveBeenCalledWith(["egg"]);
	});
	it("an emergency order I already answered can still be opened", () => {
		h.mine.emergency = { id: "e1", names: ["Salt"], open: false };
		render(<Stock />);
		fireEvent.click(button("Open emergency order"));
		expect(h.go).toHaveBeenCalledWith({ to: "/stock/emergency" });
	});
	it("one line for staff on any page: to the task, or to the list when there are more", () => {
		render(<TaskCards />);
		expect(links()).toEqual(["/stock"]);
		expect(screen.getByText("3 things to do")).toBeTruthy();
		expect(screen.getByText("First, count for Makro")).toBeTruthy();
		cleanup();
		Object.assign(h.mine, { arrivals: [], help: [] });
		render(<TaskCards />);
		expect(links()).toEqual(["/stock/count/r1"]);
		cleanup();
		h.path = "/stock/count/r1";
		render(<TaskCards />);
		expect(links()).toEqual([]);
	});
	it("nobody but staff is asked", () => {
		for (const role of ["admin", "device"]) {
			h.role = role;
			render(<TaskCards />);
			expect(h.enabled).toBe(false);
			expect(links()).toEqual([]);
			cleanup();
		}
	});
	it("staff read Burmese until they choose, admins English", () => {
		useLanguage.setState({ chosen: null });
		render(<CountPage />);
		expect(screen.getByText("ဘယ်လောက်ကျန်လဲ")).toBeTruthy();
		expect(screen.getByText("ရေခဲသေတ္တာ")).toBeTruthy();
		expect(button("စစ်စရာ 3 မျိုးကျန်သေးတယ်")).toBeTruthy();
		cleanup();
		h.role = "admin";
		render(<CountPage />);
		expect(screen.getByText("What is left?")).toBeTruthy();
	});
});
