// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ getMine: vi.fn(), listUnits: vi.fn() }));
vi.mock("../../api/buying", () => api);
vi.mock("../../i18n/language", () => ({ useT: () => (k) => k }));
import { setUnits, unitIn } from "../../components/buying/units";
import { useMine } from "../buying";

beforeEach(() => {
	setUnits([]);
	api.getMine.mockResolvedValue({ items: [] });
});
const mine = () => renderHook(() => useMine(), { wrapper: ({ children }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider> }).result;

it("the names are there before the page shows", async () => {
	api.listUnits.mockResolvedValue([{ id: "kg", my: "ကီလို", en: "Kg", th: "" }]);
	const r = mine();
	await waitFor(() => expect(r.current.data).toBeTruthy());
	expect(unitIn("kg", "my")).toBe("ကီလို");
});
it("without them the page still opens", async () => {
	api.listUnits.mockRejectedValue(new Error("offline"));
	const r = mine();
	await waitFor(() => expect(r.current.data).toEqual({ items: [] }));
});
