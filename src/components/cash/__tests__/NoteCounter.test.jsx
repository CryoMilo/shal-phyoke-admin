// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { useState } from "react";
import { NoteCounter } from "../NoteCounter";
import { emptyNotes } from "../../../utils/cashNotes";

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

let latest;
const Harness = ({ start = emptyNotes() }) => {
	const [v, setV] = useState(start);
	latest = v;
	return <NoteCounter value={v} onChange={setV} />;
};
const box = () => {
	const el = screen.getByRole("group", { name: "Notes counted" });
	el.getBoundingClientRect = () => ({ left: 0, right: 300, top: 0, bottom: 300 });
	return el;
};
const pointer = (type, el, x, y) => fireEvent[type](el, { clientX: x, clientY: y, pointerId: 1 });

describe("NoteCounter", () => {
	it("adds one note when its button is tapped", () => {
		render(<Harness />);
		fireEvent.click(screen.getByRole("button", { name: "Add one 100" }));
		expect(latest[100]).toBe(1);
	});

	it("takes one out, and can't go below zero", () => {
		render(<Harness start={{ ...emptyNotes(), 50: 2 }} />);
		expect(screen.getByRole("button", { name: "Take one 20 out" }).disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "Take one 50 out" }));
		expect(latest[50]).toBe(1);
	});

	it("adds while a dragged note is held in the box, and stops when it leaves", () => {
		vi.useFakeTimers();
		render(<Harness />);
		box();
		const note = screen.getByRole("button", { name: "Add one 20" });
		pointer("pointerDown", note, 150, 400);
		pointer("pointerMove", note, 150, 150);
		expect(latest[20]).toBe(1);
		act(() => vi.advanceTimersByTime(550));
		act(() => vi.advanceTimersByTime(440));
		expect(latest[20]).toBe(3);
		pointer("pointerMove", note, 150, 400);
		act(() => vi.advanceTimersByTime(2000));
		expect(latest[20]).toBe(3);
		pointer("pointerUp", note, 150, 400);
		expect(document.querySelector(".drag")).toBeNull();
	});

	it("leaves no floating note behind when the phone cancels the drag", () => {
		render(<Harness />);
		box();
		const note = screen.getByRole("button", { name: "Add one 500" });
		pointer("pointerDown", note, 150, 400);
		expect(document.querySelector(".drag")).not.toBeNull();
		pointer("pointerCancel", note, 150, 400);
		expect(document.querySelector(".drag")).toBeNull();
	});
});
