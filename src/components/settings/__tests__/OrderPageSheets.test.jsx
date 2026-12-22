// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const q = vi.hoisted(() => ({ mutateAsync: vi.fn(() => Promise.resolve()), page: { places: [], ticks: [{ key: "cutlery", my: "ဇွန်း", en: "Add cutlery" }] } }));
vi.mock("../../../queries/pillow", () => ({
	useOrderPage: () => ({ data: q.page }),
	useSaveOrderPage: () => ({ mutateAsync: q.mutateAsync, isPending: false }),
}));
import { ClockSheet, PauseSheet, TicksSheet } from "../OrderPageSheets";

describe("Settings › Pillow sheets", () => {
	afterEach(() => {
		cleanup();
		q.mutateAsync.mockClear();
	});
	it("Pause with no end saves until: null and keeps the other keys", async () => {
		render(<PauseSheet open onClose={() => {}} />);
		fireEvent.click(screen.getByRole("radio", { name: /Until I turn it back on/ }));
		fireEvent.click(screen.getByRole("button", { name: /Pause/ }));
		await waitFor(() => expect(q.mutateAsync).toHaveBeenCalledWith({ ...q.page, pause: { until: null } }));
	});
	it("ticks: an empty row is dropped, English is optional", async () => {
		render(<TicksSheet open onClose={() => {}} />);
		fireEvent.click(screen.getByRole("button", { name: /Add a tick/ }));
		fireEvent.click(screen.getByRole("button", { name: "Save ticks" }));
		await waitFor(() => expect(q.mutateAsync).toHaveBeenCalledWith({ ...q.page, ticks: [{ key: "cutlery", my: "ဇွန်း", en: "Add cutlery" }] }));
	});
	it("the clock says when a request is cancelled and refuses odd numbers", () => {
		render(<ClockSheet open onClose={() => {}} />);
		expect(screen.getByText(/by 15 minutes/)).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Ask the customer after"), { target: { value: "1" } });
		expect(screen.getByRole("button", { name: "Save" }).disabled).toBe(true);
	});
});
