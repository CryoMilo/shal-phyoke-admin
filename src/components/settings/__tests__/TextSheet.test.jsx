// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import TextSheet from "../TextSheet";

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});
afterEach(cleanup);

const variants = [
	{ key: "a", label: "New link", text: "{fee} ok", def: "{fee} default", blanks: ["fee", "customer"] },
	{ key: "b", label: "Removed", text: "gone", def: "gone", blanks: ["customer"] },
];
const wrong = (key, text) => [...text.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]).filter((b) => !variants.find((v) => v.key === key).blanks.includes(b));
const sheet = (props = {}) =>
	render(<TextSheet open onClose={() => {}} title="Ride booked" variants={variants} wrong={wrong} preview={(k, t) => <p>preview {t}</p>} onSave={vi.fn()} {...props} />);

describe("TextSheet", () => {
	it("an unknown blank is named and keeps Save off", () => {
		sheet();
		fireEvent.change(screen.getByLabelText("Text"), { target: { value: "{fee} {tip}" } });
		expect(screen.getByText(/“tip” isn’t a blank/)).toBeTruthy();
		expect(screen.getByRole("button", { name: "Save" }).disabled).toBe(true);
	});

	it("a chip puts its blank in; the preview follows", () => {
		sheet();
		fireEvent.click(screen.getByRole("button", { name: "customer" }));
		expect(screen.getByLabelText("Text").value).toContain("{customer}");
		expect(screen.getByText(/preview .*\{customer\}/)).toBeTruthy();
	});

	it("Reset brings back the default; Save gets every message, edited or not", () => {
		const onSave = vi.fn();
		sheet({ onSave });
		fireEvent.click(screen.getByRole("button", { name: "Reset to default" }));
		expect(screen.getByLabelText("Text").value).toBe("{fee} default");
		fireEvent.click(screen.getByRole("radio", { name: "Removed" }));
		fireEvent.change(screen.getByLabelText("Text"), { target: { value: "bye {customer}" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(onSave).toHaveBeenCalledWith({ a: "{fee} default", b: "bye {customer}" });
	});

	it("Send test sends the message shown", () => {
		const onTest = vi.fn();
		sheet({ onTest });
		fireEvent.click(screen.getByRole("button", { name: "Send test to Admins" }));
		expect(onTest).toHaveBeenCalledWith("a", "{fee} ok");
	});
});
