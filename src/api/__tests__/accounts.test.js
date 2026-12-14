import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { functions: { invoke: vi.fn() } } }));

import { supabase } from "../../services/supabase";
import { accountAction, isLocked } from "../accounts";

describe("api/accounts accountAction", () => {
	it("sends the action and its params to staff-accounts", async () => {
		supabase.functions.invoke.mockResolvedValue({ data: { ok: true }, error: null });
		expect(await accountAction("reset_pin", { account_id: "a1", pin: "123456" })).toEqual({ ok: true });
		expect(supabase.functions.invoke).toHaveBeenCalledWith("staff-accounts", {
			body: { action: "reset_pin", account_id: "a1", pin: "123456" },
		});
	});

	it("throws the server's own message", async () => {
		supabase.functions.invoke.mockResolvedValue({
			data: null,
			error: { context: { json: () => Promise.resolve({ error: "Wrong PIN" }) } },
		});
		await expect(accountAction("change_own_pin", {})).rejects.toMatchObject({ name: "ApiError", message: "Wrong PIN" });
	});

	it("says so when the server can't be reached", async () => {
		supabase.functions.invoke.mockResolvedValue({ data: null, error: { context: {} } });
		await expect(accountAction("list", {})).rejects.toThrow("Could not reach the server. Check your connection.");
	});

	it("isLocked is true only while locked_until is in the future", () => {
		expect(isLocked({ locked_until: new Date(Date.now() + 60_000).toISOString() })).toBe(true);
		expect(isLocked({ locked_until: new Date(Date.now() - 60_000).toISOString() })).toBe(false);
		expect(isLocked(null)).toBe(false);
	});
});
