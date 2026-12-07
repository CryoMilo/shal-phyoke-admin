import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAuth } from "../contexts/AuthContext";
import { roleOf, homePathFor } from "../utils/roles";
import { rememberUsername } from "../utils/lastUsername";
import { useMediaQuery, DESKTOP } from "../hooks/useMediaQuery";
import LoginKeypad from "../components/login/LoginKeypad";
import LoginForm from "../components/login/LoginForm";

// Phones and tablets get the keypad login, computers the plain card. Both sign in the same way.
const Login = () => {
	const desktop = useMediaQuery(DESKTOP);
	const { signIn, signInWithPin } = useAuth();
	const navigate = useNavigate();
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");

	const finish = async (call, onSuccess) => {
		setLoading(true);
		setError("");
		const { data, error } = await call();
		if (error) {
			setError(error.message);
			setLoading(false);
			return;
		}
		onSuccess?.();
		const { role, modules } = roleOf(data.user);
		navigate({ to: homePathFor(role, modules) });
	};

	const submitPin = (username, pin) => {
		const name = username.trim().toLowerCase();
		return finish(() => signInWithPin(name, pin), () => rememberUsername(name));
	};
	const submitEmail = (email, password) => finish(() => signIn(email, password));
	const props = { submitPin, submitEmail, loading, error, clearError: () => setError("") };

	return desktop ? <LoginForm {...props} /> : <LoginKeypad {...props} />;
};

export default Login;
