// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ posAct: vi.fn() }));
vi.mock("../../../api/requests", () => api);
vi.mock("../../../utils/toastUtils", () => ({ showToast: { success: vi.fn(), error: vi.fn() } }));
import { RequestCard } from "../RequestCard";

const now = new Date("2026-12-23T07:00:00Z");
const r = {
	id: "d1", status: "slip_wait", pay: "promptpay", messenger_name: "Ei Phyu", fulfilment: "pickup", asks: [], stage_at: "2026-12-23T06:58:00Z",
	quote: { total: 178 }, lines: [{ quantity: 1, name: "A" }, { quantity: 1, name: "B" }, { quantity: 1, name: "C" }, { quantity: 1, name: "D" }],
};
const show = (props) => render(<QueryClientProvider client={new QueryClient()}><RequestCard r={r} now={now} onOpen={() => {}} {...props} /></QueryClientProvider>);

describe("RequestCard", () => {
	afterEach(cleanup);
	it("shows the name, stage, total and a short dish line", () => {
		show();
		expect(screen.getByText("Ei Phyu")).toBeTruthy();
		expect(screen.getByText("Slip to check")).toBeTruthy();
		expect(screen.getByText(/4 items · Pickup/)).toBeTruthy();
		expect(screen.getByText("PromptPay slip in")).toBeTruthy();
	});
	it("Paid acts right away; View slip opens the sheet", async () => {
		const onOpen = vi.fn();
		api.posAct.mockResolvedValue();
		show({ onOpen });
		fireEvent.click(screen.getByRole("button", { name: "View slip" }));
		expect(onOpen).toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Paid" }));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("paid", { draft: "d1" }));
	});
});
