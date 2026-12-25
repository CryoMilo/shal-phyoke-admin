import { useState } from "react";
import { Field } from "../ui/Field";
import EmailFields, { LoginError, SignInButton } from "./EmailFields";

// Every screen: Pillow waves at the counter, the card has two fields (approved mockup B, 2026-12-25).
const LoginForm = ({ submitPin, submitEmail, loading, error, clearError }) => {
	const [mode, setMode] = useState("pin");
	const [username, setUsername] = useState("");
	const [pin, setPin] = useState("");
	const swap = (next) => {
		clearError();
		setMode(next);
	};

	return (
		<main className="flex min-h-dvh flex-col items-center bg-primary px-5 pt-[calc(28px+env(safe-area-inset-top))]">
			<div className="w-full max-w-[350px] md:my-auto md:flex md:w-auto md:max-w-none md:items-end md:gap-[34px]">
				{/* Phones: she stands behind the card, smaller on a short screen so the card still fits. Wider: beside it. */}
				<img
					src="/pillow.webp"
					alt="Pillow waving"
					width="462"
					height="620"
					className="mx-auto -mb-[calc(var(--h)*0.307)] h-(--h) w-auto [--h:clamp(170px,calc((100dvh-490px)*1.44),384px)] md:mb-0 md:[--h:clamp(220px,calc(100dvh-150px),403px)] md:drop-shadow-[0_14px_10px_rgb(110_70_0/0.25)]"
				/>
				<div className="relative rounded-xl bg-base-100 px-6 pb-3 pt-6 shadow-[0_10px_30px_rgb(110_70_0/0.2)] md:w-[350px]">
					<h1 className="text-center !text-[28px] font-extrabold !leading-[1.15] tracking-[-0.02em]">Shal Phyoke</h1>
					<p className="mb-[18px] mt-0.5 text-center text-sm text-muted">Admin &amp; Staff Portal</p>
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
							<SignInButton loading={loading} />
						</form>
					) : (
						<EmailFields submitEmail={submitEmail} loading={loading} error={error} />
					)}
					<button
						type="button"
						className="press mt-1.5 min-h-11 w-full text-sm font-medium underline decoration-base-content/20 underline-offset-4"
						onClick={() => swap(mode === "pin" ? "email" : "pin")}>
						{mode === "pin" ? "Admin? Sign in with email" : "Staff? Sign in with username and PIN"}
					</button>
				</div>
			</div>
			<p className="mt-auto pb-[calc(20px+env(safe-area-inset-bottom))] pt-4 text-center text-xs text-primary-content md:mt-0">
				&copy; {new Date().getFullYear()} Shal Phyoke
				<br />
				Written and Maintained by Oak
			</p>
		</main>
	);
};

export default LoginForm;
