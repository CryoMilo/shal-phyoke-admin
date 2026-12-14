// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { copyText, copyTextFrom } from "../clipboard";

const clip = Object.getOwnPropertyDescriptor(navigator, "clipboard");
afterEach(() => {
	vi.unstubAllGlobals();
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

describe("copyTextFrom", () => {
	it("hands the clipboard a pending item at once, so Safari keeps the tap", async () => {
		const write = vi.fn().mockResolvedValue();
		vi.stubGlobal("ClipboardItem", class { constructor(data) { this.data = data; } });
		Object.defineProperty(navigator, "clipboard", { value: { write }, configurable: true });
		let resolve;
		const done = copyTextFrom(new Promise((r) => (resolve = r)));
		expect(write).toHaveBeenCalledTimes(1); // before the text has arrived
		resolve("https://x/track/t");
		await done;
		const blob = await write.mock.calls[0][0][0].data["text/plain"];
		expect(await blob.text()).toBe("https://x/track/t");
	});

	it("waits for the text and uses copyText where ClipboardItem is missing", async () => {
		const writeText = vi.fn().mockResolvedValue();
		Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
		await copyTextFrom(Promise.resolve("later"));
		expect(writeText).toHaveBeenCalledWith("later");
	});
});
