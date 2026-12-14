// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { Sheet } from "../Sheet";

const setWide = (wide) => {
	window.matchMedia = (q) => ({
		matches: q.includes("min-width") ? wide : false,
		media: q,
		addEventListener() {},
		removeEventListener() {},
		addListener() {},
		removeListener() {},
	});
};

beforeAll(() => {
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});
afterEach(cleanup);

const renderSheet = (props = {}) =>
	render(
		<Sheet open onOpenChange={props.onOpenChange ?? (() => {})} title="Take payment" footer={<button>Paid</button>}>
			<p>Order #142</p>
		</Sheet>,
	);

describe("Sheet", () => {
	it("on a phone it is a bottom drawer with a grab handle", () => {
		setWide(false);
		renderSheet();
		expect(screen.getByText("Take payment")).toBeTruthy();
		expect(document.querySelector("[data-vaul-drawer]")).not.toBeNull();
		expect(document.querySelector("[data-vaul-handle]")).not.toBeNull();
	});

	it("on a wide screen it is a centred panel", () => {
		setWide(true);
		renderSheet();
		expect(screen.getByRole("dialog")).toBeTruthy();
		expect(document.querySelector("[data-vaul-drawer]")).toBeNull();
	});

	it.each([false, true])("Escape asks to close (wide=%s)", (wide) => {
		setWide(wide);
		const onOpenChange = vi.fn();
		renderSheet({ onOpenChange });
		fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
		expect(onOpenChange).toHaveBeenCalledWith(false);
	});

	it.each([false, true])("long content scrolls while title and footer stay (wide=%s)", (wide) => {
		setWide(wide);
		renderSheet();
		const body = screen.getByText("Order #142").closest("[data-sheet-body]");
		expect(body.className).toMatch(/overflow-y-auto/);
		expect(body.contains(screen.getByText("Paid"))).toBe(false);
		expect(body.contains(screen.getByText("Take payment"))).toBe(false);
	});

	it("the footer clears the home bar", () => {
		setWide(false);
		renderSheet();
		const footer = screen.getByText("Paid").closest("[data-sheet-footer]");
		expect(footer.className).toMatch(/safe-area-inset-bottom/);
	});

	it("with no footer the body itself clears the home bar", () => {
		setWide(false);
		render(
			<Sheet open onOpenChange={() => {}} title="Pick a date">
				<p>Calendar</p>
			</Sheet>,
		);
		expect(screen.getByText("Calendar").closest("[data-sheet-body]").className).toMatch(/safe-area-inset-bottom/);
	});
});

describe("Sheet panel focus", () => {
	it("keeps focus in a field when the parent re-renders with a new onOpenChange", () => {
		setWide(true);
		const ui = (n) => (
			<Sheet open onOpenChange={() => n} title="Discount">
				<input aria-label="Amount" />
			</Sheet>
		);
		const { rerender } = render(ui(1));
		const input = screen.getByLabelText("Amount");
		input.focus();
		rerender(ui(2));
		expect(document.activeElement).toBe(input);
	});
});

describe("Sheet drawer and the phone keyboard", () => {
	it("sits on top of the keyboard and fits the visible height", () => {
		setWide(false);
		const vv = Object.assign(new EventTarget(), { height: 800, offsetTop: 0 });
		const prev = window.visualViewport;
		Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
		window.innerHeight = 800;
		render(
			<Sheet open onOpenChange={() => {}} title="Order">
				<input aria-label="Amount" />
			</Sheet>,
		);
		const drawer = document.querySelector("[data-vaul-drawer]");
		vv.height = 420;
		vv.offsetTop = 30; // iOS also scrolls the page a little
		vv.dispatchEvent(new Event("resize"));
		expect(drawer.style.bottom).toBe("350px");
		expect(drawer.style.maxHeight).toBe("408px");
		vv.height = 800;
		vv.offsetTop = 0;
		vv.dispatchEvent(new Event("resize"));
		expect(drawer.style.bottom).toBe("");
		expect(drawer.style.maxHeight).toBe("");
		Object.defineProperty(window, "visualViewport", { value: prev, configurable: true });
	});
});

describe("Sheet stacking", () => {
	it("sits above the old DaisyUI modals (z-index 999) on phones and wide screens", () => {
		setWide(false);
		const { unmount } = render(
			<Sheet open onOpenChange={() => {}} title="Dispatch">
				<p>x</p>
			</Sheet>,
		);
		expect(document.querySelector("[data-vaul-drawer]").className).toContain("z-[1000]");
		unmount();
		setWide(true);
		render(
			<Sheet open onOpenChange={() => {}} title="Dispatch">
				<p>x</p>
			</Sheet>,
		);
		expect(screen.getByRole("dialog").parentElement.className).toContain("z-[1000]");
	});
});
