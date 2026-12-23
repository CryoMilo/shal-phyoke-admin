// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CountBar } from "../CountBar";
import { clampCount, pickFor } from "../countLogic";

const check = {
	asks: [
		{ index: 0, kind: "dish", name: "Giant ကြက်ကြော်", need: 2, used: [{ as: "set", line: "Set B", qty: 1, each: 1 }, { as: "addon", line: "ဇလုံ", qty: 1, each: 1 }] },
		{ index: 1, kind: "dish", name: "အီကြာကွေး", need: 3, used: [{ as: "dish", line: "အီကြာကွေး", qty: 3, each: 1 }] },
	],
};

describe("count numbers", () => {
	it("caps at 20 and reads digits only", () => {
		expect(clampCount("25")).toBe(20);
		expect(clampCount("1a2")).toBe(12);
		expect(clampCount("")).toBeNull();
	});
	it("0 is None left, other numbers Fewer", () => {
		expect(pickFor(0)).toBe("none");
		expect(pickFor(4)).toBe("fewer");
	});
});

describe("CountBar", () => {
	afterEach(cleanup);
	it("says which set and add-on use an item", () => {
		render(<CountBar check={check} title="Count" onSend={() => {}} />);
		expect(screen.getByText(/Set B ×1/)).toBeTruthy();
		expect(screen.getByText(/on ဇလုံ ×1/)).toBeTruthy();
	});
	it("the slider picks Fewer and fills the box; Enough and a typed number send", () => {
		const onSend = vi.fn();
		render(<CountBar check={check} title="Count" onSend={onSend} />);
		fireEvent.click(screen.getAllByRole("radio", { name: /Enough/ })[0]);
		fireEvent.change(screen.getByLabelText("အီကြာကွေး left, slider"), { target: { value: "2" } });
		expect(screen.getAllByRole("radio", { name: /Fewer/ })[1].getAttribute("aria-checked")).toBe("true");
		expect(screen.getByLabelText("အီကြာကွေး left").value).toBe("2");
		fireEvent.click(screen.getByRole("button", { name: /Send count/ }));
		expect(onSend).toHaveBeenCalledWith([{ index: 0, n: "yes" }, { index: 1, n: 2 }]);
	});
	it("typing past 20 stops at 20; sliding to 0 is None left", () => {
		render(<CountBar check={check} title="Count" onSend={() => {}} />);
		const box = screen.getByLabelText("Giant ကြက်ကြော် left");
		fireEvent.change(box, { target: { value: "35" } });
		expect(box.value).toBe("20");
		fireEvent.change(screen.getByLabelText("Giant ကြက်ကြော် left, slider"), { target: { value: "0" } });
		expect(screen.getAllByRole("radio", { name: /None left/ })[0].getAttribute("aria-checked")).toBe("true");
	});
	it("Send stays off until every item is answered; Fewer needs a number", () => {
		render(<CountBar check={check} title="Count" onSend={() => {}} />);
		fireEvent.click(screen.getAllByRole("radio", { name: /Enough/ })[0]);
		fireEvent.click(screen.getAllByRole("radio", { name: /Fewer/ })[1]);
		expect(screen.getByRole("button", { name: /Send count/ }).disabled).toBe(true);
	});
});
