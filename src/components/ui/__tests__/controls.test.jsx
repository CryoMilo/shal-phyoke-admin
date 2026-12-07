// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { Button } from "../Button";
import { Segmented } from "../Segmented";
import { ChoiceTile } from "../ChoiceTile";
import { ListRow } from "../ListRow";

afterEach(cleanup);

describe("controls", () => {
	it("a loading button is disabled and can't be tapped twice", () => {
		const onClick = vi.fn();
		render(<Button loading onClick={onClick}>Paid</Button>);
		const btn = screen.getByRole("button");
		expect(btn.disabled).toBe(true);
		fireEvent.click(btn);
		expect(onClick).not.toHaveBeenCalled();
	});

	it("a button is type=button unless told otherwise", () => {
		render(<Button>Cancel</Button>);
		expect(screen.getByRole("button", { name: "Cancel" }).getAttribute("type")).toBe("button");
	});

	it("Segmented reports the tapped option", () => {
		const onChange = vi.fn();
		const options = [
			{ value: "dine_in", label: "Dine in" },
			{ value: "takeaway", label: "Takeaway" },
		];
		render(<Segmented options={options} value="dine_in" onChange={onChange} />);
		expect(screen.getByRole("radiogroup")).toBeTruthy();
		expect(screen.getByRole("radio", { name: "Dine in" }).getAttribute("aria-checked")).toBe("true");
		fireEvent.click(screen.getByRole("radio", { name: "Takeaway" }));
		expect(onChange).toHaveBeenCalledWith("takeaway");
	});

	it("ChoiceTile toggles", () => {
		const onToggle = vi.fn();
		render(<ChoiceTile selected={false} onToggle={onToggle}>Extra egg</ChoiceTile>);
		const tile = screen.getByRole("button", { name: /Extra egg/ });
		expect(tile.getAttribute("aria-pressed")).toBe("false");
		fireEvent.click(tile);
		expect(onToggle).toHaveBeenCalledWith(true);
	});

	it("ListRow is a button only when it has onClick", () => {
		const { rerender } = render(<ListRow title="#142 · Table 4" subtitle="3 items" />);
		expect(screen.queryByRole("button")).toBeNull();
		const onClick = vi.fn();
		rerender(<ListRow title="#142 · Table 4" onClick={onClick} />);
		fireEvent.click(screen.getByRole("button"));
		expect(onClick).toHaveBeenCalled();
	});
});
