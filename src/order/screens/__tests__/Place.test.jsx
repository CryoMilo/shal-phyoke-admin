// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { STRINGS } from "../../i18n";
import { Place } from "../Flow";

const t = (k) => STRINGS.en[k] ?? k;
const pickup = (state) => {
	const onPlace = vi.fn();
	render(<Place t={t} state={state} menu={{ places: [] }} food={100} busy={false} onPlace={onPlace} />);
	fireEvent.click(screen.getByRole("radio", { name: /Pick up/ }));
	return onPlace;
};

describe("Place: customer name", () => {
	afterEach(cleanup);

	it("an empty name stops the request and says so", () => {
		const onPlace = pickup({ draft: {} });
		fireEvent.click(screen.getByRole("button", { name: /Request order/ }));
		expect(onPlace).not.toHaveBeenCalled();
		expect(screen.getByText("Please add a name")).toBeTruthy();
	});

	it("a known customer's name is filled in and sent", () => {
		const onPlace = pickup({ draft: {}, name: "Ma Thida" });
		expect(screen.getByLabelText("Name").value).toBe("Ma Thida");
		fireEvent.click(screen.getByRole("button", { name: /Request order/ }));
		expect(onPlace).toHaveBeenCalledWith({ fulfilment: "pickup", name: "Ma Thida" });
	});

	it("a typed name goes with a delivery to a new place", () => {
		const onPlace = vi.fn();
		render(<Place t={t} state={{ draft: {} }} menu={{ places: [] }} food={100} busy={false} onPlace={onPlace} />);
		fireEvent.click(screen.getByRole("radio", { name: /New place/ }));
		fireEvent.change(screen.getByLabelText(STRINGS.en.address_ph), { target: { value: "Supalai Loft" } });
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Ko Zaw " } });
		fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "0891234567" } });
		fireEvent.click(screen.getByRole("button", { name: /Request order/ }));
		expect(onPlace).toHaveBeenCalledWith({ fulfilment: "delivery", address: "Supalai Loft", phone: "0891234567", name: "Ko Zaw" });
	});
});
