// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";

const save = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const day = vi.hoisted(() => ({ current: null }));
vi.mock("../../../queries/pillow", () => ({
	usePillow: () => ({ data: { enabled: true, menuLinks: { day: "https://canva.com/day", night: "" } }, isPending: false }),
	useSavePillow: () => ({ mutateAsync: save, isPending: false }),
	usePillowDay: () => ({ data: day.current }),
}));
vi.mock("../../../components/shell/useShellHeader", () => ({ useShellHeader: () => {} }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));
import PillowPage from "../PillowPage";

const DAY = {
	chats: 18,
	replies: 61,
	placed: 4,
	hands_free: 3,
	handovers: { unclear: 2, thai: 1 },
	feedback_up: 4,
	feedback_down: 1,
	tokens_in: 48210,
	tokens_out: 7940,
};

afterEach(() => {
	cleanup();
	save.mockClear();
});

const row = (name) => screen.getByText(name).closest("div.flex");

describe("PillowPage", () => {
	it("turning the switch off saves enabled false, keeping the menu links", () => {
		day.current = DAY;
		render(<PillowPage />);
		fireEvent.click(screen.getByRole("switch", { name: "Pillow answers Messenger" }));
		expect(save).toHaveBeenCalledWith({ enabled: false, menuLinks: { day: "https://canva.com/day", night: "" } });
	});

	it("shows the day's numbers, hands-free out of placed", () => {
		day.current = DAY;
		render(<PillowPage />);
		expect(within(row("Chats answered")).getByText("18")).toBeTruthy();
		expect(within(row("Hands-free")).getByText("3 of 4")).toBeTruthy();
		expect(within(row("Handed to you")).getByText("3")).toBeTruthy();
		expect(within(row("Tokens in")).getByText("48,210")).toBeTruthy();
		expect(within(row("Cost")).getByText("≈ $0.13")).toBeTruthy();
	});

	it("lists only the handover reasons that happened, with their counts", () => {
		day.current = DAY;
		render(<PillowPage />);
		expect(within(row("Not sure what they meant")).getByText("2")).toBeTruthy();
		expect(within(row("Wrote in Thai")).getByText("1")).toBeTruthy();
		expect(screen.queryByText("Wants to pay with KPay")).toBeNull();
	});
});
