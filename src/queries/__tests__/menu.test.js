// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { persistQueryClientSave, persistQueryClientRestore } from "@tanstack/react-query-persist-client";

vi.mock("../../api/menu", () => ({
	listMenuItems: vi.fn(),
	setMenuItemActive: vi.fn(),
}));

import * as api from "../../api/menu";
import { persistOptions } from "../client";
import { useMenu, useToggleMenuActive } from "../menu";

const wrap = (client) => ({ children }) => React.createElement(QueryClientProvider, { client }, children);
const menu = { active: [{ id: "a", name_burmese: "A-mm", is_active: true }], archived: [] };

describe("queries/menu", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		localStorage.clear();
	});

	it("renders the saved menu at once when the network hangs", async () => {
		const before = new QueryClient();
		before.setQueryData(["menu"], menu);
		await persistQueryClientSave({ queryClient: before, ...persistOptions });
		await new Promise((r) => setTimeout(r, 1100)); // the storage persister writes at most once a second

		const after = new QueryClient();
		await persistQueryClientRestore({ queryClient: after, ...persistOptions });
		api.listMenuItems.mockReturnValue(new Promise(() => {})); // never answers
		const { result } = renderHook(() => useMenu(), { wrapper: wrap(after) });
		expect(result.current.data.active[0].name_burmese).toBe("A-mm");
	});

	it("toggling an item flips it in the cache before the server answers", async () => {
		const client = new QueryClient();
		client.setQueryData(["menu"], menu);
		let answer;
		api.setMenuItemActive.mockReturnValue(new Promise((r) => (answer = r)));
		const { result } = renderHook(() => useToggleMenuActive(), { wrapper: wrap(client) });
		act(() => result.current.mutate({ id: "a", isActive: false }));
		await waitFor(() => expect(client.getQueryData(["menu"]).active[0].is_active).toBe(false));
		answer();
	});
});
