import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../services/supabase", () => ({
	supabase: { auth: { getSession: vi.fn() }, rpc: vi.fn() },
}));

import { supabase } from "../../services/supabase";
import { posAct } from "../requests";

describe("api/requests posAct", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		supabase.auth.getSession.mockResolvedValue({ data: { session: { access_token: "t" } } });
	});

	it("an ended login says to sign in again instead of 'try again'", async () => {
		globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 401, json: () => Promise.resolve({ code: "auth" }) });
		await expect(posAct("fee", { draft: "d", fee: 20 })).rejects.toMatchObject({ message: "Logged out on this device, sign in again" });
	});

	it("other refusals keep the old messages", async () => {
		globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 409, json: () => Promise.resolve({ code: "no_longer" }) });
		await expect(posAct("fee", { draft: "d", fee: 20 })).rejects.toMatchObject({ message: "Already handled" });
	});
});
