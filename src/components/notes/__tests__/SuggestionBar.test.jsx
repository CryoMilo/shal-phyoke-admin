// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, renderHook } from "@testing-library/react";
import { SuggestionBar } from "../SuggestionBar";
import { useSuggestedNotes } from "../useSuggestedNotes";
import useOrderStore from "../../../stores/orderStore";

vi.mock("../../../queries/suggestions", () => ({
	useNoteSuggestions: (id) => ({
		data: id
			? { customer: { general: [{ text: "Ring twice" }], items: { m: [{ text: "No fish cake" }] } } }
			: { general: [{ text: "Will pick up" }, { text: "Ring twice" }], items: { m: [{ text: "Extra lime" }, { text: "No onion" }] }, customer: null },
	}),
}));
afterEach(cleanup);

describe("SuggestionBar", () => {
	it("shows the match in bold and hands the tapped note back", () => {
		const onPick = vi.fn();
		render(<SuggestionBar suggestions={["Will pick up"]} value="No onion, pick" onPick={onPick} />);
		const b = screen.getByRole("button", { name: "Will pick up" });
		expect(b.querySelector("b").textContent).toBe("pick");
		fireEvent.click(b);
		expect(onPick).toHaveBeenCalledWith("Will pick up");
	});

	it("says so when nothing matches", () => {
		render(<SuggestionBar suggestions={[]} value="zz" onPick={vi.fn()} />);
		expect(screen.getByText("No suggestions")).toBeTruthy();
	});
});

describe("useSuggestedNotes", () => {
	it("no linked customer: the shop's notes; quick-note options left out", () => {
		useOrderStore.setState({ customerInfo: { customerId: null } });
		expect(renderHook(() => useSuggestedNotes({ value: "" })).result.current).toEqual(["Will pick up", "Ring twice"]);
		expect(renderHook(() => useSuggestedNotes({ value: "", menuItemId: "m", exclude: ["No onion"] })).result.current).toEqual(["Extra lime"]);
	});

	it("a linked customer's own notes come first", () => {
		useOrderStore.setState({ customerInfo: { customerId: "c1" } });
		expect(renderHook(() => useSuggestedNotes({ value: "" })).result.current).toEqual(["Ring twice", "Will pick up"]);
		expect(renderHook(() => useSuggestedNotes({ value: "", menuItemId: "m" })).result.current).toEqual(["No fish cake", "Extra lime", "No onion"]);
	});
});
