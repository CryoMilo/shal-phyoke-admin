// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { copyText } from "../clipboard";

const clip = Object.getOwnPropertyDescriptor(navigator, "clipboard");
afterEach(() => {
	if (clip) Object.defineProperty(navigator, "clipboard", clip);
	else delete navigator.clipboard;
});

describe("copyText", () => {
	it("uses the Clipboard API when the page is secure", async () => {
		const writeText = vi.fn().mockResolvedValue();
		Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
		await copyText("hi");
		expect(writeText).toHaveBeenCalledWith("hi");
	});

	it("falls back to a hidden textarea on plain http (no navigator.clipboard)", async () => {
		Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
		let copied = null;
		document.execCommand = vi.fn(() => {
			copied = document.activeElement?.value ?? document.querySelector("textarea")?.value;
			return true;
		});
		await copyText("order 12");
		expect(document.execCommand).toHaveBeenCalledWith("copy");
		expect(copied).toBe("order 12");
		expect(document.querySelector("textarea")).toBeNull();
	});

	it("rejects when the fallback copy fails", async () => {
		Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
		document.execCommand = vi.fn(() => false);
		await expect(copyText("x")).rejects.toThrow();
	});
});
