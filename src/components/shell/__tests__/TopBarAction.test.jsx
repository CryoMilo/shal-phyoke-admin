// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import { TopBarAction } from "../TopBarAction";

afterEach(() => {
	cleanup();
	document.getElementById("topbar-actions")?.remove();
});

describe("TopBarAction", () => {
	it("puts its control in the phone top bar when the slot exists", () => {
		const slot = document.createElement("div");
		slot.id = "topbar-actions";
		document.body.appendChild(slot);
		render(
			<div data-testid="page">
				<TopBarAction>
					<button>Sound alerts</button>
				</TopBarAction>
			</div>,
		);
		expect(within(slot).getByRole("button", { name: "Sound alerts" })).toBeTruthy();
		expect(within(screen.getByTestId("page")).queryByRole("button")).toBeNull();
	});

	it("renders in place when there is no top bar (computers)", () => {
		render(
			<div data-testid="page">
				<TopBarAction>
					<button>Sound alerts</button>
				</TopBarAction>
			</div>,
		);
		expect(within(screen.getByTestId("page")).getByRole("button", { name: "Sound alerts" })).toBeTruthy();
	});

	it("renders nothing in place when inline is off and there is no top bar", () => {
		render(
			<div data-testid="page">
				<TopBarAction inline={false}>
					<button>Drafts</button>
				</TopBarAction>
			</div>,
		);
		expect(screen.queryByRole("button")).toBeNull();
	});
});
