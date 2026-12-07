// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { Field, MoneyInput } from "../Field";

afterEach(cleanup);

describe("Field", () => {
	it("shows the error and links it to the input", () => {
		render(<Field label="Phone" error="Enter a full phone number" defaultValue="09 12" />);
		const input = screen.getByLabelText("Phone");
		expect(input.getAttribute("aria-invalid")).toBe("true");
		const msg = document.getElementById(input.getAttribute("aria-describedby"));
		expect(msg.textContent).toBe("Enter a full phone number");
	});

	it("forwards react-hook-form's ref and onChange", () => {
		let form;
		const Probe = () => {
			form = useForm({ defaultValues: { name: "" } });
			return <Field label="Item name" {...form.register("name")} />;
		};
		render(<Probe />);
		fireEvent.change(screen.getByLabelText("Item name"), { target: { value: "Mohinga" } });
		expect(form.getValues("name")).toBe("Mohinga");
	});

	it("renders a custom control when given children", () => {
		render(
			<Field label="Category" id="cat">
				<select id="cat"><option>Rice</option></select>
			</Field>,
		);
		expect(screen.getByLabelText("Category").tagName).toBe("SELECT");
	});

	it("MoneyInput opens the number pad", () => {
		render(<MoneyInput label="Received" />);
		expect(screen.getByLabelText("Received").getAttribute("inputmode")).toBe("decimal");
		expect(screen.getByText("฿")).toBeTruthy();
	});
});
