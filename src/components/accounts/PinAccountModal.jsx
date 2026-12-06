import { useState } from "react";
import { X } from "lucide-react";
import { USERNAME_RE, PIN_RE, MODULE_LABELS } from "../../utils/roles";

// One small form for: creating a sign-in (username + PIN), resetting a PIN, and creating a device (with modules).
// pinOptional: leave the PIN empty to use the employee's birthday (DDMMYY).
const PinAccountModal = ({ title, onClose, onSubmit, askUsername, askModules, pinOptional, initialModules = ["pos"] }) => {
	const [username, setUsername] = useState("");
	const [pin, setPin] = useState("");
	const [modules, setModules] = useState(initialModules);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");

	const submit = async (e) => {
		e.preventDefault();
		const name = username.trim().toLowerCase();
		if (askUsername && !USERNAME_RE.test(name)) return setError("Username: 3–20 lowercase letters, numbers, dot, dash or underscore.");
		if (!(pinOptional && pin === "") && !PIN_RE.test(pin)) return setError("The PIN must be 6 digits.");
		if (askModules && modules.length === 0) return setError("Pick at least one module.");
		setSaving(true);
		const ok = await onSubmit({ username: name, pin: pin || undefined, modules });
		setSaving(false);
		if (ok) onClose();
	};

	const toggle = (m) => setModules((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));

	return (
		<div className="modal modal-open" role="dialog" aria-modal="true" aria-label={title}>
			<form onSubmit={submit} className="modal-box max-w-sm space-y-4">
				<div className="flex justify-between items-center">
					<h3 className="font-bold text-lg">{title}</h3>
					<button type="button" className="btn btn-sm btn-circle btn-ghost" onClick={onClose} aria-label="Close">
						<X className="w-4 h-4" />
					</button>
				</div>

				{askUsername && (
					<label className="form-control">
						<span className="label-text font-bold mb-1">Username</span>
						<input
							className="input input-bordered w-full"
							autoCapitalize="none"
							value={username}
							onChange={(e) => setUsername(e.target.value)}
							placeholder="e.g. mya or counter-1"
							required
						/>
					</label>
				)}

				<label className="form-control">
					<span className="label-text font-bold mb-1">6-digit PIN</span>
					<input
						className="input input-bordered w-full tracking-[0.5em]"
						inputMode="numeric"
						maxLength={6}
						value={pin}
						onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
						placeholder={pinOptional ? "birthday (DDMMYY)" : "••••••"}
					/>
					{pinOptional && (
						<span className="text-xs text-base-content/60 mt-1">Leave empty to use their birthday as DDMMYY. They can change it after signing in.</span>
					)}
				</label>

				{askModules && (
					<fieldset className="space-y-1">
						<legend className="label-text font-bold mb-1">This device can open</legend>
						{Object.entries(MODULE_LABELS).map(([m, label]) => (
							<label key={m} className="label cursor-pointer justify-start gap-2">
								<input type="checkbox" className="checkbox checkbox-sm" checked={modules.includes(m)} onChange={() => toggle(m)} />
								<span className="label-text">{label}</span>
							</label>
						))}
					</fieldset>
				)}

				{error && <p className="text-error text-sm" role="alert">{error}</p>}

				<div className="modal-action">
					<button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
					<button type="submit" className="btn btn-primary" disabled={saving}>
						{saving ? <span className="loading loading-spinner loading-sm" /> : "Save"}
					</button>
				</div>
			</form>
			<div className="modal-backdrop bg-black/60" onClick={onClose} />
		</div>
	);
};

export default PinAccountModal;
