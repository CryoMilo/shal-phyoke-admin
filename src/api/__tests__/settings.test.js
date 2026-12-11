import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn() } }));

import { supabase } from "../../services/supabase";
import { getStaffAccess, DEFAULT_PERMISSIONS } from "../settings";
import { DEFAULT_OPENING_DAYS } from "../../constants";

const query = (data, error = null) => {
	const q = { then: (resolve, reject) => Promise.resolve({ data, error }).then(resolve, reject) };
	for (const m of ["select", "eq", "upsert", "maybeSingle"]) q[m] = () => q;
	return q;
};

describe("api/settings getStaffAccess", () => {
	it("falls back to the defaults when there is no row", async () => {
		supabase.from.mockImplementation(() => query(null));
		expect(await getStaffAccess()).toEqual({
			permissions: DEFAULT_PERMISSIONS,
			autoPrintKitchenTicket: false,
			openingDays: DEFAULT_OPENING_DAYS,
		});
	});

	it("keeps stored values and fills missing ones", async () => {
		supabase.from.mockImplementation(() => query({ value: { autoPrintKitchenTicket: true } }));
		const s = await getStaffAccess();
		expect(s.autoPrintKitchenTicket).toBe(true);
		expect(s.permissions).toEqual(DEFAULT_PERMISSIONS);
	});
});

describe("DEFAULT_PERMISSIONS", () => {
	it("no longer lists the Combos page (combos live on Menu)", () => {
		expect(DEFAULT_PERMISSIONS.admin).not.toContain("/combo-manager");
		expect(DEFAULT_PERMISSIONS.staff).not.toContain("/combo-manager");
	});
});
