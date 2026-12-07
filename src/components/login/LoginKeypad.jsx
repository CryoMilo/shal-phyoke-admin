import { useState } from "react";
import { Field } from "../ui/Field";
import { Button } from "../ui/Button";
import { getLastUsername, forgetUsername } from "../../utils/lastUsername";
import LoginBrand, { LoginCredit } from "./LoginBrand";
import PinPad from "./PinPad";
import EmailFields from "./EmailFields";

const link = "press text-sm font-medium text-secondary";

// Phones and tablets: name once, then the keypad. "Admin" on the keypad switches to email.
const LoginKeypad = ({ submitPin, submitEmail, loading, error, clearError }) => {
	const [name, setName] = useState(getLastUsername);
	const [draft, setDraft] = useState("");
	const [step, setStep] = useState(name ? "pin" : "name");
	const go = (next) => {
		clearError();
		setStep(next);
	};

	return (
		<div className="flex min-h-dvh flex-col items-center bg-base-200 px-6 pt-[calc(48px+env(safe-area-inset-top))] pb-6">
			<LoginBrand />
			<div className="mt-10 flex w-full max-w-xs flex-1 flex-col items-center">
				{step === "name" && (
					<form
						className="w-full"
						onSubmit={(e) => {
							e.preventDefault();
							setName(draft.trim());
							go("pin");
						}}>
						<Field
							label="Username"
							autoComplete="username"
							autoCapitalize="none"
							autoCorrect="off"
							autoFocus
							value={draft}
							onChange={(e) => setDraft(e.target.value)}
						/>
						<Button type="submit" block disabled={!draft.trim()}>
							Next
						</Button>
					</form>
				)}

				{step === "pin" && (
					<>
						<div className="flex w-full items-center justify-between rounded-box bg-base-100 px-4 py-3 shadow-card">
							<span className="truncate font-semibold">{name}</span>
							<button
								type="button"
								className={link}
								onClick={() => {
									forgetUsername();
									setName("");
									setDraft("");
									go("name");
								}}>
								Not you?
							</button>
						</div>
						<div className="mt-10 w-full">
							<PinPad
								onComplete={(pin) => submitPin(name, pin)}
								disabled={loading}
								error={error}
								onAdmin={() => go("email")}
							/>
						</div>
					</>
				)}

				{step === "email" && (
					<>
						<EmailFields submitEmail={submitEmail} loading={loading} error={error} />
						<button type="button" className={`${link} mt-4`} onClick={() => go(name ? "pin" : "name")}>
							Back to PIN
						</button>
					</>
				)}
			</div>
			<LoginCredit />
		</div>
	);
};

export default LoginKeypad;
