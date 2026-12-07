// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "../Badge";
import { Money } from "../Money";

describe("Badge and Money", () => {
	it("Badge shows its label in the tone's style", () => {
		render(<Badge tone="success">Paid</Badge>);
		expect(screen.getByText("Paid").className).toMatch(/badge/);
	});

	it("Money shows baht in even-width digits", () => {
		render(<Money value={1234} />);
		const el = screen.getByText("฿1,234");
		expect(el.className).toMatch(/tabular-nums/);
	});
});
