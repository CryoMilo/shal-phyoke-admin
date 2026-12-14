// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import NightMenuBadge from "../NightMenuBadge";
import useOrderStore from "../../../stores/orderStore";

afterEach(cleanup);

describe("NightMenuBadge", () => {
	it("tells POS staff the night menu is on", () => {
		useOrderStore.setState({ isNightMode: true });
		render(<NightMenuBadge />);
		expect(screen.getByText("Night menu")).toBeTruthy();
		expect(screen.queryByRole("button")).toBeNull();
	});
	it("shows nothing when it is off", () => {
		useOrderStore.setState({ isNightMode: false });
		const { container } = render(<NightMenuBadge />);
		expect(container.textContent).toBe("");
	});
});
