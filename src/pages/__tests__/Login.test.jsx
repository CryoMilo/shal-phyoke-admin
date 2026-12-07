// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import Login from "../Login";
import { getLastUsername, rememberUsername } from "../../utils/lastUsername";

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
const typePin = (pin) => pin.split("").forEach(tap);
const dots = () => screen.getByRole("img", { name: /digits entered/ }).getAttribute("aria-label");
const staffUser = { data: { user: { app_metadata: { role: "staff" } } }, error: null };

beforeEach(() => {
	auth = { signIn: vi.fn(), signInWithPin: vi.fn() };
	navigate.mockReset();
});
afterEach(() => {
	cleanup();
	localStorage.clear();
});

describe("Login on a phone", () => {
	beforeEach(() => setWide(false));

	it("first time: username, Next, keypad", () => {
		render(<Login />);
		fireEvent.change(screen.getByLabelText("Username"), { target: { value: "Mya " } });
		tap("Next");
		expect(screen.getByRole("img", { name: /digits entered/ })).toBeTruthy();
		expect(screen.getByText("Mya")).toBeTruthy();
		expect(document.querySelector("input")).toBeNull();
	});

	it("the 6th digit signs in and remembers the name", async () => {
		auth.signInWithPin.mockResolvedValue(staffUser);
		render(<Login />);
		fireEvent.change(screen.getByLabelText("Username"), { target: { value: "Mya" } });
		tap("Next");
		typePin("123456");
		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/orders" }));
		expect(auth.signInWithPin).toHaveBeenCalledTimes(1);
		expect(auth.signInWithPin).toHaveBeenCalledWith("mya", "123456");
		expect(getLastUsername()).toBe("mya");
	});

	it("a wrong PIN clears the dots and shows the message", async () => {
		auth.signInWithPin.mockResolvedValue({ data: null, error: { message: "Wrong username or PIN" } });
		rememberUsername("mya");
		render(<Login />);
		typePin("123456");
		const msg = await screen.findByText("Wrong username or PIN");
		await waitFor(() => expect(dots()).toBe("0 of 6 digits entered"));
		expect(msg.className).not.toMatch(/text-error/);
		expect(navigate).not.toHaveBeenCalled();
	});

	it("a remembered name skips straight to the keypad, Not you? forgets it", () => {
		rememberUsername("mya");
		render(<Login />);
		expect(screen.getByText("mya")).toBeTruthy();
		tap("Not you?");
		expect(screen.getByLabelText("Username")).toBeTruthy();
		expect(getLastUsername()).toBe("");
	});

	it("Admin switches to email", async () => {
		auth.signIn.mockResolvedValue({ data: { user: { app_metadata: { role: "admin" } } }, error: null });
		rememberUsername("mya");
		render(<Login />);
		tap("Admin");
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.c" } });
		fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pw" } });
		tap("Sign in");
		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/dashboard" }));
		expect(auth.signIn).toHaveBeenCalledWith("a@b.c", "pw");
	});
});

describe("Login on a computer", () => {
	beforeEach(() => setWide(true));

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
