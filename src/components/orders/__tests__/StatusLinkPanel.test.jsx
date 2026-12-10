// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { StatusLinkPanel, StatusAction } from "../StatusLinkPanel";

const m = vi.hoisted(() => ({
	link: vi.fn(),
	ready: vi.fn(),
	out: vi.fn(),
	ride: vi.fn(),
	save: vi.fn(),
	remove: vi.fn(),
	copy: vi.fn(),
	undo: vi.fn(),
}));
const hook = vi.hoisted(() => (fn) => () => ({ mutateAsync: fn, isPending: false }));
vi.mock("../../../queries/orders", () => ({
	useOrderLink: hook(m.link),
	useMarkReady: hook(m.ready),
	useSetOutForDelivery: hook(m.out),
	useSetRideLink: hook(m.ride),
	useSaveProof: hook(m.save),
	useRemoveProof: hook(m.remove),
	useUndoStatus: hook(m.undo),
}));
vi.mock("../../../api/orders", () => ({ proofUrl: (p) => `https://cdn.test/${p}` }));
vi.mock("../../../utils/clipboard", () => ({ copyTextFrom: m.copy }));

beforeEach(() => Object.values(m).forEach((f) => f.mockReset().mockResolvedValue("tok123")));
afterEach(cleanup);

const order = (over) => ({
	id: "o1",
	order_type: "delivery",
	pos_order_status: "pending",
	delivery_provider: null,
	proof_path: null,
	ride_link: null,
	...over,
});

describe("Status link panel", () => {
	it("Copy link copies the customer's /track/ address", async () => {
		render(<StatusLinkPanel order={order({ order_type: "takeaway" })} />);
		fireEvent.click(screen.getByRole("button", { name: /Copy status link/ }));
		await waitFor(() => expect(m.copy).toHaveBeenCalled());
		await expect(m.copy.mock.calls[0][0]).resolves.toBe(`${window.location.origin}/track/tok123`);
		expect(m.link).toHaveBeenCalledWith("o1");
	});

	it("takeaway has no photo or ride link", () => {
		render(<StatusLinkPanel order={order({ order_type: "takeaway" })} />);
		expect(screen.queryByText(/Proof of/)).toBeNull();
		expect(screen.queryByLabelText("Ride link")).toBeNull();
	});

	it("our rider: proof of delivery, from the camera or a file", () => {
		render(<StatusLinkPanel order={order({ delivery_provider: "in_house" })} />);
		expect(screen.getByText("Proof of delivery")).toBeTruthy();
		expect(screen.getByLabelText("Take photo").getAttribute("capture")).toBe("environment");
		expect(screen.getByLabelText("Choose photo").getAttribute("capture")).toBeNull();
	});

	it("Bolt/Grab: proof of pickup, and the ride link saves", async () => {
		render(<StatusLinkPanel order={order({ delivery_provider: "bolt" })} />);
		expect(screen.getByText("Proof of pickup")).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Ride link"), { target: { value: "https://express.grab.com/t/1" } });
		fireEvent.click(screen.getByRole("button", { name: "Save link" }));
		await waitFor(() => expect(m.ride).toHaveBeenCalledWith({ id: "o1", link: "https://express.grab.com/t/1" }));
	});

	it("a chosen photo is saved for the order", async () => {
		const o = order({ delivery_provider: "in_house" });
		render(<StatusLinkPanel order={o} />);
		const file = new File(["x"], "p.jpg", { type: "image/jpeg" });
		fireEvent.change(screen.getByLabelText("Choose photo"), { target: { files: [file] } });
		await waitFor(() => expect(m.save).toHaveBeenCalledWith({ order: o, file }));
	});

	it("with a photo: thumbnail, Replace and Remove", async () => {
		const o = order({ delivery_provider: "in_house", proof_path: "o1/a.jpg" });
		render(<StatusLinkPanel order={o} />);
		expect(screen.getByRole("img", { name: "Proof photo" }).getAttribute("src")).toBe("https://cdn.test/o1/a.jpg");
		fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
		await waitFor(() => expect(m.remove).toHaveBeenCalledWith(o));
	});
});

describe("Status action", () => {
	it("a cooking takeaway gets Ready", async () => {
		render(<StatusAction order={order({ order_type: "takeaway" })} />);
		fireEvent.click(screen.getByRole("button", { name: /Ready/ }));
		await waitFor(() => expect(m.ready).toHaveBeenCalledWith("o1"));
	});

	it("a cooking delivery gets Ready and Out for delivery, no Undo", async () => {
		render(<StatusAction order={order()} />);
		expect(screen.queryByRole("button", { name: /Undo/ })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Ready" }));
		await waitFor(() => expect(m.ready).toHaveBeenCalledWith("o1"));
		fireEvent.click(screen.getByRole("button", { name: /Out for delivery/ }));
		await waitFor(() => expect(m.out).toHaveBeenCalledWith({ id: "o1" }));
	});

	it("a ready delivery can go out, or undo Ready", async () => {
		render(<StatusAction order={order({ pos_order_status: "ready" })} />);
		expect(screen.queryByRole("button", { name: "Ready" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Undo Ready" }));
		await waitFor(() => expect(m.undo).toHaveBeenCalledWith("o1"));
		expect(screen.getByRole("button", { name: /Out for delivery/ })).toBeTruthy();
	});

	it("a ready takeaway can only undo", () => {
		render(<StatusAction order={order({ order_type: "takeaway", pos_order_status: "ready" })} />);
		expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Undo Ready"]);
	});

	it("out for delivery can be undone", async () => {
		render(<StatusAction order={order({ pos_order_status: "out_for_delivery" })} />);
		expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Undo Out for delivery"]);
	});

	it("nothing once it is done", () => {
		const { container } = render(<StatusAction order={order({ pos_order_status: "completed" })} />);
		expect(container.textContent).toBe("");
	});
});
