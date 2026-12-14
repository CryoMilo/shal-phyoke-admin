// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within, waitFor } from "@testing-library/react";
import QuickNoteSettings from "../QuickNoteSettings";

const q = vi.hoisted(() => ({ notes: [], isPending: false, isError: false }));
const add = vi.hoisted(() => vi.fn());
const update = vi.hoisted(() => vi.fn());
const duplicate = vi.hoisted(() => vi.fn());
const remove = vi.hoisted(() => vi.fn());
vi.mock("../../components/notes/SuggestedNotes", () => ({ default: () => null }));
vi.mock("../../queries/quickNotes", () => ({
	useQuickNotes: () => ({ ...q, refetch: vi.fn() }),
	useAddQuickNote: () => ({ mutateAsync: add, isPending: false }),
	useUpdateQuickNote: () => ({ mutateAsync: update, isPending: false }),
	useDuplicateQuickNote: () => ({ mutate: duplicate }),
	useDeleteQuickNote: () => ({ mutate: remove }),
}));

let wide = false;
beforeEach(() => {
	wide = false;
	Object.assign(q, { notes: [], isPending: false, isError: false });
	[add, update, duplicate, remove].forEach((f) => f.mockReset().mockResolvedValue({}));
	window.matchMedia = (m) => ({ matches: wide, media: m, addEventListener() {}, removeEventListener() {} });
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});
afterEach(cleanup);

const note = (over) => ({ id: "n1", label: "အစပ်", type: "radio", options: ["မထည့်", "လျော့", "စပ်စပ်"], is_active: true, ...over });
const rows = () => screen.getAllByRole("button", { name: /^Edit / , hidden: true });

describe("Quick note library", () => {
	it("shows skeleton rows while loading", () => {
		q.isPending = true;
		render(<QuickNoteSettings />);
		expect(document.querySelector("[aria-busy='true']")).toBeTruthy();
	});

	it("lists each note with its type and options, and a grey Inactive tag", () => {
		q.notes = [note(), note({ id: "n2", label: "No veggies", type: "multiple", options: ["No onion", "No chili"], is_active: false })];
		render(<QuickNoteSettings />);
		expect(rows()).toHaveLength(2);
		expect(screen.getByText("မထည့်, လျော့, စပ်စပ်")).toBeTruthy();
		expect(screen.getByText("Several")).toBeTruthy();
		const tag = screen.getByText("Inactive");
		expect(tag.className).not.toMatch(/error|red/);
	});

	it("search matches the options too, and the Status filter shows as a chip", () => {
		q.notes = [note(), note({ id: "n2", label: "Sweet", options: ["Low", "High"], is_active: false })];
		render(<QuickNoteSettings />);
		fireEvent.change(screen.getByRole("searchbox"), { target: { value: "စပ်စပ်" } });
		expect(rows()).toHaveLength(1);
		fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
		fireEvent.click(screen.getByRole("button", { name: /^Filter/ }));
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("radio", { name: "Inactive" }));
		expect(rows()).toHaveLength(1);
		expect(screen.getByRole("button", { name: "Remove filter Inactive", hidden: true })).toBeTruthy();
	});

	it("New opens an empty note sheet and saves it", async () => {
		render(<QuickNoteSettings />);
		fireEvent.click(screen.getByRole("button", { name: "New" }));
		const sheet = screen.getByRole("dialog");
		fireEvent.change(within(sheet).getByLabelText("Label"), { target: { value: "Spice" } });
		fireEvent.click(within(sheet).getByRole("radio", { name: "Several" }));
		fireEvent.change(within(sheet).getByLabelText("Add option"), { target: { value: "Extra" } });
		fireEvent.click(within(sheet).getByRole("button", { name: "Add" }));
		fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
		await waitFor(() =>
			expect(add).toHaveBeenCalledWith({ label: "Spice", type: "multiple", options: ["No", "Low", "Med", "High", "Extra"], is_active: true })
		);
	});

	it("a row opens its note to edit; Save updates it", async () => {
		q.notes = [note()];
		render(<QuickNoteSettings />);
		fireEvent.click(rows()[0]);
		const sheet = screen.getByRole("dialog");
		expect(within(sheet).getByLabelText("Label").value).toBe("အစပ်");
		fireEvent.click(within(sheet).getByRole("button", { name: "Remove option လျော့" }));
		fireEvent.click(within(sheet).getByRole("switch", { name: "Active" }));
		fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
		await waitFor(() =>
			expect(update).toHaveBeenCalledWith({ id: "n1", updates: { label: "အစပ်", type: "radio", options: ["မထည့်", "စပ်စပ်"], is_active: false } })
		);
	});

	it("an empty label is not saved", () => {
		render(<QuickNoteSettings />);
		fireEvent.click(screen.getByRole("button", { name: "New" }));
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
		expect(add).not.toHaveBeenCalled();
		expect(screen.getByText("Give the note a label")).toBeTruthy();
	});

	it("Delete asks inside the same sheet before removing", () => {
		q.notes = [note()];
		render(<QuickNoteSettings />);
		fireEvent.click(rows()[0]);
		const sheet = screen.getByRole("dialog");
		fireEvent.click(within(sheet).getByRole("button", { name: "Delete" }));
		expect(remove).not.toHaveBeenCalled();
		expect(screen.getAllByRole("dialog")).toHaveLength(1);
		fireEvent.click(within(sheet).getByRole("button", { name: "Yes, delete" }));
		expect(remove).toHaveBeenCalledWith({ id: "n1", label: "အစပ်" });
	});

	it("Duplicate copies the note", () => {
		q.notes = [note()];
		render(<QuickNoteSettings />);
		fireEvent.click(rows()[0]);
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Duplicate" }));
		expect(duplicate).toHaveBeenCalledWith("n1");
	});

	it("on a wide desktop each note is one line under column headings", () => {
		wide = true;
		q.notes = [note()];
		render(<QuickNoteSettings />);
		expect(screen.getByText("Options")).toBeTruthy();
		expect(within(rows()[0]).getByText("One choice")).toBeTruthy();
	});
});
