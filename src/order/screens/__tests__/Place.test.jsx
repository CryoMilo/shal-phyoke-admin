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

	it("a known customer's name shows as text, no box to fill, and is sent", () => {
		const onPlace = pickup({ draft: {}, name: "Ma Thida" });
		expect(screen.getByText("Ma Thida")).toBeTruthy();
		expect(screen.queryByLabelText("Name")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Request order/ }));
		expect(onPlace).toHaveBeenCalledWith({ fulfilment: "pickup", name: "Ma Thida" });
	});

	it("Edit opens the name, and the changed name is sent", () => {
		const onPlace = pickup({ draft: {}, name: "Ma Thida" });
		fireEvent.click(screen.getByRole("button", { name: "Edit name" }));
		const box = screen.getByLabelText("Name");
		expect(box.value).toBe("Ma Thida");
		expect(screen.getByText(STRINGS.en.name_keep)).toBeTruthy();
		fireEvent.change(box, { target: { value: "Ma Thida Win" } });
		fireEvent.click(screen.getByRole("button", { name: /Request order/ }));
		expect(onPlace).toHaveBeenCalledWith({ fulfilment: "pickup", name: "Ma Thida Win" });
	});

	it("Cancel puts the known name back", () => {
		const onPlace = pickup({ draft: {}, name: "Ma Thida" });
		fireEvent.click(screen.getByRole("button", { name: "Edit name" }));
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Someone else" } });
		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		expect(screen.queryByLabelText("Name")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Request order/ }));
		expect(onPlace).toHaveBeenCalledWith({ fulfilment: "pickup", name: "Ma Thida" });
	});

	it("sent back by the stock check: the name it was sent with shows, with no Edit (Damian, 2026-12-24)", () => {
		// The cart step has cleared stock_done by now; a cart that already has a fulfilment was sent before.
		const onPlace = pickup({ draft: { status: "collecting", fulfilment: "pickup", stock_done: null, messenger_name: "Aye Aye" }, name: null });
		expect(screen.getByText("Aye Aye")).toBeTruthy();
		expect(screen.queryByLabelText("Name")).toBeNull();
		expect(screen.queryByRole("button", { name: "Edit name" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Request order/ }));
		expect(onPlace).toHaveBeenCalledWith({ fulfilment: "pickup", name: "Aye Aye" });
	});

	it("a typed name goes with a delivery to a new place", () => {
		const onPlace = vi.fn();
		render(<Place t={t} state={{ draft: {} }} menu={{ places: [] }} food={100} busy={false} onPlace={onPlace} />);
		fireEvent.click(screen.getByRole("radio", { name: /Other/ }));
		fireEvent.change(screen.getByLabelText(STRINGS.en.address_ph), { target: { value: "Supalai Loft" } });
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Ko Zaw " } });
		fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "0891234567" } });
		fireEvent.click(screen.getByRole("button", { name: /Request order/ }));
		expect(onPlace).toHaveBeenCalledWith({ fulfilment: "delivery", address: "Supalai Loft", phone: "0891234567", name: "Ko Zaw" });
	});
});

describe("Place: Other, typed building or address (2026-12-23)", () => {
	afterEach(cleanup);
	const places = [{ place: "Lumpini", fee: 20 }, { place: "Supalai", fee: 30 }];
	const other = () => {
		const onPlace = vi.fn();
		render(<Place t={t} state={{ draft: {}, name: "Ko Zaw" }} menu={{ places }} food={100} busy={false} onPlace={onPlace} />);
		fireEvent.click(screen.getByRole("radio", { name: /Other/ }));
		return onPlace;
	};

	it("sends the typed building or address", () => {
		const onPlace = other();
		expect(screen.getByText("Deliver with Bolt/Grab · we work out the fee")).toBeTruthy();
		fireEvent.change(screen.getByPlaceholderText("Building name or Address"), { target: { value: "The Room, Tower B" } });
		fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "0891234567" } });
		fireEvent.click(screen.getByRole("button", { name: /Request order/ }));
		expect(onPlace).toHaveBeenCalledWith({ fulfilment: "delivery", address: "The Room, Tower B", phone: "0891234567", name: "Ko Zaw" });
	});

	it("folds the nearby places into one button, which opens them again", () => {
		other();
		expect(screen.queryByRole("radio", { name: /Lumpini/ })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Nearby/ }));
		expect(screen.getByRole("radio", { name: /Lumpini/ })).toBeTruthy();
	});
});

describe("Place: name and phone come before the places (2026-12-23)", () => {
	afterEach(cleanup);
	it("shows name, then phone, then the saved place", () => {
		render(
			<Place t={t} state={{ draft: {}, name: "Ko Zaw", saved_place: { address: "The Room, Tower B", phone: "0891234567" } }} menu={{ places: [] }} food={100} busy={false} onPlace={vi.fn()} />,
		);
		const name = screen.getByText("Ko Zaw");
		const phone = screen.getByLabelText("Phone");
		const saved = screen.getByRole("radio", { name: /The Room, Tower B/ });
		expect(name.compareDocumentPosition(phone) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(phone.compareDocumentPosition(saved) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});
});
