// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConfirmBox } from "../ConfirmBox";
import { answer, askFirst } from "../../../utils/askFirst";

beforeAll(() => {
	HTMLDialogElement.prototype.showModal ??= function () {
		this.open = true;
	};
});
afterEach(() => {
	act(() => answer(false));
	cleanup();
});
const ask = (x) => {
	let asked;
	act(() => {
		asked = askFirst({ title: "Delete Makro?", message: "Its items stay.", action: "Delete vendor", ...x });
	});
	return asked;
};

it("the action says yes, Cancel says no, and the box closes", async () => {
	render(<ConfirmBox />);
	expect(screen.queryByRole("dialog")).toBeNull();
	const yes = ask();
	expect(screen.getByRole("dialog", { name: "Delete Makro?" })).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Delete vendor" }));
	expect(await yes).toBe(true);
	expect(screen.queryByRole("dialog")).toBeNull();
	const no = ask();
	fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
	expect(await no).toBe(false);
});
it("Esc and a tap outside say no, and a sheet under it hears neither", async () => {
	const sheet = vi.fn();
	document.addEventListener("keydown", sheet);
	document.addEventListener("pointerdown", sheet);
	render(<ConfirmBox />);
	const esc = ask();
	fireEvent.pointerDown(screen.getByRole("button", { name: "Cancel" }));
	fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
	expect(await esc).toBe(false);
	const outside = ask();
	fireEvent.click(screen.getByText("Its items stay."));
	expect(screen.getByRole("dialog")).toBeTruthy();
	fireEvent.click(screen.getByRole("dialog"));
	expect(await outside).toBe(false);
	expect(sheet).not.toHaveBeenCalled();
	document.removeEventListener("keydown", sheet);
	document.removeEventListener("pointerdown", sheet);
});
it("a second question answers the first with no", async () => {
	render(<ConfirmBox />);
	const first = ask();
	ask({ title: "Another?" });
	expect(await first).toBe(false);
	expect(screen.getByRole("dialog", { name: "Another?" })).toBeTruthy();
});
