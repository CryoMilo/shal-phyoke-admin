// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ listHelpCheckIn: vi.fn(), uploadCheckInPhoto: vi.fn(), helpCheckIn: vi.fn() }));
vi.mock("../../../api/checkIns", () => api);
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("../../../utils/toastUtils", () => ({ showToast: toast }));
import HelpCheckIn from "../HelpCheckIn";

const people = [
	{ id: "p", name: "Phyo Phyo", kind: "in", shift_start: "09:00:00", shift_end: "18:00:00", in_at: null },
	{ id: "t", name: "Thiri Win", kind: "out", shift_start: null, shift_end: null, in_at: "2026-12-25T01:47:00Z" },
];
const stop = vi.fn();
let getUserMedia;
beforeEach(() => {
	for (const f of [...Object.values(api), ...Object.values(toast), stop]) f.mockReset();
	api.listHelpCheckIn.mockResolvedValue(people);
	api.uploadCheckInPhoto.mockResolvedValue("me/a.jpg");
	api.helpCheckIn.mockResolvedValue("2026-12-25T01:57:00Z");
	getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }] }));
	Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: (...a) => getUserMedia(...a) } });
	Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (ok) => ok({ coords: { latitude: 13.7, longitude: 100.5, accuracy: 9 } }) } });
	HTMLMediaElement.prototype.play = vi.fn(async () => {});
	HTMLCanvasElement.prototype.getContext = () => ({ drawImage: () => {} });
	HTMLCanvasElement.prototype.toBlob = (cb) => cb(new Blob(["x"], { type: "image/jpeg" }));
	URL.createObjectURL = () => "blob:shot";
	URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
	expect(document.body.textContent).not.toMatch(/wi-?fi|location/i); // staff are never told what is checked
	cleanup();
});

const open = async () => {
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<HelpCheckIn myId="me" />
		</QueryClientProvider>,
	);
	fireEvent.click(screen.getByRole("button", { name: /Help check-in/ }));
};
const shoot = async (who = /Phyo Phyo/) => {
	await open();
	fireEvent.click(await screen.findByRole("button", { name: who }));
	const button = await screen.findByRole("button", { name: "Take photo" });
	await waitFor(() => expect(button.disabled).toBe(false));
	fireEvent.click(button);
	return screen.findByRole("button", { name: "Send" });
};

describe("Help check-in", () => {
	it("lists who can be checked in and out", async () => {
		await open();
		expect(within(await screen.findByRole("region", { name: "Check in" })).getByText("09:00–18:00")).toBeTruthy();
		expect(within(screen.getByRole("region", { name: "Check out" })).getByText("In since 08:47")).toBeTruthy();
	});

	it("takes a live photo with the front camera, and offers no upload", async () => {
		const send = await shoot();
		expect(getUserMedia.mock.calls[0][0].video).toMatchObject({ facingMode: "user" });
		expect(document.querySelector("input")).toBeNull();
		await waitFor(() => expect(stop).toHaveBeenCalled()); // React turns the camera off just after the screen changes
		expect(api.uploadCheckInPhoto).toHaveBeenCalledTimes(1); // straight away: that is the time that counts
		expect(api.helpCheckIn).not.toHaveBeenCalled();
		fireEvent.click(send);
		expect(await screen.findByText("Sent to the admins")).toBeTruthy();
		expect(screen.getByText("08:57")).toBeTruthy();
		expect(api.helpCheckIn).toHaveBeenCalledExactlyOnceWith({ employeeId: "p", kind: "in", photo: "me/a.jpg", lat: 13.7, lng: 100.5, accuracy: 9 });
	});

	it("checks out someone who is in", async () => {
		fireEvent.click(await shoot(/Thiri Win/));
		await screen.findByText("Sent to the admins");
		expect(api.helpCheckIn.mock.calls[0][0]).toMatchObject({ employeeId: "t", kind: "out" });
	});

	it("takes it again, and sends only the last photo", async () => {
		await shoot();
		api.uploadCheckInPhoto.mockResolvedValue("me/b.jpg");
		fireEvent.click(screen.getByRole("button", { name: "Take again" }));
		const button = await screen.findByRole("button", { name: "Take photo" });
		await waitFor(() => expect(button.disabled).toBe(false));
		fireEvent.click(button);
		fireEvent.click(await screen.findByRole("button", { name: "Send" }));
		await screen.findByText("Sent to the admins");
		expect(api.helpCheckIn).toHaveBeenCalledTimes(1);
		expect(api.helpCheckIn.mock.calls[0][0].photo).toBe("me/b.jpg");
	});

	it("uploads again on Send when the first upload failed", async () => {
		api.uploadCheckInPhoto.mockRejectedValueOnce(new Error("Network problem, try again")).mockResolvedValueOnce("me/second.jpg");
		fireEvent.click(await shoot());
		await screen.findByText("Sent to the admins");
		expect(api.helpCheckIn.mock.calls[0][0].photo).toBe("me/second.jpg");
	});

	it("keeps the photo when sending fails, without uploading twice", async () => {
		api.helpCheckIn.mockRejectedValueOnce(new Error("Network problem, try again"));
		fireEvent.click(await shoot());
		await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Network problem, try again"));
		const send = screen.getByRole("button", { name: "Send" });
		await waitFor(() => expect(send.disabled).toBe(false));
		fireEvent.click(send);
		await screen.findByText("Sent to the admins");
		expect(api.uploadCheckInPhoto).toHaveBeenCalledTimes(1);
	});

	it("explains a camera that is off, and can be cancelled", async () => {
		getUserMedia = vi.fn().mockRejectedValue(new Error("NotAllowedError"));
		await open();
		fireEvent.click(await screen.findByRole("button", { name: /Phyo Phyo/ }));
		expect(await screen.findByText("The camera is off. Allow it for this site, then try again.")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Take photo" })).toBeNull();
		fireEvent.click(within(screen.getByRole("dialog", { name: "Phyo Phyo · Check in" })).getByRole("button", { name: "Cancel" }));
		expect(screen.queryByRole("dialog", { name: "Phyo Phyo · Check in" })).toBeNull();
	});

	it("says when there is nobody to help, or the list can't load", async () => {
		api.listHelpCheckIn.mockResolvedValue([]);
		await open();
		expect(await screen.findByText("Everyone is checked in and out, or waiting for an admin.")).toBeTruthy();
		cleanup();
		api.listHelpCheckIn.mockRejectedValue(new Error("x"));
		await open();
		expect(await screen.findByText("Couldn’t load the list")).toBeTruthy();
	});
});
