// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { STRINGS } from "../../i18n";
import { Place } from "../Flow";

// The real map needs a browser; this stand-in drops the pin on QJ8V+C2.
vi.mock("../../components/PinMap", () => ({
	default: ({ onPin }) => (
		<button type="button" onClick={() => onPin(13.7660625, 100.6425625)}>
			drop pin
		</button>
	),
}));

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
		fireEvent.click(screen.getByRole("radio", { name: /Other/ }));
		fireEvent.change(screen.getByLabelText(STRINGS.en.address_ph), { target: { value: "Supalai Loft" } });
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Ko Zaw " } });
		fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "0891234567" } });
		fireEvent.click(screen.getByRole("button", { name: /Request order/ }));
		expect(onPlace).toHaveBeenCalledWith({ fulfilment: "delivery", address: "Supalai Loft", phone: "0891234567", name: "Ko Zaw", plus_code: null });
	});
});

describe("Place: Other with a location pin (2026-12-23)", () => {
	afterEach(cleanup);
	const places = [{ place: "Lumpini", fee: 20 }, { place: "Supalai", fee: 30 }];
	const other = () => {
		const onPlace = vi.fn();
		render(<Place t={t} state={{ draft: {}, name: "Ko Zaw" }} menu={{ places }} food={100} busy={false} onPlace={onPlace} />);
		fireEvent.click(screen.getByRole("radio", { name: /Other/ }));
		return onPlace;
	};

	it("sends the pin's plus code with the typed building", async () => {
		const onPlace = other();
		expect(screen.getByText("Deliver with Bolt/Grab · we work out the fee")).toBeTruthy();
		fireEvent.click(await screen.findByRole("button", { name: "drop pin" }));
		expect(screen.getByText("QJ8V+C2 Bangkok")).toBeTruthy();
		fireEvent.change(screen.getByPlaceholderText("Building name or Address"), { target: { value: "The Room, Tower B" } });
		fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "0891234567" } });
		fireEvent.click(screen.getByRole("button", { name: /Request order/ }));
		expect(onPlace).toHaveBeenCalledWith({ fulfilment: "delivery", address: "The Room, Tower B", phone: "0891234567", name: "Ko Zaw", plus_code: "QJ8V+C2 Bangkok" });
	});

	it("folds the nearby places into one button, which opens them again", () => {
		other();
		expect(screen.queryByRole("radio", { name: /Lumpini/ })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Nearby/ }));
		expect(screen.getByRole("radio", { name: /Lumpini/ })).toBeTruthy();
	});
});
