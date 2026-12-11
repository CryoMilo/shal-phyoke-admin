// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { ShellHeaderProvider, ShellTitle } from "../ShellHeader";
import { useShellHeader } from "../useShellHeader";

vi.mock("@tanstack/react-router", () => ({
	Link: ({ to, children, ...rest }) => (
		<a href={to} {...rest}>
			{children}
		</a>
	),
}));

const Child = () => {
	useShellHeader({ backTo: "/regular-menu", backLabel: "Menu", title: "Mohinga" });
	return null;
};

const Shell = ({ withChild }) => (
	<ShellHeaderProvider>
		<ShellTitle fallback="Menu page" />
		{withChild && <Child />}
	</ShellHeaderProvider>
);

describe("ShellHeader", () => {
	afterEach(cleanup);

	it("a page can set a back link and title, cleared when it leaves", () => {
		const { rerender } = render(<Shell withChild />);
		expect(screen.getByRole("link", { name: /Menu/ }).getAttribute("href")).toBe("/regular-menu");
		expect(screen.getByText("Mohinga")).toBeTruthy();
		rerender(<Shell withChild={false} />);
		expect(screen.queryByRole("link")).toBeNull();
		expect(screen.getByText("Menu page")).toBeTruthy();
	});
});
