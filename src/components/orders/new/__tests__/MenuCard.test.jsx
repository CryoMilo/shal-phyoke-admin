// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import MenuCard from "../MenuCard";

afterEach(cleanup);
const dish = (more) => ({ id: "a", name_burmese: "မုန့်ဟင်းခါး", price: 60, ...more });

describe("MenuCard counts", () => {
	it("shows how many are left when 5 or fewer", () => {
		render(<MenuCard item={dish({ left: 2 })} available onClick={() => {}} />);
		expect(screen.getByText("2 left")).toBeTruthy();
	});
	it("can't be pressed once the cart has them all", () => {
		render(<MenuCard item={dish({ left: 2 })} qty={2} available onClick={() => {}} />);
		expect(screen.getByRole("button").disabled).toBe(true);
	});
	it("says On hold while a customer's count holds the last ones", () => {
		render(<MenuCard item={dish({ left: 0, held: true })} available onClick={() => {}} />);
		expect(screen.getByText("On hold")).toBeTruthy();
		expect(screen.getByRole("button").disabled).toBe(true);
	});
	it("a count of 0 is sold out", () => {
		render(<MenuCard item={dish({ left: 0 })} available onClick={() => {}} />);
		expect(screen.getByText("Sold out")).toBeTruthy();
	});
});
