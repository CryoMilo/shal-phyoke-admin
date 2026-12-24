// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { factsOf, groupDay, phoneId, readPlace, reported, runCheckIn } from "../checkInLogic";

afterEach(() => {
	vi.restoreAllMocks();
	localStorage.clear();
});

describe("phoneId", () => {
	it("stays the same on one phone", () => {
		const id = phoneId();
		expect(id).toMatch(/^[0-9a-f-]{36}$/);
		expect(phoneId()).toBe(id);
	});
	it("still gives an id when storage is blocked", () => {
		vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
			throw new Error("blocked");
		});
		expect(phoneId()).toMatch(/^[0-9a-f-]{36}$/);
	});
});

describe("readPlace", () => {
	const geo = (getCurrentPosition) => Object.defineProperty(navigator, "geolocation", { configurable: true, value: getCurrentPosition && { getCurrentPosition } });
	it("gives the place, or null when refused or missing", async () => {
		geo((ok) => ok({ coords: { latitude: 13.7, longitude: 100.5, accuracy: 12 } }));
		expect(await readPlace()).toEqual({ lat: 13.7, lng: 100.5, accuracy: 12 });
		geo((_ok, no) => no({ code: 1 }));
		expect(await readPlace()).toBeNull();
		geo(undefined);
		expect(await readPlace()).toBeNull();
	});
});

describe("runCheckIn", () => {
	const server = (...answers) => vi.fn(() => Promise.resolve(answers.shift()));
	it("never reads the place when the first check passes", async () => {
		const call = server("scan");
		const place = vi.fn();
		expect(await runCheckIn({ kind: "in", call, place })).toBe("scan");
		expect(call).toHaveBeenCalledExactlyOnceWith({ kind: "in", code: undefined });
		expect(place).not.toHaveBeenCalled();
	});
	it("sends the place when asked, with the scanned code", async () => {
		const call = server("locate", "done");
		expect(await runCheckIn({ kind: "out", code: "abc", call, place: async () => ({ lat: 1, lng: 2, accuracy: 3 }) })).toBe("done");
		expect(call).toHaveBeenLastCalledWith({ kind: "out", code: "abc", lat: 1, lng: 2, accuracy: 3 });
	});
	it("says so when there is no place, and never asks a third time", async () => {
		const call = server("locate", "locate");
		expect(await runCheckIn({ kind: "in", call, place: async () => null })).toBe("ask");
		expect(call).toHaveBeenLastCalledWith({ kind: "in", code: undefined, noLocation: true });
		expect(call).toHaveBeenCalledTimes(2);
	});
});

describe("groupDay", () => {
	const employees = [
		{ id: "a", name: "Aung Ko", is_active: true },
		{ id: "m", name: "Min Khant", is_active: true },
		{ id: "t", name: "Thiri", is_active: true },
		{ id: "e", name: "Ei Phyu", is_active: true },
		{ id: "x", name: "Left", is_active: false },
	];
	const row = (employee_id, kind, status = "ok") => ({ id: employee_id + kind, employee_id, kind, status, work_date: "2026-12-24", at: "2026-12-24T02:00:00Z" });
	const rows = [row("m", "in"), row("t", "in"), row("t", "out"), row("a", "in", "waiting")];
	const off = [{ employee_id: "e", kind: "day_off" }];
	const missing = [{ employee_id: "m", work_date: "2026-12-23" }];
	const names = (list) => list.map((p) => p.person.name);

	it("puts everyone in the right group", () => {
		const g = groupDay({ date: "2026-12-24", today: "2026-12-24", employees, rows, off, waiting: [rows[3]], missing });
		expect(g.waiting.map((w) => [w.type, w.person.name])).toEqual([
			["ask", "Aung Ko"],
			["missing", "Min Khant"],
		]);
		expect(names(g.in)).toEqual(["Min Khant"]);
		expect(names(g.out)).toEqual(["Thiri"]);
		expect(names(g.notIn)).toEqual(["Aung Ko"]);
		expect(names(g.off)).toEqual(["Ei Phyu"]);
	});
	it("a past day shows only that day's requests, and today shows older ones too", () => {
		const old = { ...row("t", "out", "waiting"), work_date: "2026-12-22" };
		const base = { today: "2026-12-24", employees, rows: [], off: [], waiting: [rows[3], old], missing };
		expect(groupDay({ ...base, date: "2026-12-23" }).waiting).toEqual([]);
		expect(groupDay({ ...base, date: "2026-12-22" }).waiting).toHaveLength(1);
		expect(groupDay({ ...base, date: "2026-12-24" }).waiting).toHaveLength(3);
	});
	it("someone off who came in anyway is in", () => {
		const g = groupDay({ date: "2026-12-24", today: "2026-12-24", employees, rows: [row("e", "in")], off, waiting: [], missing: [] });
		expect(names(g.in)).toEqual(["Ei Phyu"]);
		expect(g.off).toEqual([]);
	});
});

describe("words for admins", () => {
	const ask = { at: "2026-12-24T01:51:00Z", wifi_ok: false, distance_m: 4012, other_phone: false, phone_owner: null };
	it("explains a request", () => {
		expect(factsOf(ask, {})).toEqual([["Asked", "08:51"], ["Shop Wi-Fi", "Not connected"], ["Location", "About 4 km away"], ["Phone", "Their own"]]);
		expect(factsOf({ ...ask, distance_m: 420 }, {})[2]).toEqual(["Location", "About 420 m away"]);
		expect(factsOf({ ...ask, distance_m: null }, {})[2]).toEqual(["Location", "Not shared"]);
	});
	it("names whose phone it was, and leaves out a location nobody asked for", () => {
		const theirs = { ...ask, wifi_ok: true, distance_m: null, other_phone: true, phone_owner: "m" };
		expect(factsOf(theirs, { m: { name: "Min Khant" } })).toEqual([["Asked", "08:51"], ["Shop Wi-Fi", "Connected"], ["Phone", "Min Khant’s"]]);
		expect(factsOf({ ...theirs, phone_owner: null }, {})[2]).toEqual(["Phone", "Another phone"]);
	});
	it("says when the laptop last reported", () => {
		const now = new Date("2026-12-24T03:00:00Z");
		expect(reported(null, now)).toBe("The laptop hasn’t reported yet");
		expect(reported("2026-12-24T02:59:40Z", now)).toBe("Laptop reported just now");
		expect(reported("2026-12-24T02:58:50Z", now)).toBe("Laptop reported 1 minute ago");
		expect(reported("2026-12-24T02:35:00Z", now)).toBe("No report for 25 minutes");
		expect(reported("2026-12-23T23:00:00Z", now)).toBe("No report for 4 hours");
	});
});
