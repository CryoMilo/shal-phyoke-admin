import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { Field } from "../ui/Field";
import { Button } from "../ui/Button";

// Admin sign-in with email and password.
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
			<SignInButton loading={loading} />
		</form>
	);
};

export const SignInButton = ({ loading }) => (
	<Button type="submit" block loading={loading} className="mt-1.5 !h-[50px] text-base">
		Sign in
	</Button>
);

export const LoginError = ({ error }) =>
	error ? (
		<p role="alert" className="mb-2 mt-0.5 flex items-center gap-2 text-sm text-[oklch(48%_.15_25)]">
			<AlertCircle className="size-[17px] shrink-0" aria-hidden />
			{error}
		</p>
	) : null;

export default EmailFields;
