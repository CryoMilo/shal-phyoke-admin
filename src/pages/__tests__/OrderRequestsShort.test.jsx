// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ listRequests: vi.fn(), posAct: vi.fn() }));
vi.mock("../../api/requests", () => api);
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));
vi.mock("../../components/shell/TopBarAction", () => ({ TopBarAction: ({ children }) => children }));
import OrderRequests from "../OrderRequests";
afterEach(cleanup);

it("Approve on the card finds too few: says so, though the request has left the list", async () => {
	const r = { id: "d1", status: "approval_wait", messenger_name: "Ko Zaw", fulfilment: "pickup", fee_done: true, asks: [], lines: [], stage_at: new Date().toISOString(), quote: { total: 90 } };
	api.listRequests.mockResolvedValueOnce([r]).mockResolvedValue([]);
	api.posAct.mockRejectedValue(Object.assign(new Error("x"), { code: "short", short: [{ name: "Drumstick", need: 3, left: 1 }] }));
	render(<QueryClientProvider client={new QueryClient()}><OrderRequests /></QueryClientProvider>);
	fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
	expect(await screen.findByText("Not enough left")).toBeTruthy();
	await waitFor(() => expect(screen.queryByText("No app orders right now")).toBeTruthy());
	expect(screen.getByText("1 left")).toBeTruthy();
});
