import { useState } from "react";
import { Field } from "../ui/Field";
import { Button } from "../ui/Button";
import LoginBrand, { LoginCredit } from "./LoginBrand";
import EmailFields, { LoginError } from "./EmailFields";

const link = "press mt-4 text-sm font-medium text-secondary";

// Computers: a plain card with two fields.
const LoginForm = ({ submitPin, submitEmail, loading, error, clearError }) => {
	const [mode, setMode] = useState("pin");
	const [username, setUsername] = useState("");
	const [pin, setPin] = useState("");
	const swap = (next) => {
		clearError();
		setMode(next);
	};

	return (
		<div className="flex min-h-dvh items-center justify-center bg-base-200 p-6">
			<div className="flex w-full max-w-sm flex-col items-center rounded-box bg-base-100 p-8 shadow-raised">
				<LoginBrand />
				<div className="mt-8 w-full">
					{mode === "pin" ? (
						<form
							onSubmit={(e) => {
								e.preventDefault();
								submitPin(username, pin);
							}}>
							<Field
								label="Username"
								autoComplete="username"
								autoCapitalize="none"
								autoFocus
								value={username}
								onChange={(e) => setUsername(e.target.value)}
								required
							/>
							<Field
								label="PIN"
								type="password"
								inputMode="numeric"
								autoComplete="current-password"
								pattern="[0-9]{6}"
								maxLength={6}
								value={pin}
								onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
								required
							/>
							<LoginError error={error} />
							<Button type="submit" block loading={loading} className="mt-2">
								Sign in
							</Button>
						</form>
					) : (
						<EmailFields submitEmail={submitEmail} loading={loading} error={error} />
					)}
				</div>
				<button type="button" className={link} onClick={() => swap(mode === "pin" ? "email" : "pin")}>
					{mode === "pin" ? "Admin? Sign in with email" : "Staff? Sign in with username and PIN"}
				</button>
				<LoginCredit />
			</div>
		</div>
	);
};

export default LoginForm;
