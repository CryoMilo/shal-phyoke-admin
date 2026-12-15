// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useHoldDrag } from "../useHoldDrag";

const target = document.createElement("div");
target.dataset.combineId = "b";

const down = (bind, x = 10, y = 10) => act(() => bind("a").onPointerDown({ button: 0, clientX: x, clientY: y }));
const move = (x, y) => act(() => window.dispatchEvent(Object.assign(new Event("pointermove"), { clientX: x, clientY: y })));
const up = () => act(() => window.dispatchEvent(new Event("pointerup")));

describe("useHoldDrag", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		document.elementsFromPoint = vi.fn((x) => (x > 100 ? [target] : []));
	});
	afterEach(() => vi.useRealTimers());

	it("drops on the card under the finger after a half-second hold", () => {
		const onDrop = vi.fn();
		const { result } = renderHook(() => useHoldDrag({ enabled: true, onDrop }));
		down(result.current.bind);
		act(() => vi.advanceTimersByTime(500));
		move(150, 40);
		expect(result.current.drag).toMatchObject({ id: "a", overId: "b" });
		up();
		expect(onDrop).toHaveBeenCalledWith("a", "b");
		expect(result.current.drag).toBeNull();
	});

	it("treats a move during the hold as a scroll", () => {
		const onDrop = vi.fn();
		const { result } = renderHook(() => useHoldDrag({ enabled: true, onDrop }));
		down(result.current.bind);
		move(10, 40);
		act(() => vi.advanceTimersByTime(500));
		expect(result.current.drag).toBeNull();
		up();
		expect(onDrop).not.toHaveBeenCalled();
	});

	it("lets go over nothing without dropping", () => {
		const onDrop = vi.fn();
		const { result } = renderHook(() => useHoldDrag({ enabled: true, onDrop }));
		down(result.current.bind);
		act(() => vi.advanceTimersByTime(500));
		move(50, 40);
		up();
		expect(onDrop).not.toHaveBeenCalled();
	});
});
