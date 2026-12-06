// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, act } from "@testing-library/react";

const order = [];
vi.mock("../../api/auth", () => ({
	getSession: vi.fn().mockResolvedValue({ user: { id: "u1", app_metadata: { role: "device" } } }),
	onAuthChange: vi.fn(() => () => {}),
	signOut: vi.fn(async () => order.push("signOut")),
}));
vi.mock("../../queries/client", () => ({ clearQueryCache: vi.fn(async () => order.push("clearQueryCache")) }));

import { AuthProvider, useAuth } from "../AuthContext";

describe("AuthContext signOut", () => {
	it("clears the cached data of the account that is leaving", async () => {
		let auth;
		const Probe = () => ((auth = useAuth()), null);
		render(React.createElement(AuthProvider, null, React.createElement(Probe)));
		await act(async () => {});
		await act(async () => auth.signOut());
		expect(order).toEqual(["signOut", "clearQueryCache"]);
	});
});
