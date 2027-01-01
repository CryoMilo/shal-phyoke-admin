// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SOME_UNITS } from "../../../components/buying/__tests__/someUnits";

const h = vi.hoisted(() => ({ save: null, sure: null, units: [] }));
vi.mock("../../../queries/buying", () => ({
	useUnits: () => ({ data: h.units }),
	useBuyItems: () => ({ data: [{ id: "a", unit: "kg", buy_unit: null }, { id: "b", unit: "bottle", buy_unit: "dozen" }, { id: "c", unit: "kg", buy_unit: null }] }),
	useSaveUnit: () => ({ isPending: false, mutate: (v, o) => { h.save(v); o.onSuccess(); } }),
}));
vi.mock("../../../utils/askFirst", () => ({ askFirst: (q) => h.sure(q) }));
vi.mock("../../../components/shell/useShellHeader", () => ({ useShellHeader: () => {} }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));
import UnitsPage from "../UnitsPage";

const button = (name) => screen.getByRole("button", { name });
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
beforeEach(() => {
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} });
	Object.assign(h, { save: vi.fn(), sure: vi.fn(async () => true), units: SOME_UNITS });
	render(<UnitsPage />);
});
afterEach(cleanup);

it("a unit is renamed in its place, and can't be deleted while items use it", () => {
	fireEvent.click(button(/Kg.*2 items/));
	expect(screen.getByText(/^2 items use it, so it can't be deleted/)).toBeTruthy();
	expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull();
	type("Burmese", " ");
	expect(button("Save").disabled).toBe(true);
	type("Burmese", "ကီလိုဂရမ်");
	fireEvent.click(button("Save"));
	expect(h.save).toHaveBeenCalledWith({ id: "kg", my: "ကီလိုဂရမ်", en: "Kg", th: "กก." });
});
it("a collection is added with only its names", () => {
	fireEvent.click(button("Add collection"));
	type("Burmese", "ကတ်"); type("English", "box");
	expect(button("Save").disabled).toBe(true); // there is a Box already
	type("English", "Crate");
	fireEvent.click(button("Save"));
	expect(h.save).toHaveBeenCalledWith({ add: true, id: "crate", my: "ကတ်", en: "Crate", th: "", collection: true });
});
it("one no item uses is deleted after asking", async () => {
	fireEvent.click(button(/Tray.*Not used/));
	h.sure.mockResolvedValueOnce(false);
	fireEvent.click(button("Delete Tray"));
	await waitFor(() => expect(h.sure).toHaveBeenCalledTimes(1));
	expect(h.save).not.toHaveBeenCalled();
	fireEvent.click(button("Delete Tray"));
	await waitFor(() => expect(h.save).toHaveBeenCalledWith({ id: "tray", removed_at: expect.any(String) }));
});
