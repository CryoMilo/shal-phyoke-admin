// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ assignItems: vi.fn() }));
vi.mock("../../api/buying", () => api);
vi.mock("../../i18n/language", () => ({ useT: () => Object.assign((k) => k, { error: (m) => m }) }));
vi.mock("../../utils/toastUtils", () => ({ showToast: { success: vi.fn(), error: vi.fn() } }));
import { useAssignItems } from "../buying";

const ITEMS = ["buying", "items"];
const setup = () => {
	const saves = [];
	api.assignItems.mockImplementation(() => new Promise((ok, no) => saves.push({ ok, no })));
	const client = new QueryClient();
	client.setQueryData(ITEMS, [{ id: "egg", employee_id: "p1" }, { id: "milk", employee_id: "p1" }]);
	const refetch = vi.spyOn(client, "invalidateQueries");
	const { result } = renderHook(() => useAssignItems(), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
	return { saves, refetch, give: (map) => act(async () => result.current.mutate(map)), owners: () => client.getQueryData(ITEMS).map((i) => i.employee_id) };
};

it("quick drags in a row: all show at once, and the list is read again only after the last", async () => {
	const { saves, refetch, give, owners } = setup();
	await give({ egg: null });
	await give({ milk: "p2" });
	expect(owners()).toEqual([null, "p2"]);
	await act(async () => saves[0].ok());
	await waitFor(() => expect(saves).toHaveLength(2)); // one after another, so the last one wins
	expect(refetch).not.toHaveBeenCalled();
	await act(async () => saves[1].ok());
	await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
});

it("one that fails goes back alone", async () => {
	const { saves, give, owners } = setup();
	await give({ egg: "p2" });
	await give({ milk: "p2" });
	await act(async () => saves[0].no(new Error("no")));
	await waitFor(() => expect(owners()).toEqual(["p1", "p2"]));
});
