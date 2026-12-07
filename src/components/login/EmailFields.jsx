import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { Field } from "../ui/Field";
import { Button } from "../ui/Button";

// Admin sign-in with email and password (both login layouts use it).
const EmailFields = ({ submitEmail, loading, error }) => {
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	return (
		<form
			className="w-full"
			onSubmit={(e) => {
				e.preventDefault();
				submitEmail(email, password);
			}}>
			<Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
			<Field
				label="Password"
				type="password"
				autoComplete="current-password"
				value={password}
				onChange={(e) => setPassword(e.target.value)}
				required
			/>
			<LoginError error={error} />
			<Button type="submit" block loading={loading} className="mt-2">
				Sign in
			</Button>
		</form>
	);
};

export const LoginError = ({ error }) =>
	error ? (
		<p role="alert" className="mb-2 flex items-center gap-2 text-sm text-base-content">
			<AlertCircle className="size-4 shrink-0 text-muted" aria-hidden />
			{error}
		</p>
	) : null;

export default EmailFields;
