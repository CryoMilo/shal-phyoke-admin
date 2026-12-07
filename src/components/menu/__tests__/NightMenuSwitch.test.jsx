// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import NightMenuSwitch from "../NightMenuSwitch";
import useOrderStore from "../../../stores/orderStore";

afterEach(cleanup);

describe("NightMenuSwitch", () => {
	it("shows the phone's night menu state", () => {
		useOrderStore.setState({ isNightMode: true });
		render(<NightMenuSwitch />);
		expect(screen.getByRole("switch", { name: /night menu/i }).checked).toBe(true);
	});

	it("switching changes the store", () => {
		useOrderStore.setState({ isNightMode: false });
		render(<NightMenuSwitch />);
		fireEvent.click(screen.getByRole("switch", { name: /night menu/i }));
		expect(useOrderStore.getState().isNightMode).toBe(true);
	});
});
