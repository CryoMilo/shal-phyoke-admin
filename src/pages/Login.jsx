import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAuth } from "../contexts/AuthContext";
import { roleOf, homePathFor } from "../utils/roles";
import LoginForm from "../components/login/LoginForm";

// One plain card on every screen: username + PIN for staff and devices, email for the admin.
const Login = () => {
	const { signIn, signInWithPin } = useAuth();
	const navigate = useNavigate();
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");

	const finish = async (call) => {
		setLoading(true);
		setError("");
		const { data, error } = await call();
		if (error) {
			setError(error.message);
			setLoading(false);
			return;
		}
		const { role, modules } = roleOf(data.user);
		navigate({ to: homePathFor(role, modules) });
	};

	const submitPin = (username, pin) => finish(() => signInWithPin(username.trim().toLowerCase(), pin));
	const submitEmail = (email, password) => finish(() => signIn(email, password));
	const props = { submitPin, submitEmail, loading, error, clearError: () => setError("") };

	return <LoginForm {...props} />;
};

export default Login;
