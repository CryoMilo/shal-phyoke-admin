// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import ImageUpload from "../ImageUpload";

const { removeImageByUrl } = vi.hoisted(() => ({ removeImageByUrl: vi.fn(() => Promise.resolve()) }));
vi.mock("../../../api/storage", () => ({ uploadImage: vi.fn(), removeImageByUrl }));

describe("ImageUpload", () => {
	afterEach(cleanup);

	it("with removeFromStorage off, ✕ only clears the value", async () => {
		const onChange = vi.fn();
		render(<ImageUpload value="https://x/a.jpg" onChange={onChange} removeFromStorage={false} />);
		fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
		await waitFor(() => expect(onChange).toHaveBeenCalledWith(""));
		expect(removeImageByUrl).not.toHaveBeenCalled();
	});

	it("by default ✕ also deletes the stored file", async () => {
		render(<ImageUpload value="https://x/a.jpg" onChange={() => {}} />);
		fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
		await waitFor(() => expect(removeImageByUrl).toHaveBeenCalledWith("menu_items", "https://x/a.jpg"));
	});
});
