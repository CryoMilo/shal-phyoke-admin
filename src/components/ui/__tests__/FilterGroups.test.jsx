// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { FilterGroups } from "../FilterGroups";

const opts = ["all", "a", "b", "c", "d", "e", "f", "g"].map((v) => ({ value: v, label: v }));

describe("FilterGroups", () => {
	afterEach(cleanup);
	it("a group with wrap renders a wrapping radiogroup", () => {
		render(<FilterGroups groups={[{ key: "category", label: "Category", wrap: true, options: opts }]} values={{ category: "all" }} onChange={() => {}} />);
		expect(screen.getByRole("radiogroup").className).toMatch(/flex-wrap/);
	});

	it("a group without wrap stays one row", () => {
		render(<FilterGroups groups={[{ key: "type", label: "Type", options: opts.slice(0, 3) }]} values={{ type: "all" }} onChange={() => {}} />);
		expect(screen.getByRole("radiogroup").className).not.toMatch(/flex-wrap/);
	});
});
