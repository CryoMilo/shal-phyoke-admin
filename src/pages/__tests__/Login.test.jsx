// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import Login from "../Login";

const navigate = vi.fn();
let auth;

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => auth }));

const setWide = (wide) => {
	window.matchMedia = (q) => ({
		matches: q.includes("1024") ? wide : false,
		media: q,
		addEventListener() {},
		removeEventListener() {},
	});
};
const tap = (d) => fireEvent.click(screen.getByRole("button", { name: d }));
const staffUser = { data: { user: { app_metadata: { role: "staff" } } }, error: null };

beforeEach(() => {
	auth = { signIn: vi.fn(), signInWithPin: vi.fn() };
	navigate.mockReset();
});
afterEach(cleanup);
beforeEach(() => setWide(true));

describe("Login", () => {
	it("shows the card with Username and PIN on a phone too", () => {
		setWide(false);
		render(<Login />);
		expect(screen.getByLabelText("Username")).toBeTruthy();
		expect(screen.getByLabelText("PIN")).toBeTruthy();
		expect(screen.queryByRole("img", { name: /digits entered/ })).toBeNull();
	});

	it("card with Username and PIN, and the email link", () => {
		render(<Login />);
		expect(screen.getByLabelText("Username")).toBeTruthy();
		expect(screen.getByLabelText("PIN")).toBeTruthy();
		tap("Admin? Sign in with email");
		expect(screen.getByLabelText("Email")).toBeTruthy();
		expect(screen.getByLabelText("Password")).toBeTruthy();
	});

	it("signs in with username and PIN", async () => {
		auth.signInWithPin.mockResolvedValue(staffUser);
		render(<Login />);
		fireEvent.change(screen.getByLabelText("Username"), { target: { value: " Mya" } });
		fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "123456" } });
		tap("Sign in");
		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/orders" }));
		expect(auth.signInWithPin).toHaveBeenCalledWith("mya", "123456");
	});
});
