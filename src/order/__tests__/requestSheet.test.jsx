// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RequestSheet } from "../screens/Flow";

const t = (k) => ({ request: "Special request", send_request: "Send", close: "Close", anything: "Anything else", usual: "Usual", note_ph: "" })[k] ?? k;
const state = { ticks: [{ key: "cutlery", en: "Add cutlery", my: "ဇွန်း" }], usual_notes: ["less spicy"] };

describe("Special request sheet over the wait (2026-12-23)", () => {
	afterEach(cleanup);
	it("sends the ticks, usual notes and text picked in the sheet", () => {
		const onSend = vi.fn();
		render(<RequestSheet t={t} lang="en" state={state} busy={false} onSend={onSend} onClose={() => {}} />);
		expect(screen.getByRole("dialog", { name: "Special request" })).toBeTruthy();
		fireEvent.click(screen.getByRole("checkbox", { name: "Add cutlery" }));
		fireEvent.click(screen.getByRole("button", { name: "less spicy" }));
		fireEvent.change(screen.getByLabelText("Anything else"), { target: { value: "no onion" } });
		fireEvent.click(screen.getByRole("button", { name: "Send" }));
		expect(onSend).toHaveBeenCalledWith({ ticks: ["cutlery"], usual: ["less spicy"], text: "no onion" });
	});
	it("closes from the dim, the X or Escape without sending", () => {
		const onClose = vi.fn();
		const onSend = vi.fn();
		render(<RequestSheet t={t} lang="en" state={state} busy={false} onSend={onSend} onClose={onClose} />);
		fireEvent.click(screen.getByRole("button", { name: "Close" }));
		fireEvent.keyDown(document, { key: "Escape" });
		expect(onClose).toHaveBeenCalledTimes(2);
		expect(onSend).not.toHaveBeenCalled();
	});
});
