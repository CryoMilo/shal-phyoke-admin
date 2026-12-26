// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FollowUpsSheet } from "../FollowUpsSheet";

beforeAll(() => {
	window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
});
afterEach(cleanup);
const saved = [
	{ key: "a", text: "one", on: true },
	{ key: "b", text: "two", on: true },
];
const setup = (followUps) => {
	const onSave = vi.fn();
	render(<FollowUpsSheet open followUps={followUps} onClose={() => {}} onSave={onSave} />);
	return onSave;
};
const tap = (name) => fireEvent.click(screen.getByRole("button", { name }));
const texts = (onSave) => onSave.mock.calls[0][0].map((r) => [r.text, r.on]);

describe("FollowUpsSheet", () => {
	it("adds, edits, reorders and switches off", () => {
		const onSave = setup(saved);
		tap("Add a message");
		fireEvent.change(screen.getByLabelText("Message 3"), { target: { value: " three " } });
		tap("Move message 3 up");
		fireEvent.click(screen.getByRole("switch", { name: "Send message 1" }));
		tap("Save messages");
		expect(texts(onSave)).toEqual([["one", false], ["three", true], ["two", true]]);
		expect(new Set(onSave.mock.calls[0][0].map((r) => r.key)).size).toBe(3);
	});

	it("deletes one, and drops an empty one", () => {
		const onSave = setup(saved);
		tap("Remove message 1");
		tap("Add a message");
		tap("Save messages");
		expect(texts(onSave)).toEqual([["two", true]]);
	});

	it("starts empty when none are saved", () => {
		const onSave = setup(undefined);
		tap("Save messages");
		expect(texts(onSave)).toEqual([]);
	});
});
