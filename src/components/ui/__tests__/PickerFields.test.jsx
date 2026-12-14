// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";

vi.mock("../../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));
import { DateField, TimeField } from "../PickerFields";

afterEach(cleanup);

describe("DateField", () => {
	it("is a button, not a native date input, and picks a day from the sheet", () => {
		const onChange = vi.fn();
		const { container } = render(<DateField label="Hire date" value="2026-12-07" onChange={onChange} />);
		expect(container.querySelector('input[type="date"]')).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Hire date: Mon 7 Dec 2026/ }));
		const sheet = screen.getByRole("dialog", { name: "Hire date" });
		fireEvent.click(within(sheet).getByRole("button", { name: "15" }));
		expect(onChange).toHaveBeenCalledWith("2026-12-15");
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	it("greys out days before min", () => {
		render(<DateField label="From" value="2026-12-12" min="2026-12-12" onChange={() => {}} />);
		fireEvent.click(screen.getByRole("button", { name: /From:/ }));
		expect(screen.getByRole("button", { name: "11" }).disabled).toBe(true);
	});

	it("jumps years from the month title (birthdays)", () => {
		const onChange = vi.fn();
		render(<DateField label="Birthday" value="" onChange={onChange} />);
		fireEvent.click(screen.getByRole("button", { name: /Birthday:/ }));
		fireEvent.click(screen.getByRole("button", { name: /Choose month and year/ }));
		fireEvent.click(within(screen.getByRole("listbox", { name: "Year" })).getByRole("option", { name: "1999" }));
		fireEvent.click(within(screen.getByRole("listbox", { name: "Month" })).getByRole("option", { name: "March" }));
		fireEvent.click(screen.getByRole("button", { name: /Choose month and year/ }));
		fireEvent.click(screen.getByRole("button", { name: "13" }));
		expect(onChange).toHaveBeenCalledWith("1999-03-13");
	});

	it("can be cleared when optional", () => {
		const onChange = vi.fn();
		render(<DateField label="Birthday" optional value="1999-03-13" onChange={onChange} />);
		fireEvent.click(screen.getByRole("button", { name: /Birthday:/ }));
		fireEvent.click(screen.getByRole("button", { name: "Clear" }));
		expect(onChange).toHaveBeenCalledWith("");
	});
});

describe("TimeField", () => {
	it("sets a time with the wheels and Done", () => {
		const onChange = vi.fn();
		const { container } = render(<TimeField label="Shift start" value="" onChange={onChange} />);
		expect(container.querySelector('input[type="time"]')).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Shift start: Set time/ }));
		fireEvent.click(within(screen.getByRole("listbox", { name: "Hour" })).getByRole("option", { name: "07" }));
		fireEvent.click(within(screen.getByRole("listbox", { name: "Minute" })).getByRole("option", { name: "30" }));
		fireEvent.click(screen.getByRole("button", { name: "Done" }));
		expect(onChange).toHaveBeenCalledWith("07:30");
	});

	it("Cancel keeps the old time", () => {
		const onChange = vi.fn();
		render(<TimeField label="Shift end" value="15:00" onChange={onChange} />);
		fireEvent.click(screen.getByRole("button", { name: /Shift end: 15:00/ }));
		fireEvent.click(within(screen.getByRole("listbox", { name: "Hour" })).getByRole("option", { name: "18" }));
		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		expect(onChange).not.toHaveBeenCalled();
	});
});
