// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import DispatchSheet from "../DispatchSheet";

const copy = vi.hoisted(() => vi.fn());
import { riderMessage, PICKUP_DIRECTIONS } from "../../../utils/riderMessage";
vi.mock("../../../queries/settings", () => ({ useDispatchTexts: () => ({ data: undefined }) }));
vi.mock("../../../utils/clipboard", () => ({ copyText: copy }));
vi.mock("../../../api/customers", () => ({ getCustomer: vi.fn(), updateBuildingInfo: vi.fn().mockResolvedValue() }));

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});
afterEach(cleanup);

const order = { id: "o1", customer_name: "Ko Aung", customer_phone: "0812345678", building_info: "A 12", delivery_address: "Soi 5" };

describe("DispatchSheet", () => {
	it("is a sheet called Dispatch with only Phone and Building fields", () => {
		render(<DispatchSheet isOpen order={order} onClose={() => {}} />);
		expect(document.querySelector("[data-vaul-drawer]")).toBeTruthy();
		expect(screen.getByText("Dispatch")).toBeTruthy();
		expect(screen.getByLabelText("Phone").value).toBe("0812345678");
		expect(screen.getByLabelText("Building").value).toBe("A 12");
		expect(screen.queryByLabelText(/Rider|Address|Note|Amount/i)).toBeNull();
	});

	it("the whole instruction is shown, editable; Copy sends pickup directions, then what is in the box", async () => {
		copy.mockResolvedValue();
		render(<DispatchSheet isOpen order={order} onClose={() => {}} />);
		const box = screen.getByLabelText("Instruction");
		expect(box.value).toContain("ตึก A 12");
		fireEvent.change(box, { target: { value: "edited text" } });
		fireEvent.click(screen.getByRole("button", { name: "Copy" }));
		await waitFor(() => expect(copy).toHaveBeenCalledWith(riderMessage("edited text")));
		expect(copy.mock.calls[0][0]).toMatch(/^ตอนรับของ:\n/);
		expect(screen.getByText(PICKUP_DIRECTIONS)).toBeTruthy(); // shown, so staff know what goes out
	});

	it("changing the building rewrites the instruction", () => {
		render(<DispatchSheet isOpen order={order} onClose={() => {}} />);
		fireEvent.change(screen.getByLabelText("Building"), { target: { value: "B 7" } });
		expect(screen.getByLabelText("Instruction").value).toContain("ตึก B 7");
	});
});
