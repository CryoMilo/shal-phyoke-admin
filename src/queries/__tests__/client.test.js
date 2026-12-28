import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../utils/toastUtils", () => ({ showToast: { error: vi.fn(), success: vi.fn() } }));

import { showToast } from "../../utils/toastUtils";
import { queryClient, persistOptions, PERSISTED_KEYS } from "../client";
import { ApiError } from "../../api/client";

describe("queryClient", () => {
	beforeEach(() => vi.clearAllMocks());

	// Tests run in Node, where TanStack never garbage-collects, so this checks the setting a browser obeys.
	it("a persisted query with no screen open outlives the default 5-minute cleanup", () => {
		const week = 7 * 24 * 3600 * 1000;
		for (const key of [["menu"], ["menu", "extras", 1], ["quickNotes"], ["settings", "staffAccess"]])
			expect(queryClient.getQueryDefaults(key).gcTime).toBeGreaterThanOrEqual(week);
		expect(queryClient.getQueryDefaults(["orders", "active"]).gcTime).toBeUndefined(); // not persisted: normal cleanup
	});

	it("uses the agreed defaults", () => {
		const d = queryClient.getDefaultOptions();
		expect(d.queries.staleTime).toBe(60_000);
		expect([0, 1, 2].map((n) => d.queries.retry(n, new Error("Failed to fetch")))).toEqual([true, true, false]);
		// The database gave up on it: asking again at once only adds to the queue.
		for (const code of ["57014", "PGRST003"]) expect(d.queries.retry(0, new ApiError("slow", { code }))).toBe(false);
		expect(d.mutations.retry).toBe(0);
		expect(d.queries.refetchInterval).toBeFalsy();
	});

	it("a failed mutation toasts once with the ApiError message", async () => {
		const m = queryClient.getMutationCache().build(queryClient, {
			mutationFn: () => Promise.reject(new ApiError("Menu item is in use")),
		});
		await m.execute().catch(() => {});
		expect(showToast.error).toHaveBeenCalledTimes(1);
		expect(showToast.error).toHaveBeenCalledWith("Menu item is in use");
	});

	it("meta.silentError suppresses the toast", async () => {
		const m = queryClient.getMutationCache().build(queryClient, {
			mutationFn: () => Promise.reject(new ApiError("x")),
			meta: { silentError: true },
		});
		await m.execute().catch(() => {});
		expect(showToast.error).not.toHaveBeenCalled();
	});

	it("a failed query never toasts", async () => {
		await queryClient
			.fetchQuery({ queryKey: ["t", "fail"], queryFn: () => Promise.reject(new ApiError("x")), retry: 0 })
			.catch(() => {});
		expect(showToast.error).not.toHaveBeenCalled();
	});
});

describe("persistOptions", () => {
	const q = (key, status = "success") => ({ queryKey: key, state: { status } });

	it("persists only menu, quick notes and settings, and only successful data", () => {
		const keep = persistOptions.dehydrateOptions.shouldDehydrateQuery;
		expect(PERSISTED_KEYS).toEqual(["menu", "quickNotes", "settings"]);
		expect(keep(q(["menu"]))).toBe(true);
		expect(keep(q(["quickNotes"]))).toBe(true);
		expect(keep(q(["settings", "staffAccess"]))).toBe(true);
		expect(keep(q(["orders", "active"]))).toBe(false);
		expect(keep(q(["menu"], "error"))).toBe(false);
	});

	it("is stamped with the build and kept 7 days", () => {
		expect(persistOptions.buster).toBe(import.meta.env.VITE_BUILD_ID);
		expect(persistOptions.maxAge).toBe(7 * 24 * 3600 * 1000);
	});
});
