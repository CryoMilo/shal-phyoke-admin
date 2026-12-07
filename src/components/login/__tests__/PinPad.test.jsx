// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import PinPad from "../PinPad";

afterEach(cleanup);

const setup = (props = {}) => {
	const onComplete = vi.fn();
	const onAdmin = vi.fn();
	const utils = render(<PinPad onComplete={onComplete} onAdmin={onAdmin} disabled={false} error="" {...props} />);
	return { onComplete, onAdmin, ...utils };
};
const tap = (d) => fireEvent.click(screen.getByRole("button", { name: d }));
const dots = () => screen.getByRole("img").getAttribute("aria-label");

describe("PinPad", () => {
	it("has no text input", () => {
		const { container } = setup();
		expect(container.querySelector("input")).toBeNull();
	});

	it("taps fill the dots and the 6th submits once", () => {
		const { onComplete } = setup();
		["1", "2", "3", "4", "5", "6", "7"].forEach(tap);
		expect(onComplete).toHaveBeenCalledTimes(1);
		expect(onComplete).toHaveBeenCalledWith("123456");
	});

	it("hardware digits and Backspace work, letters do not", () => {
		setup();
		["1", "a", "2", "Backspace", "3"].forEach((key) => fireEvent.keyDown(window, { key }));
		expect(dots()).toBe("2 of 6 digits entered");
	});

	it("does nothing while disabled", () => {
		const { onComplete } = setup({ disabled: true });
		tap("1");
		fireEvent.keyDown(window, { key: "2" });
		expect(dots()).toBe("0 of 6 digits entered");
		expect(onComplete).not.toHaveBeenCalled();
	});

	it("an error clears the dots", () => {
		const { rerender, onComplete, onAdmin } = setup();
		["1", "2", "3"].forEach(tap);
		rerender(<PinPad onComplete={onComplete} onAdmin={onAdmin} disabled={false} error="Wrong PIN" />);
		expect(dots()).toBe("0 of 6 digits entered");
		expect(screen.getByText("Wrong PIN")).toBeTruthy();
	});

	it("Admin calls onAdmin", () => {
		const { onAdmin } = setup();
		tap("Admin");
		expect(onAdmin).toHaveBeenCalledTimes(1);
	});
});
