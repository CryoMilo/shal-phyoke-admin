// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import QrScanner from "../QrScanner";

let stop, getUserMedia, seen;
beforeEach(() => {
	stop = vi.fn();
	seen = "code-1";
	getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }] }));
	Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: (...a) => getUserMedia(...a) } });
	window.BarcodeDetector = class {
		static getSupportedFormats = async () => ["qr_code"];
		detect = async () => (seen ? [{ rawValue: seen }] : []);
	};
	HTMLMediaElement.prototype.play = vi.fn(async () => {});
});
afterEach(() => {
	cleanup();
	delete window.BarcodeDetector;
});

describe("QrScanner", () => {
	it("uses the back camera and reads each QR once", async () => {
		const onRead = vi.fn();
		render(<QrScanner onRead={onRead} />);
		await waitFor(() => expect(onRead).toHaveBeenCalledWith("code-1"));
		await new Promise((r) => setTimeout(r, 600));
		expect(onRead).toHaveBeenCalledTimes(1);
		seen = "code-2";
		await waitFor(() => expect(onRead).toHaveBeenCalledWith("code-2"));
		expect(getUserMedia.mock.calls[0][0].video).toMatchObject({ facingMode: "environment" });
	});
	it("reads a QR again when it was turned down as busy", async () => {
		const onRead = vi.fn().mockReturnValueOnce(false);
		render(<QrScanner onRead={onRead} />);
		await waitFor(() => expect(onRead).toHaveBeenCalledTimes(2));
	});
	it("turns the camera off when it closes, even while still starting", async () => {
		const first = render(<QrScanner onRead={() => {}} />);
		await waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalled());
		first.unmount();
		expect(stop).toHaveBeenCalledTimes(1);
		render(<QrScanner onRead={() => {}} />).unmount();
		await waitFor(() => expect(stop).toHaveBeenCalledTimes(2));
	});
	it("explains a refused camera and tries again", async () => {
		getUserMedia = vi.fn().mockRejectedValueOnce(new Error("NotAllowedError")).mockResolvedValue({ getTracks: () => [{ stop }] });
		render(<QrScanner onRead={() => {}} />);
		expect(await screen.findByText("The camera is off. Allow it for this site, then try again.")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
		expect(screen.queryByText(/The camera is off/)).toBeNull();
	});
});
