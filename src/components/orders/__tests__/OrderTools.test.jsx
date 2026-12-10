// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { ProofPhoto } from "../OrderTools";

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

describe("Proof photo", () => {
	it("our rider: proof of delivery, from the camera or a file", () => {
		render(<ProofPhoto order={order({ delivery_provider: "in_house" })} />);
		expect(screen.getByText("Proof of delivery")).toBeTruthy();
		expect(screen.getByLabelText("Take photo").getAttribute("capture")).toBe("environment");
		expect(screen.getByLabelText("Choose photo").getAttribute("capture")).toBeNull();
	});

	it("Bolt / Grab: proof of pickup", () => {
		render(<ProofPhoto order={order({ delivery_provider: "bolt" })} />);
		expect(screen.getByText("Proof of pickup")).toBeTruthy();
	});

	it("a chosen photo is saved for the order", async () => {
		const o = order({ delivery_provider: "in_house" });
		render(<ProofPhoto order={o} />);
		const file = new File(["x"], "p.jpg", { type: "image/jpeg" });
		fireEvent.change(screen.getByLabelText("Choose photo"), { target: { files: [file] } });
		await waitFor(() => expect(m.save).toHaveBeenCalledWith({ order: o, file }));
	});

	it("with a photo: thumbnail, Replace and Remove", async () => {
		const o = order({ delivery_provider: "in_house", proof_path: "o1/a.jpg" });
		render(<ProofPhoto order={o} />);
		expect(screen.getByRole("img", { name: "Proof photo" }).getAttribute("src")).toBe("https://cdn.test/o1/a.jpg");
		fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
		await waitFor(() => expect(m.remove).toHaveBeenCalledWith(o));
	});
});
