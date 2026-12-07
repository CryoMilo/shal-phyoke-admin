import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../services/supabase", () => ({
	supabase: {
		functions: { invoke: vi.fn() },
		auth: { setSession: vi.fn(), signOut: vi.fn(), getUser: vi.fn() },
	},
}));

import { supabase } from "../../services/supabase";
import { signInWithPin, getUserId } from "../auth";
import { ApiError } from "../client";

describe("api/auth", () => {
	beforeEach(() => vi.clearAllMocks());

	it("signInWithPin checks the PIN with staff-login, then adopts the returned session", async () => {
		supabase.functions.invoke.mockResolvedValue({ data: { access_token: "a", refresh_token: "r" }, error: null });
		supabase.auth.setSession.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
		const res = await signInWithPin("tab1", "135790");
		expect(supabase.functions.invoke).toHaveBeenCalledWith("staff-login", { body: { username: "tab1", pin: "135790" } });
		expect(supabase.auth.setSession).toHaveBeenCalledWith({ access_token: "a", refresh_token: "r" });
		expect(res.user.id).toBe("u1");
	});

	it("a wrong PIN throws an ApiError with the function's message", async () => {
		supabase.functions.invoke.mockResolvedValue({
			data: null,
			error: { message: "non-2xx", context: { json: () => Promise.resolve({ error: "Wrong username or PIN" }) } },
		});
		const err = await signInWithPin("tab1", "000000").catch((e) => e);
		expect(err).toBeInstanceOf(ApiError);
		expect(err.message).toBe("Wrong username or PIN");
	});

	it("getUserId returns the signed-in user's id or null", async () => {
		supabase.auth.getUser.mockResolvedValue({ data: { user: { id: "u9" } }, error: null });
		expect(await getUserId()).toBe("u9");
		supabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
		expect(await getUserId()).toBe(null);
	});
});
