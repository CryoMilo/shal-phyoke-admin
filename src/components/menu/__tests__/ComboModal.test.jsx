// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import ComboModal from "../ComboModal";

const { archive, remove, write } = vi.hoisted(() => ({
	archive: vi.fn(() => Promise.resolve()),
	remove: vi.fn(() => Promise.resolve()),
	write: () => ({ mutateAsync: vi.fn(() => Promise.resolve({ id: "c1" })), isPending: false }),
}));

vi.mock("../../../queries/menu", () => ({
	useMenuItems: () => ({ items: [{ id: "r1", name_burmese: "ထမင်း", name_english: "Rice", price: 40, category: "Rice", is_regular: true, is_active: true }] }),
	useCreateMenuItem: write,
	useUpdateMenuItem: write,
	useSaveComboMembers: write,
	useArchiveMenuItem: () => ({ mutateAsync: archive, isPending: false }),
	useDeleteMenuItem: () => ({ mutateAsync: remove, isPending: false }),
}));
vi.mock("../../../queries/quickNotes", () => ({ useQuickNotes: () => ({ notes: [] }), activeNotes: () => [] }));
vi.mock("../../../utils/toastUtils", () => ({ showToast: { success: vi.fn(), error: vi.fn() } }));

const combo = { id: "c1", name_burmese: "ဆက်", name_english: "Set", price: 80, is_combo: true, is_active: true, combo_members: [] };

describe("ComboModal", () => {
	beforeEach(() => vi.clearAllMocks());
	afterEach(cleanup);

	it("a new combo has no Archive or Delete", () => {
		render(<ComboModal combo={null} onClose={() => {}} />);
		expect(screen.getByText("New Combo")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Archive" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
	});

	it("archives an existing combo and closes", async () => {
		const onClose = vi.fn();
		render(<ComboModal combo={combo} onClose={onClose} />);
		fireEvent.click(screen.getByRole("button", { name: "Archive" }));
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(archive).toHaveBeenCalledWith({ id: "c1", archive: true });
	});

	it("deletes only after confirming", async () => {
		const onClose = vi.fn();
		render(<ComboModal combo={combo} onClose={onClose} />);
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));
		expect(remove).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(remove).toHaveBeenCalledWith("c1");
	});

	it("an archived combo offers Restore instead of Archive", async () => {
		render(<ComboModal combo={{ ...combo, archived_at: "2026-12-01" }} onClose={() => {}} />);
		expect(screen.queryByRole("button", { name: "Archive" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Restore" }));
		await waitFor(() => expect(archive).toHaveBeenCalledWith({ id: "c1", archive: false }));
	});
});
