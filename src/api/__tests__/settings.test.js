import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn() } }));

import { supabase } from "../../services/supabase";
import { getStaffAccess, saveScheduled, saveStaffAccess, DEFAULT_PERMISSIONS } from "../settings";
import { DEFAULT_OPENING_DAYS } from "../../constants";

const query = (data, error = null) => {
	const q = { then: (resolve, reject) => Promise.resolve({ data, error }).then(resolve, reject) };
	for (const m of ["select", "eq", "upsert", "maybeSingle", "update"]) q[m] = () => q;
	q.insert = (row) => ((q.inserted = row), q);
	return q;
};

describe("api/settings getStaffAccess", () => {
	it("falls back to the defaults when there is no row", async () => {
		supabase.from.mockImplementation(() => query(null));
		expect(await getStaffAccess()).toEqual({
			permissions: DEFAULT_PERMISSIONS,
			openingDays: DEFAULT_OPENING_DAYS,
			autoPrintKitchenTicket: false,
		});
	});

	it("keeps stored values and fills missing ones", async () => {
		supabase.from.mockImplementation(() => query({ value: { openingDays: [1, 2] } }));
		const s = await getStaffAccess();
		expect(s.openingDays).toEqual([1, 2]);
		expect(s.permissions).toEqual(DEFAULT_PERMISSIONS);
	});
});

describe("api/settings saveStaffAccess", () => {
	it("changes only what it is given: without autoPrintKitchenTicket no order prints", async () => {
		const q = query({ value: { autoPrintKitchenTicket: true, openingDays: [1], permissions: DEFAULT_PERMISSIONS } });
		q.upsert = (row) => ((q.saved = row), q);
		supabase.from.mockImplementation(() => q);
		const after = { autoPrintKitchenTicket: true, openingDays: [1, 2], permissions: DEFAULT_PERMISSIONS };
		const cached = await saveStaffAccess({ openingDays: [1, 2] });
		expect(q.saved.value).toEqual(after);
		expect(cached.autoPrintKitchenTicket).toBe(true);
	});
});

describe("DEFAULT_PERMISSIONS", () => {
	it("no longer lists the Combos page (combos live on Menu)", () => {
		expect(DEFAULT_PERMISSIONS.admin).not.toContain("/combo-manager");
		expect(DEFAULT_PERMISSIONS.staff).not.toContain("/combo-manager");
	});
});

describe("api/settings saveScheduled", () => {
	it("reads the date and time as Bangkok time", async () => {
		const q = query(null);
		supabase.from.mockImplementation(() => q);
		await saveScheduled({ bot: "latte", chat: "staff", text: " Hi ", date: "2026-12-24", time: "09:00" });
		expect(q.inserted).toEqual({ bot: "latte", chat: "staff", text: "Hi", send_at: "2026-12-24T02:00:00.000Z" });
	});
});
