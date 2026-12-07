import { useEffect, useState } from "react";
import { Delete } from "lucide-react";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "admin", "0", "back"];
const key = "press flex h-16 items-center justify-center rounded-box text-2xl font-semibold transition-colors disabled:opacity-40";

// Six dots and a big keypad. No <input>, so the phone's keyboard never opens; a hardware keyboard still works.
const PinPad = ({ length = 6, onComplete, disabled, error, onAdmin }) => {
	const [pin, setPin] = useState("");
	const [shakes, setShakes] = useState(0);

	const add = (d) => !disabled && setPin((p) => (p.length < length ? p + d : p));
	const back = () => !disabled && setPin((p) => p.slice(0, -1));

	useEffect(() => {
		if (pin.length === length) onComplete(pin);
		// onComplete is a fresh function each render; only a full PIN should fire it.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [pin, length]);

	useEffect(() => {
		if (!error) return;
		setPin("");
		setShakes((n) => n + 1);
	}, [error]);

	useEffect(() => {
		const onKey = (e) => {
			if (/^[0-9]$/.test(e.key)) add(e.key);
			else if (e.key === "Backspace") back();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	return (
		<div className="flex flex-col items-center">
			<div
				key={shakes}
				role="img"
				aria-label={`${pin.length} of ${length} digits entered`}
				className={`flex gap-4 ${shakes ? "animate-shake" : ""}`}>
				{Array.from({ length }, (_, i) => (
					<span
						key={i}
						className={`size-3.5 rounded-full border-2 ${i < pin.length ? "bg-base-content border-base-content" : "border-base-content/30"}`}
					/>
				))}
			</div>
			<p aria-live="polite" className="mt-4 min-h-5 text-sm text-base-content">
				{error}
			</p>
			<div className="mt-6 grid w-full max-w-xs grid-cols-3 gap-3 pb-[env(safe-area-inset-bottom)]">
				{KEYS.map((k) =>
					k === "admin" ? (
						<button key={k} type="button" onClick={onAdmin} className={`${key} text-base font-medium text-muted`}>
							Admin
						</button>
					) : k === "back" ? (
						<button key={k} type="button" aria-label="Delete" onClick={back} disabled={disabled} className={key}>
							<Delete className="size-6" aria-hidden />
						</button>
					) : (
						<button key={k} type="button" onClick={() => add(k)} disabled={disabled} className={`${key} bg-base-100 shadow-card`}>
							{k}
						</button>
					),
				)}
			</div>
		</div>
	);
};

export default PinPad;
