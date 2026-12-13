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

	it("adds one on press, then keeps adding while held, and stops on release", () => {
		vi.useFakeTimers();
		render(<Harness />);
		const note = screen.getByRole("button", { name: "Add one 20" });
		fireEvent.pointerDown(note, { pointerId: 1 });
		fireEvent.click(note, { detail: 1 }); // the tap's own click adds nothing more
		expect(latest[20]).toBe(1);
		act(() => vi.advanceTimersByTime(550));
		act(() => vi.advanceTimersByTime(440));
		expect(latest[20]).toBe(3);
		fireEvent.pointerUp(note, { pointerId: 1 });
		act(() => vi.advanceTimersByTime(2000));
		expect(latest[20]).toBe(3);
	});

	it("stops adding when the phone cancels the press", () => {
		vi.useFakeTimers();
		render(<Harness />);
		const note = screen.getByRole("button", { name: "Add one 500" });
		fireEvent.pointerDown(note, { pointerId: 1 });
		fireEvent.pointerCancel(note, { pointerId: 1 });
		act(() => vi.advanceTimersByTime(2000));
		expect(latest[500]).toBe(1);
	});

	it("draws each stack's notes on top of each other, inside their row", () => {
		render(<Harness start={{ ...emptyNotes(), 100: 3 }} />);
		const notes = screen.getByRole("group", { name: "Notes counted" }).querySelectorAll("[data-stacked]");
		expect(notes).toHaveLength(3);
		notes.forEach((n) => expect(n.style.position).toBe("absolute"));
	});
});
