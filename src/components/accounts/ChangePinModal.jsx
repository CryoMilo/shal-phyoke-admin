import { useState } from "react";
import { X } from "lucide-react";
import { accountAction } from "../../api/accounts";
import { showToast } from "../../utils/toastUtils";
import { PIN_RE } from "../../utils/roles";

// For staff and device accounts: change your own PIN (the current PIN is checked on the server).
// forced: shown after signing in with a PIN an admin chose; it can't be dismissed.
const ChangePinModal = ({ onClose, onChanged, forced = false }) => {
	const [oldPin, setOldPin] = useState("");
	const [newPin, setNewPin] = useState("");
	const [confirm, setConfirm] = useState("");
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");

	const submit = async (e) => {
		e.preventDefault();
		if (![oldPin, newPin].every((p) => PIN_RE.test(p))) return setError("PINs are 6 digits.");
		if (newPin !== confirm) return setError("The new PINs don't match.");
		if (newPin === oldPin) return setError("Pick a PIN different from the current one.");
		setSaving(true);
		let data;
		try {
			data = await accountAction("change_own_pin", { old_pin: oldPin, new_pin: newPin });
		} catch (err) {
			return setError(err.message);
		} finally {
			setSaving(false);
		}
		showToast.success("PIN changed");
		await onChanged?.(data);
		onClose();
	};

	const pinField = (label, value, setValue, autoComplete) => (
		<label className="form-control">
			<span className="label-text font-bold mb-1">{label}</span>
			<input
				type="password"
				className="input input-bordered w-full tracking-[0.5em]"
				inputMode="numeric"
				autoComplete={autoComplete}
				maxLength={6}
				value={value}
				onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
				required
			/>
		</label>
	);

	return (
		<div className="modal modal-open" role="dialog" aria-modal="true" aria-label="Change PIN">
			<form onSubmit={submit} className="modal-box max-w-sm space-y-4">
				<div className="flex justify-between items-center">
					<h3 className="font-bold text-lg">{forced ? "Choose your own PIN" : "Change PIN"}</h3>
					{!forced && (
						<button type="button" className="btn btn-sm btn-circle btn-ghost" onClick={onClose} aria-label="Close">
							<X className="w-4 h-4" />
						</button>
					)}
				</div>
				{forced && (
					<p className="text-sm text-base-content/70">Your PIN was set by an admin. Pick a new one only you know before you continue.</p>
				)}
				{pinField("Current PIN", oldPin, setOldPin, "current-password")}
				{pinField("New PIN", newPin, setNewPin, "new-password")}
				{pinField("New PIN again", confirm, setConfirm, "new-password")}
				{error && <p className="text-error text-sm" role="alert">{error}</p>}
				<div className="modal-action">
					{!forced && <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>}
					<button type="submit" className="btn btn-primary" disabled={saving}>
						{saving ? <span className="loading loading-spinner loading-sm" /> : "Change PIN"}
					</button>
				</div>
			</form>
			<div className="modal-backdrop bg-black/60" onClick={forced ? undefined : onClose} />
		</div>
	);
};

export default ChangePinModal;
