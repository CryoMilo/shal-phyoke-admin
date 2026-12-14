// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { ErrorState } from "../ErrorState";
import { SkeletonRows } from "../Skeleton";

afterEach(cleanup);

describe("ErrorState and Skeleton", () => {
	it("Try again asks for the data once more", () => {
		const onRetry = vi.fn();
		render(<ErrorState title="Couldn't load orders" onRetry={onRetry} />);
		expect(screen.getByText("Couldn't load orders")).toBeTruthy();
		expect(screen.getByText("Check the connection and try again.")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(onRetry).toHaveBeenCalledTimes(1);
	});

	it("SkeletonRows stands in for a list while it loads", () => {
		const { container } = render(<SkeletonRows count={4} />);
		expect(container.querySelectorAll("[data-skeleton-row]").length).toBe(4);
		expect(container.firstChild.getAttribute("aria-busy")).toBe("true");
	});
});
