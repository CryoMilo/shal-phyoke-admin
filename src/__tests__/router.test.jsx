// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

const guard = vi.fn();
vi.mock("../components/ProtectedRoute", () => ({
	default: (props) => (guard(props), props.children),
}));
vi.mock("../pages/UiPreview", () => ({ default: () => <p>preview</p> }));

import { router } from "../router";

describe("router", () => {
	it("the UI preview page is admin-only", () => {
		const route = router.routesByPath["/ui-preview"];
		expect(route).toBeTruthy();
		const Page = route.options.component;
		const { getByText } = render(<Page />);
		expect(guard).toHaveBeenCalledWith(expect.objectContaining({ requiredRole: "admin" }));
		expect(getByText("preview")).toBeTruthy();
	});
});
