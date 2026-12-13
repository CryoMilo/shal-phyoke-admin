// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { NewVersionBanner } from "../App";

describe("new version banner", () => {
	afterEach(cleanup);
	it("reloads the page when Reload is tapped", () => {
		const reload = vi.fn();
		vi.stubGlobal("location", { ...window.location, reload });
		render(<NewVersionBanner />);
		fireEvent.click(screen.getByRole("button", { name: "Reload" }));
		expect(reload).toHaveBeenCalled();
		vi.unstubAllGlobals();
	});
});
